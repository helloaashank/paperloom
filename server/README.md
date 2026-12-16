# Paperloom document worker

`worker.py` is a one-request/one-response Python subprocess intended for a future server-side adapter. Send one JSON object on stdin:

```json
{"tool":"pdf-to-markdown","files":["/absolute/request-temp/input.pdf"],"options":{},"output_dir":"/absolute/request-temp/output"}
```

Success emits one JSON object containing `path`, `filename`, `contentType`, and `message`; form listing (`tool: "pdf-forms", options: {"action":"list"}`) emits `fields` and `message`. Errors emit `error` and exit nonzero. The caller must create isolated request temp directories, enforce authorization/rate limits, and clean up all inputs and outputs when downloads finish. Outputs created are directly inside the supplied existing output directory.

Install Python packages with `python3 -m pip install -r server/requirements.txt`. External/system requirements:

- **LibreOffice** (`libreoffice`) with headless conversion support for Office-to-PDF.
- **OCRmyPDF** (`ocrmypdf`), **Tesseract OCR**, and usually Ghostscript and language data for OCR. OCR operations can be CPU/memory intensive.
- **Ghostscript** (`gs`) for PDF/A conversion. A valid ICC profile is required; configure it as `PAPERLOOM_ICC_PROFILE` in the worker environment or supply an absolute `options.icc_profile` path. Without it conversion fails explicitly.
- **WeasyPrint** system libraries/fonts (commonly Pango, Cairo, GDK-PixBuf and fontconfig, depending on the OS image) for Web-to-PDF.
- PyMuPDF includes the rendering and core PDF manipulation used by other operations; Pillow is used for image-to-scan PDF creation.

The worker caps aggregate and individual uploads at 50 MiB, PDF processing at 500 pages, selected image sizes at 40 megapixels, and generated output files at 200 MiB. Several computational ceilings are also imposed by tool timeouts. These are baseline safeguards, not a substitute for OS/container-level CPU, memory, network-egress, filesystem quota, and process isolation controls. Web-to-PDF allows only public HTTP(S) destinations and checks each requested resource and redirect; strict outbound firewalling is still recommended to mitigate DNS rebinding and platform-specific network behavior.

PDF-to-Word/PowerPoint/Excel reconstructs editable content from page text and is inherently lossy; layout, tables, images, and formatting may not match the source. PDF-to-PowerPoint uses one slide per page with extracted text, not a pixel-perfect slide image. A typed signature is a visible text overlay only—not a cryptographic or certificate-based digital signature. Smart redaction targets obvious email, phone, and payment-card-like text patterns; review its results and use manual redaction for sensitive material. Redaction is applied through PDF redaction annotations and saved with garbage collection to remove redacted content, but always verify the resulting document before distribution.

The worker does not implement merge, reorder, remove pages, page numbers, watermarks, rotate, generic images-to-PDF, compression, or single-image PDF rendering; those remain client-side tools per the current scope.
