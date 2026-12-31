import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createServer } from "node:http";
import { createApiApp } from "../server/api.mjs";

let server;
let base;

before(async () => {
  server = createServer(createApiApp());
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test("health check answers without rate-limit headers", async () => {
  const response = await fetch(`${base}/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
  assert.equal(response.headers.get("ratelimit-limit"), null);
});

test("rejects unknown server tools before any processing starts", async () => {
  const form = new FormData();
  form.set("tool", "merge");
  const response = await fetch(`${base}/process`, { method: "POST", body: form });
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /not available/);
});

test("validates missing files, wrong counts and upload rules", async () => {
  const missing = new FormData();
  missing.set("tool", "ocr-pdf");
  let response = await fetch(`${base}/process`, { method: "POST", body: missing });
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /Choose a file/);

  const oneFile = new FormData();
  oneFile.set("tool", "compare-pdf");
  oneFile.append("files", new Blob(["%PDF-1.4"], { type: "application/pdf" }), "a.pdf");
  response = await fetch(`${base}/process`, { method: "POST", body: oneFile });
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /exactly two PDFs/);

  const unexpectedFile = new FormData();
  unexpectedFile.set("tool", "web-to-pdf");
  unexpectedFile.append("files", new Blob(["%PDF-1.4"], { type: "application/pdf" }), "a.pdf");
  response = await fetch(`${base}/process`, { method: "POST", body: unexpectedFile });
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /not an uploaded file/);

  const emptyFile = new FormData();
  emptyFile.set("tool", "ocr-pdf");
  emptyFile.append("files", new Blob([""], { type: "application/pdf" }), "empty.pdf");
  response = await fetch(`${base}/process`, { method: "POST", body: emptyFile });
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /empty/);
});

test("job endpoints reject invalid tools and unknown job ids", async () => {
  const form = new FormData();
  form.set("tool", "merge");
  const response = await fetch(`${base}/jobs`, { method: "POST", body: form });
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /not available/);

  const status = await fetch(`${base}/jobs/does-not-exist`);
  assert.equal(status.status, 404);
  const result = await fetch(`${base}/jobs/does-not-exist/result`);
  assert.equal(result.status, 404);
  const remove = await fetch(`${base}/jobs/does-not-exist`, { method: "DELETE" });
  assert.equal(remove.status, 204);
});

test("processing requests are rate limited and health checks are not", async () => {
  const form = new FormData();
  form.set("tool", "merge");
  const response = await fetch(`${base}/process`, { method: "POST", body: form });
  assert.ok(response.headers.get("ratelimit-limit") || response.headers.get("ratelimit-policy"), "rate-limit header is missing");
  for (let index = 0; index < 2; index += 1) {
    const health = await fetch(`${base}/health`);
    assert.equal(health.headers.get("ratelimit-limit"), null);
  }
});
