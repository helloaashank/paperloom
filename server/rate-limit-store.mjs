const DEFAULT_WINDOW_MS = 15 * 60 * 1000;
const DEFAULT_PREFIX = "paperloom:rl:";

/**
 * Optional shared rate-limit store backed by a Redis REST endpoint (Upstash or
 * compatible). When it is not configured, express-rate-limit uses its in-memory
 * store. The store keeps the same in-process fallback if the shared store fails.
 */
export function createSharedRateLimitStore(env = process.env) {
  const url = (env.PAPERLOOM_RATE_LIMIT_URL || env.UPSTASH_REDIS_REST_URL || "").replace(/\/+$/, "");
  const token = env.PAPERLOOM_RATE_LIMIT_TOKEN || env.UPSTASH_REDIS_REST_TOKEN || "";
  if (!url || !token) return undefined;
  return new RestRateLimitStore(url, token);
}

export class RestRateLimitStore {
  localKeys = false;
  prefix = DEFAULT_PREFIX;
  windowMs = DEFAULT_WINDOW_MS;

  constructor(url, token, { fetchImpl = fetch, prefix = DEFAULT_PREFIX, windowMs = DEFAULT_WINDOW_MS } = {}) {
    this.url = url.replace(/\/+$/, "");
    this.token = token;
    this.fetchImpl = fetchImpl;
    this.prefix = prefix;
    this.windowMs = windowMs;
    this.memory = new Map();
  }

  init(options = {}) {
    if (Number.isFinite(options.windowMs) && options.windowMs > 0) this.windowMs = options.windowMs;
    if (typeof options.prefix === "string" && options.prefix) this.prefix = options.prefix;
  }

  async command(command) {
    const response = await this.fetchImpl(this.url, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(command),
      signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) throw new Error(`Rate-limit store returned HTTP ${response.status}.`);
    const data = await response.json();
    if (data && data.error) throw new Error("Rate-limit store command failed.");
    return data?.result;
  }

  memoryIncrement(key) {
    const now = Date.now();
    const current = this.memory.get(key);
    if (!current || current.resetAt <= now) {
      const entry = { totalHits: 1, resetAt: now + this.windowMs };
      this.memory.set(key, entry);
      return { totalHits: entry.totalHits, resetTime: new Date(entry.resetAt) };
    }
    current.totalHits += 1;
    return { totalHits: current.totalHits, resetTime: new Date(current.resetAt) };
  }

  async increment(key) {
    const redisKey = `${this.prefix}${key}`;
    try {
      const totalHits = Number(await this.command(["INCR", redisKey]));
      if (!Number.isFinite(totalHits) || totalHits < 1) throw new Error("Invalid counter value.");
      if (totalHits === 1) await this.command(["PEXPIRE", redisKey, this.windowMs]).catch(() => {});
      return { totalHits, resetTime: new Date(Date.now() + this.windowMs) };
    } catch {
      return this.memoryIncrement(redisKey);
    }
  }

  async decrement(key) {
    const redisKey = `${this.prefix}${key}`;
    try {
      await this.command(["DECR", redisKey]);
    } catch {
      const entry = this.memory.get(redisKey);
      if (entry && entry.totalHits > 0) entry.totalHits -= 1;
    }
  }

  async resetKey(key) {
    const redisKey = `${this.prefix}${key}`;
    this.memory.delete(redisKey);
    try {
      await this.command(["DEL", redisKey]);
    } catch {
      // The shared store is unavailable; the local counter is already cleared.
    }
  }

  async resetAll() {
    this.memory.clear();
  }
}
