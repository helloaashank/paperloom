import process from "node:process";

const originInput = process.env.PAPERLOOM_PUBLIC_ORIGIN || "https://lovemypdf.vercel.app";
const originUrl = new URL(originInput);
if (originUrl.protocol !== "https:" || originUrl.username || originUrl.password || originUrl.pathname !== "/" || originUrl.search || originUrl.hash) {
  throw new Error("PAPERLOOM_PUBLIC_ORIGIN must be an HTTPS origin only.");
}
const origin = originUrl.origin;
const deep = process.argv.includes("--deep") || process.env.PAPERLOOM_LIVE_DEEP === "1";
const results = [];

async function check(name, run) {
  try {
    const detail = await run();
    results.push({ name, ok: true });
    console.log(`PASS ${name}${detail ? ` — ${detail}` : ""}`);
  } catch (error) {
    results.push({ name, ok: false, detail: error instanceof Error ? error.message : String(error) });
    console.log(`FAIL ${name} — ${error instanceof Error ? error.message : String(error)}`);
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function get(pathname, init) {
  return fetch(`${origin}${pathname}`, { redirect: "manual", ...init });
}

await check("Google verification file", async () => {
  const response = await get("/google42e405840dececb5.html");
  assert(response.status === 200, `expected HTTP 200, got ${response.status}`);
  const text = (await response.text()).trim();
  assert(text === "google-site-verification: google42e405840dececb5.html", "verification body does not match");
  return "HTTP 200, correct body";
});

await check("robots.txt uses the site address", async () => {
  const response = await get("/robots.txt");
  assert(response.status === 200, `expected HTTP 200, got ${response.status}`);
  const text = await response.text();
  assert(text.includes(`Sitemap: ${origin}/sitemap.xml`), `missing sitemap line for ${origin}`);
  for (const line of text.split("\n").filter((item) => item.toLowerCase().startsWith("sitemap:"))) {
    assert(line.trim() === `Sitemap: ${origin}/sitemap.xml`, `unexpected sitemap line: ${line.trim()}`);
  }
  return `${origin}/sitemap.xml`;
});

await check("sitemap.xml lists tool pages on this site address", async () => {
  const response = await get("/sitemap.xml");
  assert(response.status === 200, `expected HTTP 200, got ${response.status}`);
  const text = await response.text();
  assert(text.includes(`<loc>${origin}/</loc>`), "home page is missing");
  assert(text.includes(`<loc>${origin}/tools/merge-pdf/</loc>`), "merge PDF page is missing");
  const locs = [...text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  const outside = locs.filter((loc) => new URL(loc).origin !== origin);
  assert(outside.length === 0, `sitemap contains other hosts: ${outside.slice(0, 3).join(", ")}`);
  return `${locs.length} URLs`;
});

await check("home page canonical address", async () => {
  const response = await get("/");
  assert(response.status === 200, `expected HTTP 200, got ${response.status}`);
  const html = await response.text();
  assert(html.includes(`<link rel="canonical" href="${origin}/">`), "canonical link is missing or wrong");
  assert(html.includes('"@type":"WebSite"'), "structured data is missing");
  return "canonical and structured data present";
});

await check("tool page and FAQ structured data", async () => {
  const response = await get("/tools/merge-pdf/");
  assert(response.status === 200, `expected HTTP 200, got ${response.status}`);
  const html = await response.text();
  assert(html.includes(`<link rel="canonical" href="${origin}/tools/merge-pdf/">`), "tool canonical is missing or wrong");
  assert(html.includes('"@type":"FAQPage"'), "FAQ structured data is missing");
  assert(html.includes("Frequently asked questions"), "FAQ content is missing");
  return "/tools/merge-pdf/";
});

await check("API health", async () => {
  const response = await get("/api/health");
  assert(response.status === 200, `expected HTTP 200, got ${response.status}`);
  const data = await response.json();
  assert(data.ok === true, "health response is not ok");
  return "ok";
});

if (deep) {
  await check("API deep health (worker programs and modules)", async () => {
    const response = await get("/api/health?deep=1");
    const data = await response.json();
    assert(response.status === 200 && data.ok === true, data.worker?.error || "worker is not ready; deploy the server on an image with Python and the PDF programs");
    const missingPrograms = Object.entries(data.worker?.executables || {}).filter(([, present]) => !present).map(([name]) => name);
    const missingModules = Object.entries(data.worker?.modules || {}).filter(([, present]) => !present).map(([name]) => name);
    return `worker ${data.worker?.python || "ok"}${missingPrograms.length ? `; optional programs missing: ${missingPrograms.join(", ")}` : ""}${missingModules.length ? `; optional modules missing: ${missingModules.join(", ")}` : ""}`;
  });
}

await check("API validation path", async () => {
  const form = new FormData();
  form.set("tool", "not-a-real-tool");
  const response = await get("/api/process", { method: "POST", body: form });
  assert(response.status === 400, `expected HTTP 400, got ${response.status}`);
  const data = await response.json();
  assert(typeof data.error === "string" && data.error.length > 0, "error message is missing");
  return "rejects unknown tools";
});

const failed = results.filter((item) => !item.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed for ${origin}.`);
if (failed.length) process.exitCode = 1;
