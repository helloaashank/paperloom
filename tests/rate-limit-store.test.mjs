import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createServer } from "node:http";
import { RestRateLimitStore, createSharedRateLimitStore } from "../server/rate-limit-store.mjs";

let server;
let url;
const calls = [];
const hits = new Map();

before(async () => {
  server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    const command = JSON.parse(body);
    calls.push({ authorization: req.headers.authorization, command });
    res.writeHead(200, { "content-type": "application/json" });
    if (command[0] === "INCR") {
      const key = command[1];
      hits.set(key, (hits.get(key) || 0) + 1);
      res.end(JSON.stringify({ result: hits.get(key) }));
      return;
    }
    res.end(JSON.stringify({ result: "OK" }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  url = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test("is disabled when no shared store is configured", () => {
  assert.equal(createSharedRateLimitStore({}), undefined);
});

test("counts hits in the shared REST store when configured", async () => {
  const store = createSharedRateLimitStore({ PAPERLOOM_RATE_LIMIT_URL: url, PAPERLOOM_RATE_LIMIT_TOKEN: "test-token" });
  assert.ok(store);
  store.init({ windowMs: 60000, prefix: "paperloom:rl:" });
  const first = await store.increment("203.0.113.9");
  const second = await store.increment("203.0.113.9");
  assert.equal(first.totalHits, 1);
  assert.equal(second.totalHits, 2);
  assert.ok(first.resetTime instanceof Date);
  assert.ok(calls.some((call) => call.command[0] === "INCR" && call.command[1] === "paperloom:rl:203.0.113.9" && call.authorization === "Bearer test-token"));
  assert.ok(calls.some((call) => call.command[0] === "PEXPIRE" && call.command[1] === "paperloom:rl:203.0.113.9" && call.command[2] === 60000));
});

test("falls back to local memory when the shared store fails", async () => {
  const store = new RestRateLimitStore("http://127.0.0.1:1", "token", { fetchImpl: () => Promise.reject(new Error("store is down")) });
  store.init({ windowMs: 60000 });
  const first = await store.increment("198.51.100.1");
  const second = await store.increment("198.51.100.1");
  assert.equal(first.totalHits, 1);
  assert.equal(second.totalHits, 2);
  await store.resetKey("198.51.100.1");
  const afterReset = await store.increment("198.51.100.1");
  assert.equal(afterReset.totalHits, 1);
});
