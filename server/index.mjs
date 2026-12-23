import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import path from "node:path";
import express from "express";
import { createApiApp } from "./api.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(here, "../dist");
const port = Number(process.env.PORT || 3000);

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(self), microphone=()");
  next();
});
app.get("/_app/health", (_req, res) => res.status(200).json({ ok: true }));
app.use("/api", createApiApp());
app.use(express.static(webRoot, { index: "index.html", maxAge: "1h", fallthrough: true }));
app.use((req, res, next) => {
  if (req.method === "GET" && req.path === "/" && req.accepts("html")) {
    res.sendFile(path.join(webRoot, "index.html"), (error) => { if (error) next(error); });
  } else if (req.method === "GET" && req.accepts("html")) {
    res.status(404).type("html").send("<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"robots\" content=\"noindex,follow\"><title>Page not found | Paperloom</title></head><body><main><h1>Page not found</h1><p>The page you requested does not exist.</p><a href=\"/\">Return to Paperloom</a></main></body></html>");
  } else next();
});
app.use((error, _req, res, _next) => {
  console.error("Paperloom HTTP error:", error?.message || "unknown");
  if (!res.headersSent) res.status(500).json({ error: "Paperloom could not complete that request." });
});

const server = createServer(app);
server.requestTimeout = 120_000;
server.headersTimeout = 30_000;
server.keepAliveTimeout = 5_000;
server.listen(port, "0.0.0.0", () => console.log(`Paperloom server ready on port ${port}`));

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
