import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdtemp, mkdir, realpath, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import express from "express";
import { rateLimit } from "express-rate-limit";
import multer from "multer";
import { createSharedRateLimitStore } from "./rate-limit-store.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const workerPath = path.join(here, "worker.py");
const MAX_TOTAL_BYTES = 50 * 1024 * 1024;
const MAX_OUTPUT_BYTES = 200 * 1024 * 1024;
const MAX_FILES = 10;
const WORKER_TIMEOUT_MS = 112_000;
const maxRequests = 20;
const MAX_JOBS = 100;
const JOB_CONCURRENCY = Math.max(1, Number(process.env.PAPERLOOM_MAX_JOBS) || 2);
const JOB_TTL_MS = Math.max(60_000, Number(process.env.PAPERLOOM_JOB_TTL_MS) || 10 * 60 * 1000);

class HttpError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

const serverTools = new Set([
  "smart-split", "office-to-pdf", "word-to-pdf", "powerpoint-to-pdf", "excel-to-pdf",
  "pdf-to-word", "pdf-to-word-ocr", "pdf-to-powerpoint", "pdf-to-powerpoint-ocr",
  "pdf-to-excel", "pdf-to-excel-ocr", "ocr-pdf", "ocr-pdf-advanced", "pdf-to-jpg",
  "unlock-pdf", "protect-pdf", "pdf-to-pdfa", "repair-pdf", "web-to-pdf", "edit-pdf",
  "sign-pdf", "scan-to-pdf", "redact-pdf", "smart-redact", "compare-pdf", "pdf-forms",
  "crop-pdf", "pdf-to-markdown",
]);

function pythonBinary() {
  return process.env.PAPERLOOM_PYTHON || "python3";
}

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
  if (typeof raw !== "string" || raw.length > 32 * 1024) throw new HttpError("Tool options are too large.");
  let value;
  try { value = JSON.parse(raw); } catch { throw new HttpError("Tool options must be valid JSON."); }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new HttpError("Tool options must be a JSON object.");
  return value;
}

function prepareOperation(req) {
  const tool = req.body?.tool;
  if (typeof tool !== "string" || !serverTools.has(tool)) throw new HttpError("That server-processing tool is not available.");
  const options = parseOptions(req.body?.options);
  const files = Array.isArray(req.files) ? req.files : [];
  const totalSize = files.reduce((sum, file) => sum + file.size, 0);
  if (totalSize > MAX_TOTAL_BYTES) throw new HttpError("Combined upload size must be 50 MiB or less.");
  if (tool !== "web-to-pdf" && files.length === 0) throw new HttpError("Choose a file before starting.");
  if (tool === "web-to-pdf" && files.length !== 0) throw new HttpError("Web-to-PDF accepts a public web address, not an uploaded file.");
  if (tool === "compare-pdf" && files.length !== 2) throw new HttpError("Choose exactly two PDFs to compare.");
  if (tool !== "compare-pdf" && tool !== "web-to-pdf" && tool !== "scan-to-pdf" && files.length !== 1) {
    throw new HttpError("This operation requires exactly one input file.");
  }
  if (tool === "scan-to-pdf" && files.length > 10) throw new HttpError("Scan up to 10 images at a time.");
  if (files.some((file) => file.size === 0)) throw new HttpError("An uploaded file is empty.");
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
  return { tool, options, files, filePaths: files.map((file) => file.path), workerTool, ocrFirst };
}

function writeWorkerRequest(payload, signal) {
  return new Promise((resolve, reject) => {
    const child = spawn(pythonBinary(), [workerPath], {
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
    child.on("close", (code) => {
      if (timedOut || cancelled) {
        finish(new Error(cancelled ? "The request was cancelled." : "Processing took too long. Try a smaller file."));
        return;
      }
      let response;
      try { response = JSON.parse(stdout.trim()); } catch {
        finish(new Error(stderr.trim() ? "The document worker could not run. Check the server setup." : "The document worker returned an invalid response."));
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

async function runOperation(req, operation) {
  const signal = req.abortController.signal;
  const filePaths = [...operation.filePaths];
  if (operation.ocrFirst) {
    const ocrResult = await writeWorkerRequest({ tool: "ocr-pdf", files: filePaths, options: {}, output_dir: req.paperloomOutput }, signal);
    const ocrRoot = await realpath(req.paperloomOutput);
    const resolved = await realpath(ocrResult.path);
    if (!resolved.startsWith(`${ocrRoot}${path.sep}`)) throw new Error("The worker returned an unsafe output path.");
    filePaths[0] = resolved;
  }
  const response = await writeWorkerRequest({ tool: operation.workerTool, files: filePaths, options: { ...operation.options }, output_dir: req.paperloomOutput }, signal);

  if (Array.isArray(response.fields)) {
    return { kind: "fields", fields: response.fields, message: response.message || "Form fields listed." };
  }
  if (Array.isArray(response.matches)) {
    return { kind: "matches", matches: response.matches, message: response.message || "Matches listed." };
  }
  if (typeof response.path !== "string" || typeof response.filename !== "string" || typeof response.contentType !== "string") {
    throw new Error("The document worker returned an incomplete result.");
  }
  const outputRoot = await realpath(req.paperloomOutput);
  const outputPath = await realpath(response.path);
  if (!outputPath.startsWith(`${outputRoot}${path.sep}`)) throw new Error("The worker returned an unsafe output path.");
  const outputStat = await stat(outputPath);
  if (!outputStat.isFile() || outputStat.size > MAX_OUTPUT_BYTES) throw new Error("Generated output exceeds the allowed size.");
  return {
    kind: "file",
    filePath: outputPath,
    filename: response.filename,
    contentType: response.contentType,
    message: response.message || "Processing complete.",
    size: outputStat.size,
  };
}

function attachmentHeader(filename) {
  const ascii = String(filename).replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "_").slice(0, 160) || "paperloom-result";
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

async function sendFileResult(res, result) {
  res.setHeader("Content-Type", result.contentType);
  res.setHeader("Content-Length", result.size);
  res.setHeader("Content-Disposition", attachmentHeader(result.filename));
  res.setHeader("X-Paperloom-Message", encodeURIComponent(String(result.message || "Processing complete.").slice(0, 400)));
  res.setHeader("Cache-Control", "no-store");
  await pipeline(createReadStream(result.filePath), res);
}

function reportServerError(req, error, status) {
  const payload = {
    source: "paperloom-api",
    requestId: req.id,
    tool: typeof req.body?.tool === "string" ? req.body.tool : null,
    status,
    message: error instanceof Error ? error.message : String(error),
    at: new Date().toISOString(),
  };
  console.error(JSON.stringify({ level: "error", ...payload }));
  const webhook = process.env.PAPERLOOM_ERROR_WEBHOOK_URL;
  if (!webhook) return;
  fetch(webhook, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(3000),
  }).catch(() => {});
}

function sendFailure(req, res, error) {
  const validation = error instanceof HttpError;
  const status = validation ? error.status : 500;
  const message = error instanceof Error ? error.message : "Processing failed.";
  if (!validation) reportServerError(req, error, status);
  if (!res.headersSent && !res.destroyed) res.status(status).json({ error: message });
  else if (!res.destroyed) res.destroy(error);
}

function sendUploadError(res, uploadError) {
  if (uploadError instanceof multer.MulterError && uploadError.code === "LIMIT_FILE_SIZE") {
    res.status(413).json({ error: "Each upload must be 50 MiB or smaller." });
  } else {
    res.status(400).json({ error: uploadError.message || "Could not read the uploaded files." });
  }
}

function runWorkerCheck() {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => { if (!settled) { settled = true; resolve(value); } };
    const child = spawn(pythonBinary(), [workerPath, "--check"], {
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" },
      windowsHide: true,
    });
    let stdout = "";
    const timer = setTimeout(() => child.kill("SIGKILL"), 5000);
    child.stdout.on("data", (chunk) => { stdout += chunk.toString("utf8"); });
    child.on("error", () => { clearTimeout(timer); finish({ ok: false, reachable: false, error: "Python worker could not start." }); });
    child.on("close", (code) => {
      clearTimeout(timer);
      try {
        const data = JSON.parse(stdout.trim());
        finish({ ...data, ok: Boolean(data.ok), reachable: true });
      } catch {
        finish({ ok: false, reachable: false, error: code === 0 ? "Worker check returned invalid output." : "Python worker is not available." });
      }
    });
  });
}

function createJobManager() {
  const jobs = new Map();
  const queue = [];
  let active = 0;

  const removeJob = (id) => {
    const job = jobs.get(id);
    if (!job) return false;
    jobs.delete(id);
    const index = queue.indexOf(id);
    if (index !== -1) queue.splice(index, 1);
    if (!job.cleaned) {
      job.cleaned = true;
      void rm(job.tempDir, { recursive: true, force: true }).catch(() => {});
    }
    return true;
  };

  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [id, job] of jobs) {
      if (job.expiresAt && job.expiresAt <= now) removeJob(id);
    }
  }, 60_000);
  cleanupTimer.unref?.();

  const runNext = () => {
    if (active >= JOB_CONCURRENCY) return;
    const id = queue.shift();
    if (!id) return;
    const job = jobs.get(id);
    if (!job) { runNext(); return; }
    active += 1;
    job.status = "running";
    const jobRequest = { paperloomOutput: job.outputDir, abortController: job.abort };
    runOperation(jobRequest, job.operation)
      .then((result) => {
        job.status = "done";
        job.result = result;
        job.message = result.message;
        job.expiresAt = Date.now() + JOB_TTL_MS;
      })
      .catch((error) => {
        job.status = "error";
        job.error = error instanceof Error ? error.message : "Processing failed.";
        job.expiresAt = Date.now() + JOB_TTL_MS;
        job.cleaned = true;
        void rm(job.tempDir, { recursive: true, force: true }).catch(() => {});
      })
      .finally(() => {
        active -= 1;
        runNext();
      });
  };

  return {
    create({ operation, tempDir, outputDir }) {
      if (jobs.size >= MAX_JOBS) throw new HttpError("Paperloom is busy right now. Try again in a moment.", 429);
      const id = randomUUID();
      const job = {
        id,
        status: "queued",
        operation,
        tempDir,
        outputDir,
        abort: new AbortController(),
        createdAt: Date.now(),
        expiresAt: Date.now() + JOB_TTL_MS + 120_000,
        cleaned: false,
      };
      jobs.set(id, job);
      queue.push(id);
      setImmediate(runNext);
      return job;
    },
    get(id) {
      return jobs.get(id);
    },
    remove(id) {
      return removeJob(id);
    },
    close() {
      clearInterval(cleanupTimer);
      for (const id of [...jobs.keys()]) removeJob(id);
    },
  };
}

function jobSummary(job) {
  const summary = { id: job.id, status: job.status, createdAt: job.createdAt, expiresAt: job.expiresAt };
  if (job.message) summary.message = job.message;
  if (job.error) summary.error = job.error;
  if (job.status === "done" && job.result) {
    if (job.result.kind === "fields") summary.fields = job.result.fields;
    if (job.result.kind === "matches") summary.matches = job.result.matches;
    if (job.result.kind === "file") summary.result = { filename: job.result.filename, contentType: job.result.contentType, size: job.result.size };
  }
  return summary;
}

export function createApiApp() {
  const router = express();
  router.disable("x-powered-by");
  router.set("trust proxy", 1);
  router.use((req, _res, next) => { req.id = randomUUID(); next(); });

  let workerCheckCache = null;
  router.get("/health", async (req, res) => {
    const deep = req.query.deep === "1" || req.query.deep === "true";
    if (!deep) { res.status(200).json({ ok: true }); return; }
    const now = Date.now();
    if (!workerCheckCache || workerCheckCache.at + 60_000 < now) {
      workerCheckCache = { at: now, value: await runWorkerCheck() };
    }
    const worker = workerCheckCache.value;
    const ready = Boolean(worker.ok && worker.reachable && worker.modules?.pymupdf);
    res.status(ready ? 200 : 503).json({ ok: ready, worker });
  });

  const sharedStore = createSharedRateLimitStore(process.env);
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: maxRequests,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    ...(sharedStore ? { store: sharedStore } : {}),
    message: { error: "Too many Paperloom processing requests from this address. Please try again later." },
  });

  router.post("/process", limiter, requestTemp, (req, res) => {
    req.abortController = new AbortController();
    res.once("close", () => { if (!res.writableEnded) req.abortController.abort(); });
    upload.array("files", MAX_FILES)(req, res, async (uploadError) => {
      if (uploadError) {
        await rm(req.paperloomTemp, { recursive: true, force: true }).catch(() => {});
        sendUploadError(res, uploadError);
        return;
      }
      try {
        const operation = prepareOperation(req);
        const result = await runOperation(req, operation);
        if (result.kind === "fields") res.status(200).json({ fields: result.fields, message: result.message });
        else if (result.kind === "matches") res.status(200).json({ matches: result.matches, message: result.message });
        else await sendFileResult(res, result);
      } catch (error) {
        sendFailure(req, res, error);
      } finally {
        await rm(req.paperloomTemp, { recursive: true, force: true }).catch(() => {});
      }
    });
  });

  const jobs = createJobManager();
  router.post("/jobs", limiter, requestTemp, (req, res) => {
    upload.array("files", MAX_FILES)(req, res, async (uploadError) => {
      if (uploadError) {
        await rm(req.paperloomTemp, { recursive: true, force: true }).catch(() => {});
        sendUploadError(res, uploadError);
        return;
      }
      try {
        const operation = prepareOperation(req);
        const job = jobs.create({ operation, tempDir: req.paperloomTemp, outputDir: req.paperloomOutput });
        res.status(202).json({
          id: job.id,
          status: job.status,
          statusUrl: `/api/jobs/${job.id}`,
          resultUrl: `/api/jobs/${job.id}/result`,
          expiresAt: job.expiresAt,
        });
      } catch (error) {
        await rm(req.paperloomTemp, { recursive: true, force: true }).catch(() => {});
        sendFailure(req, res, error);
      }
    });
  });

  router.get("/jobs/:id", (req, res) => {
    const job = jobs.get(req.params.id);
    if (!job) { res.status(404).json({ error: "That job is unknown or has expired." }); return; }
    res.setHeader("Cache-Control", "no-store");
    res.status(200).json(jobSummary(job));
  });

  router.get("/jobs/:id/result", async (req, res) => {
    const job = jobs.get(req.params.id);
    if (!job) { res.status(404).json({ error: "That job is unknown or has expired." }); return; }
    if (job.status !== "done") {
      res.status(409).json({ error: "The result is not ready yet.", status: job.status });
      return;
    }
    if (job.result?.kind !== "file") {
      res.status(400).json({ error: "This job has no file result." });
      return;
    }
    try {
      await sendFileResult(res, job.result);
    } catch (error) {
      sendFailure(req, res, error);
    }
  });

  router.delete("/jobs/:id", (req, res) => {
    jobs.remove(req.params.id);
    res.status(204).end();
  });

  router.use(async (err, req, res, _next) => {
    if (req.paperloomTemp) await rm(req.paperloomTemp, { recursive: true, force: true }).catch(() => {});
    if (!res.headersSent) {
      const validation = err instanceof HttpError;
      if (!validation) reportServerError(req, err, 500);
      res.status(validation ? err.status : 400).json({ error: err?.message || "Request could not be processed." });
    }
  });
  return router;
}
