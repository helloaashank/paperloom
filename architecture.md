# Paperloom architecture and design

## Product structure

Paperloom is a React 19 + TypeScript + Vite single-page application. Its catalog opens a shared, accessible tool dialog. File parsing and quick page edits run in browser modules using `pdf-lib`, `pdfjs-dist`, and `jszip` whenever practical. A same-origin `/api` on the Node application server dispatches advanced Office/PDF/OCR tasks to a request-isolated Python worker.

The WebDev project uses a static frontend build plus a server container. `features.server` is enabled; the database remains disabled. Server requests store uploads and results only in a random request-scoped temporary directory, clean it on every completion path, and impose file-count, byte-size and execution-time limits. No server document archive or database is part of the product. Public routes require request validation and rate limits. Web URL rendering must block private/link-local/reserved IP destinations and re-check redirects/subresources.

The four quick tools added in the preceding feature pass (remove/reorder pages, page numbering, text watermark) and all other current quick tools remain browser-local. Advanced server-backed tools disclose before file selection or execution that the source file will be uploaded to Paperloom for processing. This replaces the former claim that every operation is local.

## External engines and boundaries

Server container tools may invoke LibreOffice, OCRmyPDF/Tesseract, Ghostscript, and Python libraries through argument-array subprocesses, with timeouts and safe temporary paths. AI operations remain disabled until their billable model integration has owner-approved spend caps and rate limits. Do not describe typed/visible signing as a certificate-based digital signature, do not claim PDF/A conformance without validation, and do not call white rectangles a redaction. Smart-redaction matches must be shown to the user before irreversible application.

## Visual direction

Maintain the existing warm-paper editorial utility style: oat/paper surfaces, ink-dark forest green controls and wordmark, restrained persimmon accents, folded-page brand mark, and responsive tool cards. Keep additions inside the existing catalog, categories, upload zone, options panel, progress states, and dialog patterns. Do not redesign the site.
