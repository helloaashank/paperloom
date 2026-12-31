import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const root = process.cwd();
const sourcePath = path.join(root, "src/App.tsx");
const source = await fs.readFile(sourcePath, "utf8");
const definitionLines = source.match(/^\s*\{ id: "[^"]+", name: "[^"]+", description: "[^"]+", category: "[^"]+", status: "[^"]+"[^\n]*$/gm) || [];
const tools = definitionLines.map((line) => {
  const match = line.match(/\{ id: "([^"]+)", name: "([^"]+)", description: "([^"]+)", category: "([^"]+)", status: "([^"]+)"([^}]*)\}/);
  if (!match) return null;
  const [, id, name, description, category, status, suffix] = match;
  const slug = name.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return { id, name, description, category, status, server: /server: true/.test(suffix), slug };
}).filter(Boolean);
if (tools.length < 20) throw new Error(`Expected the tool catalog; parsed only ${tools.length} tools.`);

const escapeHtml = (value) => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
const originValue = process.env.PAPERLOOM_PUBLIC_ORIGIN || "https://lovemypdf.vercel.app";
let origin = "";
if (originValue) {
  const parsed = new URL(originValue);
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.pathname !== "/" || parsed.search || parsed.hash) throw new Error("PAPERLOOM_PUBLIC_ORIGIN must be an HTTPS origin only.");
  origin = parsed.origin;
}
const jsonLd = (value) => `<script type="application/ld+json">${JSON.stringify(value).replaceAll("<", "\\u003c")}</script>`;

function toolFaqs(tool) {
  return [
    {
      question: `Is ${tool.name} free to use?`,
      answer: "Yes. Paperloom offers this tool without an account. Usage limits may apply to server-processed files.",
    },
    {
      question: "Are my PDF files stored?",
      answer: tool.server
        ? "Files are used for temporary processing and removed when the request ends."
        : "The file stays in your browser for this operation.",
    },
    {
      question: "Do I need to install anything?",
      answer: "No. Open this page in a modern browser, choose your file and download the result.",
    },
    {
      question: "Where does processing happen?",
      answer: tool.server
        ? "Processing happens on Paperloom's server. The upload is disclosed before you start, and working files are removed when the request ends."
        : "Processing happens in your browser. Your file is not uploaded to Paperloom for this operation.",
    },
  ];
}

// The route manifest also feeds the platform-generated sitemap. List only pages
// intended for indexing; coming-soon pages remain directly addressable as static
// files, but carry noindex and must not be advertised as search landing pages.
const indexableTools = tools.filter((tool) => tool.status === "Ready");
const routeEntries = [{ path: "/", title: "Paperloom — PDFs, in good hands" }, ...indexableTools.map((tool) => ({ path: `/tools/${tool.slug}/`, title: `${tool.name} | Paperloom` }))];
await fs.mkdir(path.join(root, "public"), { recursive: true });
await fs.writeFile(path.join(root, "public/manus-routes.json"), `${JSON.stringify({ routes: routeEntries }, null, 2)}\n`);

if (!process.argv.includes("--pages")) process.exit(0);
const dist = path.join(root, "dist");
const shell = await fs.readFile(path.join(dist, "index.html"), "utf8");
const entries = [];
const homeTitle = "Paperloom — Free Online PDF Tools";
const homeDescription = "Merge, split, compress, convert, and edit PDFs online with Paperloom. Free tools with browser-local or temporary server processing.";
const homeKeywords = ["free PDF tools", "online PDF tools", "compress PDF", "merge PDF", "convert PDF", "Paperloom"];
const homeCanonical = origin ? `<link rel="canonical" href="${origin}/">` : "";
const homeSocial = origin ? `<meta property="og:type" content="website"><meta property="og:title" content="${escapeHtml(homeTitle)}"><meta property="og:description" content="${escapeHtml(homeDescription)}"><meta property="og:url" content="${origin}/"><meta property="og:site_name" content="Paperloom"><meta property="og:image" content="${origin}/paperloom-mark.svg"><meta name="twitter:card" content="summary"><meta name="twitter:title" content="${escapeHtml(homeTitle)}"><meta name="twitter:description" content="${escapeHtml(homeDescription)}"><meta name="twitter:image" content="${origin}/paperloom-mark.svg">` : "";
const homeStructuredData = origin ? jsonLd([
  { "@context": "https://schema.org", "@type": "WebSite", name: "Paperloom", url: `${origin}/` },
  {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "Paperloom",
    url: `${origin}/`,
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "Any",
    description: homeDescription,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  },
]) : "";
const homeBody = `<div class="app-shell"><header class="site-header"><a class="brand" href="/" aria-label="Paperloom home"><span class="brand-mark" aria-hidden="true">P</span><span>paperloom<span class="brand-period">.</span></span></a><nav class="main-nav" aria-label="Main navigation"><a href="#tools">PDF tools</a><a href="#privacy">Privacy</a></nav></header><main class="tool-landing"><section class="tool-landing-hero"><p class="eyebrow">PDF TOOLS, THOUGHTFULLY MADE</p><h1>A little less paperwork<span class="brand-period">.</span></h1><p class="tool-landing-lede">${escapeHtml(homeDescription)}</p></section><section id="tools" class="tool-landing-content"><article><h2>Choose a PDF task</h2><p>Open a dedicated Paperloom page for a specific PDF job, read how the tool works, then launch it directly.</p><ul>${indexableTools.map((tool) => `<li><a href="/tools/${tool.slug}/">${escapeHtml(tool.name)}</a> — ${escapeHtml(tool.description)}</li>`).join("")}</ul><h2 id="privacy">Privacy and file processing</h2><p>Many quick tasks run in your browser. Some advanced tools upload selected files for temporary processing; each tool page explains which applies before you begin.</p></article><aside><h2>PDF help, without the fuss</h2><p>Paperloom brings common PDF jobs into one focused toolkit. Choose a task above to see its details and available workflow.</p></aside></section></main><footer class="site-footer"><a class="brand footer-brand" href="/"><span class="brand-mark" aria-hidden="true">P</span><span>paperloom<span class="brand-period">.</span></span></a><p>Handy PDF tools. Files kept close.</p></footer></div>`;
const homeHtml = shell.replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(homeTitle)}</title>`)
  .replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${escapeHtml(homeDescription)}"><meta name="keywords" content="${homeKeywords.map(escapeHtml).join(", ")}">${homeCanonical}${homeSocial}`)
  .replace("</head>", `${homeStructuredData}</head>`)
  .replace(/<div id="root"><\/div>/, `<div id="root">${homeBody}</div>`);
await fs.writeFile(path.join(dist, "index.html"), homeHtml);

for (const tool of tools) {
  const urlPath = `/tools/${tool.slug}/`;
  const ready = tool.status === "Ready";
  const title = `${tool.name} | Free Online PDF Tool | Paperloom`;
  const description = `Use Paperloom to ${tool.description.charAt(0).toLowerCase()}${tool.description.slice(1)} ${tool.server ? "This tool uploads your file for temporary server processing." : "Your file stays in your browser."}`.slice(0, 158);
  const keywords = [tool.name, `free ${tool.name.toLowerCase()}`, `${tool.name.toLowerCase()} online`, "PDF tool", "Paperloom", "online PDF tools"];
  const canonical = origin ? `<link rel="canonical" href="${origin}${urlPath}">` : "";
  const social = origin ? `<meta property="og:type" content="website"><meta property="og:title" content="${escapeHtml(title)}"><meta property="og:description" content="${escapeHtml(description)}"><meta property="og:url" content="${origin}${urlPath}"><meta property="og:site_name" content="Paperloom"><meta property="og:image" content="${origin}/paperloom-mark.svg"><meta name="twitter:card" content="summary"><meta name="twitter:title" content="${escapeHtml(title)}"><meta name="twitter:description" content="${escapeHtml(description)}"><meta name="twitter:image" content="${origin}/paperloom-mark.svg">` : "";
  const faqs = toolFaqs(tool);
  const structuredData = ready && origin ? jsonLd([
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: tool.name,
      description: tool.description,
      url: `${origin}${urlPath}`,
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Any",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      isPartOf: { "@type": "WebSite", name: "Paperloom", url: `${origin}/` },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${origin}/` },
        { "@type": "ListItem", position: 2, name: "PDF tools", item: `${origin}/#tools` },
        { "@type": "ListItem", position: 3, name: tool.name, item: `${origin}${urlPath}` },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faqs.map((faq) => ({
        "@type": "Question",
        name: faq.question,
        acceptedAnswer: { "@type": "Answer", text: faq.answer },
      })),
    },
  ]) : "";
  const action = ready
    ? `<a class="button button-primary" href="/?tool=${escapeHtml(tool.id)}#tools" data-paperloom-tool="${escapeHtml(tool.id)}">Use ${escapeHtml(tool.name)} <span aria-hidden="true">↗</span></a>`
    : `<p class="tool-coming-note">This tool is listed in the catalog and is not available yet.</p>`;
  const body = `<div class="app-shell"><header class="site-header"><a class="brand" href="/" aria-label="Paperloom home"><span class="brand-mark" aria-hidden="true">P</span><span>paperloom<span class="brand-period">.</span></span></a><nav class="main-nav" aria-label="Main navigation"><a href="/#tools">All PDF tools</a><a href="/#privacy">Privacy</a></nav></header><main class="tool-landing"><nav class="tool-breadcrumb" aria-label="Breadcrumb"><a href="/">Home</a><span aria-hidden="true">/</span><a href="/#tools">PDF tools</a><span aria-hidden="true">/</span><span>${escapeHtml(tool.name)}</span></nav><section class="tool-landing-hero"><p class="eyebrow">${escapeHtml(tool.category.toUpperCase())} · PAPERLOOM PDF TOOL</p><h1>${escapeHtml(tool.name)}<span class="brand-period">.</span></h1><p class="tool-landing-lede">${escapeHtml(tool.description)} ${tool.server ? "Files are uploaded to Paperloom for temporary processing and removed when the request ends." : "Your PDF is processed locally in your browser; it is not uploaded."}</p>${action}</section><section class="tool-landing-content"><article><h2>How to ${escapeHtml(tool.name.toLowerCase())}</h2><ol><li>Choose a PDF from your device${tool.server ? " and review the upload notice" : ""}.</li><li>Set the options for the result you need.</li><li>Run the tool and download the finished file.</li></ol><h2>About this PDF tool</h2><p>${escapeHtml(tool.description)} Paperloom keeps the workflow simple: select your document, make the requested change, and save the result. No account is required.</p><h2>Privacy and processing</h2><p>${tool.server ? "This tool sends the selected file to Paperloom's server for temporary processing. Do not upload confidential documents unless you are comfortable with server processing." : "This tool runs in your browser. Your PDF is not uploaded to Paperloom for this operation."}</p><h2>Frequently asked questions</h2>${faqs.map((faq) => `<details><summary>${escapeHtml(faq.question)}</summary><p>${escapeHtml(faq.answer)}</p></details>`).join("")}<p><a href="/#tools">Browse every Paperloom PDF tool</a></p></article><aside><h2>More PDF tools</h2><ul>${tools.filter((item) => item.id !== tool.id && item.category === tool.category && item.status === "Ready").slice(0, 8).map((item) => `<li><a href="/tools/${item.slug}/">${escapeHtml(item.name)}</a></li>`).join("")}</ul></aside></section></main><footer class="site-footer"><a class="brand footer-brand" href="/"><span class="brand-mark" aria-hidden="true">P</span><span>paperloom<span class="brand-period">.</span></span></a><p>Thoughtful PDF tools, in good hands.</p></footer></div>`;
  let html = shell.replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(title)}</title>`)
    .replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${escapeHtml(description)}"><meta name="keywords" content="${keywords.map(escapeHtml).join(", ")}">${canonical}${social}`)
    .replace("</head>", `${structuredData}</head>`)
    .replace(/<div id="root"><\/div>/, `<div id="root">${body}</div>`);
  if (!ready) html = html.replace("<head>", '<head><meta name="robots" content="noindex,follow">');
  const outDir = path.join(dist, "tools", tool.slug);
  await fs.mkdir(outDir, { recursive: true });
  await fs.writeFile(path.join(outDir, "index.html"), html);
  if (ready) entries.push(`${origin}${urlPath}`);
}
if (origin) {
  const xmlEscape = (text) => escapeHtml(text).replaceAll("&#39;", "&apos;");
  const urls = [`${origin}/`, ...entries].map((loc) => `<url><loc>${xmlEscape(loc)}</loc></url>`).join("");
  await fs.writeFile(path.join(dist, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`);
  await fs.writeFile(path.join(dist, "robots.txt"), `User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${origin}/sitemap.xml\n`);
} else {
  await fs.rm(path.join(dist, "sitemap.xml"), { force: true });
  await fs.rm(path.join(dist, "robots.txt"), { force: true });
}
console.log(`Generated ${tools.length} tool HTML pages; ${routeEntries.length} indexable routes configured for ${origin}.`);
