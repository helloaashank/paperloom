# Paperloom

A privacy-first PDF utility hub. PDF work happens in the browser; document bytes are not sent to a Paperloom server.

## Run locally

```sh
pnpm install
pnpm dev
```

Create a production bundle with `pnpm build`.

## Available tools

- **Merge PDFs:** combine multiple files and change their order before downloading.
- **Split & extract:** select page numbers or ranges, save one extracted PDF, or save individual page PDFs in a ZIP.
- **Rotate pages:** rotate the whole document or selected pages by 90°, 180° or 270°.
- **Images to PDF:** place PNG, JPG and WebP images into a PDF.
- **PDF to images:** render pages as PNG files in a ZIP.
- **Compress PDF:** rebuild a PDF locally with object streams, remove unused document data, and download an optimized copy with a size comparison. Results depend on the source PDF; already-compact files may not shrink.

PDF libraries are loaded only after a processing action is requested. No account, backend, or file-upload endpoint is used.
