# iLovePDF online catalog → Paperloom coverage

**Catalog checked:** 16 December 2026. Scope is iLovePDF's online PDF-tool catalog, not its separate iLoveIMG/iLoveSign products, desktop/mobile applications, or developer API. Tool names and availability are taken from iLovePDF's official [plan comparison](https://www.ilovepdf.com/pricing), with behavior checked against its [user guide](https://www.ilovepdf.com/help/documentation) and URL inventory in its [sitemap](https://www.ilovepdf.com/sitemap.xml).

Paperloom is keeping its warm-paper/forest-green/persimmon identity. Processing will be hybrid: existing tools stay browser-local; new advanced tools may send a file to Paperloom's backend. The UI must make the processing location clear before upload. Backend work files are temporary and must be removed at the end of the request.

## Catalog checklist

| iLovePDF online tool | Paperloom mapping/status | Implementation notes |
| --- | --- | --- |
| Merge PDF | Existing: Merge PDF | Browser-local. |
| Split PDF | Existing: Split & extract | Browser-local page ranges/extraction. |
| Split PDF (Smart) | Implemented: Smart split | Server-side split at blank-page separators; heuristic rather than semantic section detection. |
| Compress PDF | Existing: Compress PDF | Browser-local raster/recompress; warns that text/forms/links are flattened. |
| Office to PDF | Implemented: Office to PDF | LibreOffice-backed server processing; layout depends on LibreOffice and source compatibility. |
| Word to PDF | Implemented: Word to PDF | DOC/DOCX and supported office formats sent to LibreOffice. |
| PowerPoint to PDF | Implemented: PowerPoint to PDF | PPT/PPTX and supported office formats sent to LibreOffice. |
| Excel to PDF | Implemented: Excel to PDF | XLS/XLSX and supported office formats sent to LibreOffice. |
| PDF to Office | Implemented: PDF to Office | Output-format selector for Word, PowerPoint or Excel exports below. |
| PDF to Word | Implemented: PDF to Word | Server-side editable reconstruction; fidelity differs from original. |
| PDF to Word (OCR) | Implemented: PDF to Word (OCR) | OCR first, then reconstruction; layout is approximate. |
| PDF to PowerPoint | Implemented: PDF to PowerPoint | One editable slide per page; layout can vary from the source. |
| PDF to PowerPoint (OCR) | Implemented: PDF to PowerPoint (OCR) | OCR first, then slide reconstruction; layout is approximate. |
| PDF to Excel | Implemented: PDF to Excel | Extracts page text into a workbook; not a table-perfect conversion. |
| PDF to Excel (OCR) | Implemented: PDF to Excel (OCR) | OCR first, then page-text workbook reconstruction. |
| OCR PDF | Implemented: OCR PDF | OCRmyPDF searchable-text processing on the configured server runtime. |
| OCR PDF (Advanced) | Implemented: OCR PDF (Advanced) | OCR with deskew, rotation and cleanup options. |
| PDF to JPG | Implemented: PDF to JPG | JPG pages delivered as a ZIP; the browser-local PNG tool remains available. |
| Image to PDF | Existing: Images to PDF | Browser-local PNG/JPG/WebP input. |
| Add page numbers | Existing: Add page numbers | Browser-local. |
| Add watermark | Existing: Add watermark | Browser-local text watermark. |
| Rotate PDF | Existing: Rotate pages | Browser-local. |
| Unlock PDF | Implemented: Unlock PDF | Requires the document's current password; does not bypass unknown passwords. |
| Protect PDF | Implemented: Protect PDF | Encrypts with a user-chosen password. |
| Remove PDF pages | Existing: Remove pages | Browser-local; refuses empty output. |
| Reorder PDF pages | Existing: Reorder pages | Browser-local; complete 1-based ordering. |
| Organize PDF pages | Coming soon | Combined thumbnail-driven reorder/remove workflow is not available yet; separate reorder/remove tools are ready. |
| PDF to PDF/A | Coming soon | Worker path exists, but the UI stays gated pending validation of the configured archival profile and output. |
| Repair PDF | Implemented: Repair PDF | Attempts structural recovery; reports failure rather than returning unchanged/corrupt input. |
| Web to PDF | Implemented: Web to PDF | Server-side renderer validates public URLs and redirects; not intended for private pages. |
| Edit PDF | Implemented: Edit PDF | Adds typed text at a specified page and coordinates; does not offer full visual editing. |
| Sign PDF | Implemented: Sign PDF | Visible typed signature only; not a certificate-based digital signature. |
| Scan to PDF | Implemented: Scan to PDF | Converts selected images to PDF with optional grayscale; no OCR claim. |
| Redact PDF | Implemented: Redact PDF | Applies permanent PDF redaction to user-entered page coordinates; user must inspect the source and confirm. |
| Redact PDF (Smart) | Coming soon | Detection-preview-approval workflow is not yet exposed. |
| Compare PDF | Implemented: Compare PDF | Returns a text diff; it is not a visual pixel-by-pixel comparison. |
| PDF Forms | Implemented: PDF Forms | Lists detected AcroForm controls, then fills named fields. |
| Crop PDF | Implemented: Crop PDF | Applies equal page margins entered in PDF points; no visual crop preview yet. |
| AI Summarizer (Standard) | Gated | Requires a billable hosted-model integration and public-API abuse controls. |
| AI Summarizer (Advanced) | Gated | Requires hosted AI model, longer-document handling, and explicit budget/cap configuration. |
| Translate PDF (Standard) | Gated | Requires hosted translation/LLM, language selection, and cost/abuse controls. |
| Translate PDF (Advanced) | Gated | Requires hosted AI model, long-document handling, and explicit budget/cap configuration. |
| PDF to Markdown | Implemented: PDF to Markdown | Server-side text extraction preserves page boundaries and basic reading order. |

## Privacy and operating constraints

- Keep the six original tools and four already-added page tools in the browser wherever feasible; no need to route them through the server.
- For server-backed work, show an accessible notice before file selection or URL submission that explains the upload or server fetch. Do not make the local-only privacy claim for those tools.
- Limit accepted file size, processing duration, batch size, and temporary-file lifetime. Never keep document contents in a durable database or object store by default.
- Protect public endpoints with per-IP rate limits, safe parser settings, no-shell command execution, and strict URL-fetch rules. AI features additionally need owner-approved spend limits and usage caps before activation.
- Do not claim cryptographic signature, PDF/A conformance, successful repair, or secure redaction unless the backend verifies that property.

## Official sources

- [iLovePDF plan comparison / complete tools grid](https://www.ilovepdf.com/pricing)
- [iLovePDF user guide](https://www.ilovepdf.com/help/documentation)
- [iLovePDF sitemap](https://www.ilovepdf.com/sitemap.xml)
