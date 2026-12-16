# iLovePDF online catalog → Paperloom coverage

**Catalog checked:** 16 December 2026. Scope is iLovePDF's online PDF-tool catalog, not its separate iLoveIMG/iLoveSign products, desktop/mobile applications, or developer API. Tool names and availability are taken from iLovePDF's official [plan comparison](https://www.ilovepdf.com/pricing), with behavior checked against its [user guide](https://www.ilovepdf.com/help/documentation) and URL inventory in its [sitemap](https://www.ilovepdf.com/sitemap.xml).

Paperloom is keeping its warm-paper/forest-green/persimmon identity. Processing will be hybrid: existing tools stay browser-local; new advanced tools may send a file to Paperloom's backend. The UI must make the processing location clear before upload. Backend work files are temporary and must be removed at the end of the request.

## Catalog checklist

| iLovePDF online tool | Paperloom mapping/status | Implementation notes |
| --- | --- | --- |
| Merge PDF | Existing: Merge PDF | Browser-local. |
| Split PDF | Existing: Split & extract | Browser-local page ranges/extraction. |
| Split PDF (Smart) | Planned | Smart section detection; define safe fallback/manual split. |
| Compress PDF | Existing: Compress PDF | Browser-local raster/recompress; warns that text/forms/links are flattened. |
| Office to PDF | Planned | LibreOffice-backed, server processed. |
| Word to PDF | Planned | DOC/DOCX to PDF via office conversion engine. |
| PowerPoint to PDF | Planned | PPT/PPTX to PDF via office conversion engine. |
| Excel to PDF | Planned | XLS/XLSX to PDF via office conversion engine. |
| PDF to Office | Planned | Umbrella for Word, PowerPoint and Excel exports below. |
| PDF to Word | Planned | Server-side editable reconstruction; fidelity differs from original. |
| PDF to Word (OCR) | Planned | OCR first, then reconstruction. |
| PDF to PowerPoint | Planned | One editable slide per page; layout can vary from the source. |
| PDF to PowerPoint (OCR) | Planned | OCR first, then slide reconstruction. |
| PDF to Excel | Planned | Reconstruct extracted tables/text; not a pixel-perfect conversion. |
| PDF to Excel (OCR) | Planned | OCR first, then table/text reconstruction. |
| OCR PDF | Planned | Produce searchable text layer, server processed. |
| OCR PDF (Advanced) | Planned | Advanced deskew/rotation/cleanup workflow; server processed. |
| PDF to JPG | Existing: PDF to images (PNG); planned JPG variant | Preserve PNG tool and add JPG export. |
| Image to PDF | Existing: Images to PDF | Browser-local PNG/JPG/WebP input. |
| Add page numbers | Existing: Add page numbers | Browser-local. |
| Add watermark | Existing: Add watermark | Browser-local text watermark. |
| Rotate PDF | Existing: Rotate pages | Browser-local. |
| Unlock PDF | Planned | Requires the document's current password; do not bypass unknown passwords. |
| Protect PDF | Planned | Encrypt with a user-chosen password. |
| Remove PDF pages | Existing: Remove pages | Browser-local; refuses empty output. |
| Reorder PDF pages | Existing: Reorder pages | Browser-local; complete 1-based ordering. |
| Organize PDF pages | Planned | Thumbnail-driven combined reorder/remove workflow. |
| PDF to PDF/A | Planned | Server-side archival conversion; expose the supported conformance target and validate output. |
| Repair PDF | Planned | Attempt structural recovery; report failure instead of returning unchanged/corrupt input. |
| Web to PDF | Planned | Server-side URL rendering; must defend against SSRF and private-network fetches. |
| Edit PDF | Planned | Text, image, and shape overlays; retain original file locally until export. |
| Sign PDF | Planned | Visible signature workflow; clearly distinguish from certificate-based digital signatures. |
| Scan to PDF | Planned | Camera/photo workflow with page cleanup; no claim of OCR unless OCR actually runs. |
| Redact PDF | Planned | Apply actual redactions, not white cover rectangles; warn if flattening/quality loss is needed. |
| Redact PDF (Smart) | Planned | Detect common patterns, preview every detected item, require user approval before applying. |
| Compare PDF | Planned | Compare extracted text and page-level differences; make fidelity limits clear. |
| PDF Forms | Planned | Detect fields and let user fill existing AcroForm controls. |
| Crop PDF | Planned | Adjust page crop boxes with visible margin/region controls. |
| AI Summarizer (Standard) | Gated | Requires a billable hosted-model integration and public-API abuse controls. |
| AI Summarizer (Advanced) | Gated | Requires hosted AI model, longer-document handling, and explicit budget/cap configuration. |
| Translate PDF (Standard) | Gated | Requires hosted translation/LLM, language selection, and cost/abuse controls. |
| Translate PDF (Advanced) | Gated | Requires hosted AI model, long-document handling, and explicit budget/cap configuration. |
| PDF to Markdown | Planned | Extract text locally or on server; preserve page boundaries and basic reading order. |

## Privacy and operating constraints

- Keep the six original tools and four already-added page tools in the browser wherever feasible; no need to route them through the server.
- For server-backed work, show a pre-submit notice that names the operation and says the selected file will be uploaded for processing. Do not make the local-only privacy claim for those tools.
- Limit accepted file size, processing duration, batch size, and temporary-file lifetime. Never keep document contents in a durable database or object store by default.
- Protect public endpoints with per-IP rate limits, safe parser settings, no-shell command execution, and strict URL-fetch rules. AI features additionally need owner-approved spend limits and usage caps before activation.
- Do not claim cryptographic signature, PDF/A conformance, successful repair, or secure redaction unless the backend verifies that property.

## Official sources

- [iLovePDF plan comparison / complete tools grid](https://www.ilovepdf.com/pricing)
- [iLovePDF user guide](https://www.ilovepdf.com/help/documentation)
- [iLovePDF sitemap](https://www.ilovepdf.com/sitemap.xml)
