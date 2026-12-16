import { spawn } from "node:child_process";
import { createReadStream } from "node:fs";
import { mkdtemp, mkdir, realpath, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import express from "express";
import { rateLimit } from "express-rate-limit";
import multer from "multer";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const workerPath = path.join(here, "worker.py");
const MAX_TOTAL_BYTES = 50 * 1024 * 1024;
const MAX_OUTPUT_BYTES = 200 * 1024 * 1024;
const MAX_FILES = 10;
const WORKER_TIMEOUT_MS = 112_000;
const maxRequests = 20;

const serverTools = new Set([
  "smart-split", "office-to-pdf", "word-to-pdf", "powerpoint-to-pdf", "excel-to-pdf",
  "pdf-to-word", "pdf-to-word-ocr", "pdf-to-powerpoint", "pdf-to-powerpoint-ocr",
  "pdf-to-excel", "pdf-to-excel-ocr", "ocr-pdf", "ocr-pdf-advanced", "pdf-to-jpg",
  "unlock-pdf", "protect-pdf", "pdf-to-pdfa", "repair-pdf", "web-to-pdf", "edit-pdf",
  "sign-pdf", "scan-to-pdf", "redact-pdf", "smart-redact", "compare-pdf", "pdf-forms",
  "crop-pdf", "pdf-to-markdown",
]);

function requestTemp(req, res, next) {
  mkdtemp(path.join(tmpdir(), "paperloom-request-"))
    .then(async (dir) => {
      req.paperloomTemp = dir;
      req.paperloomOutput = path.join(dir, "output");
      await mkdir(req.paperloomOutput, { mode: 0o700 });
      next();
    })
    .catch(next);
}

const upload = multer({
  storage: multer.diskStorage({
    destination(req, _file, callback) {
      callback(null, req.paperloomTemp);
    },
    filename(req, file, callback) {
      req.paperloomFileIndex = (req.paperloomFileIndex || 0) + 1;
      const ext = path.extname(file.originalname || "").toLowerCase();
      const safeExt = /^\.[a-z0-9]{1,10}$/.test(ext) ? ext : ".bin";
      callback(null, `input-${req.paperloomFileIndex}${safeExt}`);
    },
  }),
  limits: { fileSize: MAX_TOTAL_BYTES, files: MAX_FILES, fields: 12, fieldSize: 32 * 1024 },
});

function parseOptions(raw) {
  if (raw === undefined || raw === "") return {};
  if (typeof raw !== "string" || raw.length > 32 * 1024) throw new Error("Tool options are too large.");
  let value;
  try { value = JSON.parse(raw); } catch { throw new Error("Tool options must be valid JSON."); }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Tool options must be a JSON object.");
  return value;
}

function writeWorkerRequest(payload, signal) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.env.PAPERLOOM_PYTHON || "python3", [workerPath], {
      stdio: ["pipe", "pipe", "pipe"],
      env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" },
      windowsHide: true,
    });
    let stdout = "";
    let stderr = "";
    let settled = false;
    let timedOut = false;
    let cancelled = false;
    const timer = setTimeout(() => { timedOut = true; child.kill("SIGKILL"); }, WORKER_TIMEOUT_MS);
    const cleanup = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
    };
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      cleanup();
      error ? reject(error) : resolve(value);
    };
    const abort = () => { cancelled = true; child.kill("SIGKILL"); };
    if (signal?.aborted) abort();
    else signal?.addEventListener("abort", abort, { once: true });
    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString("utf8");
      if (stdout.length > 1024 * 1024) child.kill("SIGKILL");
    });
    child.stderr.on("data", (chunk) => {
      stderr = (stderr + chunk.toString("utf8")).slice(-8192);
    });
    child.on("error", () => finish(new Error("Paperloom's document worker could not start.")));
    child.on("close", (code, signalName) => {
      if (timedOut || cancelled) {
        finish(new Error(cancelled ? "The request was cancelled." : "Processing took too long. Try a smaller file."));
        return;
      }
      let response;
      try { response = JSON.parse(stdout.trim()); } catch {
        finish(new Error("The document worker returned an invalid response."));
        return;
      }
      if (code !== 0 || response.error) {
        finish(new Error(typeof response.error === "string" ? response.error : "Document processing failed."));
        return;
      }
      finish(null, response);
    });
    child.stdin.end(JSON.stringify(payload));
  });
}

function attachmentHeader(filename) {
  const ascii = String(filename).replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "_").slice(0, 160) || "paperloom-result";
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

async function runOperation(req, res) {
  const tool = req.body?.tool;
  if (typeof tool !== "string" || !serverTools.has(tool)) throw new Error("That server-processing tool is not available.");
  const options = parseOptions(req.body?.options);
  const files = Array.isArray(req.files) ? req.files : [];
  const totalSize = files.reduce((sum, file) => sum + file.size, 0);
  if (totalSize > MAX_TOTAL_BYTES) throw new Error("Combined upload size must be 50 MiB or less.");
  if (tool !== "web-to-pdf" && files.length === 0) throw new Error("Choose a file before starting.");
  if (tool === "web-to-pdf" && files.length !== 0) throw new Error("Web-to-PDF accepts a public web address, not an uploaded file.");
  if (tool === "compare-pdf" && files.length !== 2) throw new Error("Choose exactly two PDFs to compare.");
  if (tool !== "compare-pdf" && tool !== "web-to-pdf" && tool !== "scan-to-pdf" && files.length !== 1) {
    throw new Error("This operation requires exactly one input file.");
  }
  if (tool === "scan-to-pdf" && files.length > 10) throw new Error("Scan up to 10 images at a time.");
  if (files.some((file) => file.size === 0)) throw new Error("An uploaded file is empty.");

  const toolMap = {
    "word-to-pdf": ["office-to-pdf", false],
    "powerpoint-to-pdf": ["office-to-pdf", false],
    "excel-to-pdf": ["office-to-pdf", false],
    "pdf-to-word-ocr": ["pdf-to-word", true],
    "pdf-to-powerpoint-ocr": ["pdf-to-powerpoint", true],
    "pdf-to-excel-ocr": ["pdf-to-excel", true],
    "ocr-pdf-advanced": ["ocr-advanced", false],
  };
  const [workerTool, ocrFirst] = toolMap[tool] || [tool, false];
  const filePaths = files.map((file) => file.path);
  let workerOptions = { ...options };
  if (ocrFirst) {
    const ocrResult = await writeWorkerRequest({ tool: "ocr-pdf", files: filePaths, options: {}, output_dir: req.paperloomOutput }, req.abortController.signal);
    const resolved = await realpath(ocrResult.path);
    if (!resolved.startsWith(`${await realpath(req.paperloomOutput)}${path.sep}`)) throw new Error("The worker returned an unsafe output path.");
    filePaths[0] = resolved;
  }
  const response = await writeWorkerRequest({ tool: workerTool, files: filePaths, options: workerOptions, output_dir: req.paperloomOutput }, req.abortController.signal);

  if (Array.isArray(response.fields)) {
    res.status(200).json({ fields: response.fields, message: response.message || "Form fields listed." });
    return;
  }
  if (typeof response.path !== "string" || typeof response.filename !== "string" || typeof response.contentType !== "string") {
    throw new Error("The document worker returned an incomplete result.");
  }
  const outputRoot = await realpath(req.paperloomOutput);
  const outputPath = await realpath(response.path);
  if (!outputPath.startsWith(`${outputRoot}${path.sep}`)) throw new Error("The worker returned an unsafe output path.");
  const outputStat = await stat(outputPath);
  if (!outputStat.isFile() || outputStat.size > MAX_OUTPUT_BYTES) throw new Error("Generated output exceeds the allowed size.");
  res.setHeader("Content-Type", response.contentType);
  res.setHeader("Content-Length", outputStat.size);
  res.setHeader("Content-Disposition", attachmentHeader(response.filename));
  res.setHeader("X-Paperloom-Message", encodeURIComponent(String(response.message || "Processing complete.").slice(0, 400)));
  res.setHeader("Cache-Control", "no-store");
  await pipeline(createReadStream(outputPath), res);
}

export function createApiApp() {
  const router = express();
  router.disable("x-powered-by");
  router.set("trust proxy", 1);
  router.use(rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: maxRequests,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "Too many Paperloom processing requests from this address. Please try again later." },
  }));
  router.get("/health", (_req, res) => res.status(200).json({ ok: true }));
  router.post("/process", requestTemp, (req, res, next) => {
    req.abortController = new AbortController();
    res.once("close", () => { if (!res.writableEnded) req.abortController.abort(); });
    upload.array("files", MAX_FILES)(req, res, async (uploadError) => {
      if (uploadError) {
        await rm(req.paperloomTemp, { recursive: true, force: true }).catch(() => {});
        if (uploadError instanceof multer.MulterError && uploadError.code === "LIMIT_FILE_SIZE") {
          res.status(413).json({ error: "Each upload must be 50 MiB or smaller." });
        } else {
          res.status(400).json({ error: uploadError.message || "Could not read the uploaded files." });
        }
        return;
      }
      try {
        await runOperation(req, res);
      } catch (error) {
        if (!res.headersSent && !res.destroyed) res.status(400).json({ error: error instanceof Error ? error.message : "Processing failed." });
        else if (!res.destroyed) res.destroy(error);
      } finally {
        await rm(req.paperloomTemp, { recursive: true, force: true }).catch(() => {});
      }
    });
  });
  router.use(async (err, req, res, _next) => {
    if (req.paperloomTemp) await rm(req.paperloomTemp, { recursive: true, force: true }).catch(() => {});
    if (!res.headersSent) res.status(400).json({ error: err?.message || "Request could not be processed." });
  });
  return router;
}
