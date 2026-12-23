import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const root = process.cwd();
const originInput = process.env.PAPERLOOM_PUBLIC_ORIGIN || "https://paperloom-eta.vercel.app";
const originUrl = new URL(originInput);
if (originUrl.protocol !== "https:" || originUrl.username || originUrl.password || originUrl.pathname !== "/" || originUrl.search || originUrl.hash) {
  throw new Error("PAPERLOOM_PUBLIC_ORIGIN must be an HTTPS origin only.");
}
const origin = originUrl.origin;
const manifest = JSON.parse(await fs.readFile(path.join(root, "public/manus-routes.json"), "utf8"));
if (!Array.isArray(manifest.routes) || manifest.routes.length === 0) throw new Error("The indexable route manifest is empty or invalid.");
const key = (await fs.readFile(path.join(root, "public/indexnow-key.txt"), "utf8")).trim();
if (!/^[A-Za-z0-9-]{8,128}$/.test(key)) throw new Error("The public IndexNow key is missing or invalid.");
const urls = [...new Set(manifest.routes.map(({ path: route }) => {
  if (typeof route !== "string" || !route.startsWith("/") || route.startsWith("//")) throw new Error(`Invalid route in manifest: ${route}`);
  return new URL(route, origin).href;
}))];
if (urls.some((url) => new URL(url).origin !== origin)) throw new Error("Refusing to submit a URL outside the configured production host.");

const response = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify({
    host: originUrl.host,
    key,
    keyLocation: new URL("/indexnow-key.txt", origin).href,
    urlList: urls,
  }),
});
const responseText = await response.text();
if (!response.ok) throw new Error(`IndexNow rejected the submission (HTTP ${response.status})${responseText ? `: ${responseText}` : ""}`);
console.log(`IndexNow accepted ${urls.length} URLs for ${origin} (HTTP ${response.status}).`);
if (response.status === 202) console.log("Key verification is pending; confirm the key file is live at /indexnow-key.txt and retry after validation.");
