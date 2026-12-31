# Paperloom — ToDo

## Applied design direction

Paperloom uses a warm-paper editorial utility style: an ink-dark forest green wordmark and controls, a soft oat background, and a restrained persimmon accent. The homepage pairs a confident, left-aligned introduction with an original paper-stack illustration, then presents the tool library in clear responsive cards and opens file workflows in practical panels. A folded-page mark and fine paper-like rules give it a distinct identity. Copy is calm, direct and privacy-conscious; all processing stays in the browser.

## Outcomes

- [x] **Responsive homepage and brand** — Provide a responsive Paperloom homepage with original branding, navigation, a concise product introduction, and privacy messaging.
- [x] **PDF tool catalog** — Provide a searchable, category-filtered catalog of PDF tools with clear descriptions and availability states.
- [x] **Merge PDFs** — Merge multiple PDF files locally, let users arrange their order, and download the result.
- [x] **Split and extract pages** — Split a PDF or extract selected pages/page ranges locally, then download the output.
- [x] **Rotate pages** — Rotate a PDF or selected pages locally and download the result.
- [x] **Image/PDF conversion** — Convert images to PDF and export PDF pages as images, with local file selection and downloadable results.
- [x] **PDF compression** — Process a selected PDF locally by rendering, downsampling, and JPEG-recompressing every page. Offer smaller (110 DPI), balanced (144 DPI), and sharper (180 DPI) presets, report the actual size change, and disclose that output pages are images without selectable text, links, or form fields.
- [x] **Accessible file-processing flows** — Provide accessible file-selection and processing flows with validation, progress, empty, and error states.
- [x] **Astryx-inspired interaction polish** — Keep Paperloom's existing visual identity and layout. Apply selective improvements to interaction smoothness, responsive controls, professional button states and useful action icons without transforming the UI into a different look.
- [x] **Remove PDF pages** — Select one or more 1-based page numbers/ranges, remove them locally, prevent an empty output PDF, and download the remaining pages.
- [x] **Reorder PDF pages** — Enter the complete page order using a comma-separated 1-based sequence; reject missing or duplicate page numbers; reorder locally and download the result.
- [x] **Add page numbers** — Apply sequential page numbers with the total page count to every page locally, allow a simple position choice, and download the result.
- [x] **Add a text watermark** — Apply user-entered text as a subtle diagonal watermark on every page locally and download the result.
- [ ] **iLovePDF catalog parity** — Work from [ILOVEPDF-COVERAGE.md](ILOVEPDF-COVERAGE.md), which maps every tool in the official online catalog to Paperloom status and implementation notes.
- [ ] **Server-backed PDF operations** — Add a hybrid API for the catalog tools that require Office/OCR/recovery engines; preserve local handling for quick existing tools and disclose server uploads before submission. (API and container runtime exist; verify the deployed worker with `pnpm check:live:deep`.)
- [ ] **Temporary document handling** — Enforce upload, request-duration and batch limits; keep files in request-scoped temporary storage only; remove them on all success and failure paths.
- [ ] **Accuracy and privacy safeguards** — Implement actual content redaction with preview/approval, password-aware unlock, explicit signature/PDF-A claims, and SSRF-safe Web-to-PDF URL fetching. (Worker preview mode for smart redaction exists; UI approval flow and PDF/A validation are still open.)
- [ ] **AI tools, gated** — Add AI summarization and translation only after approving model usage, spend caps and public endpoint rate limits.
