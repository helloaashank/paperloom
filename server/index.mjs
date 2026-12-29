import { createServer } from "node:http";
import express from "express";
import { createApiApp } from "./api.mjs";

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
// In Vercel services mode the "app" service serves the static frontend.
// This Node service only handles the API.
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
