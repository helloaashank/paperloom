# Paperloom

A privacy-conscious PDF utility hub. Many quick tools run in the browser; selected advanced tools upload files for temporary server processing, with the upload notice shown before processing.

## Run locally

```sh
pnpm install
pnpm dev
```

Create a production bundle with `pnpm build`.

The production build prerenders dedicated pages for ready tools and writes `sitemap.xml` and `robots.txt` using the configured public origin. The origin defaults to `https://paperloom-eta.vercel.app`; override it with `PAPERLOOM_PUBLIC_ORIGIN` if the canonical production domain changes.

After the production deployment is live, submit its indexable routes to IndexNow with `pnpm indexnow:submit`. The command uses `public/manus-routes.json` and the verification file at `/indexnow-key.txt`; run it only after both the pages and key file are reachable at the production domain. Coming-soon tools are excluded from the indexable route manifest.

## Available tools

- **Merge PDFs:** combine multiple files and change their order before downloading.
- **Split & extract:** select page numbers or ranges, save one extracted PDF, or save individual page PDFs in a ZIP.
- **Rotate pages:** rotate the whole document or selected pages by 90°, 180° or 270°.
- **Images to PDF:** place PNG, JPG and WebP images into a PDF.
- **PDF to images:** render pages as PNG files in a ZIP.
- **Compress PDF:** render pages locally, downsample them, and recompress as JPEG using smaller (110 DPI), balanced (144 DPI), or sharper (180 DPI) settings. Output pages are images, so selectable text, links, and form fields are removed. If the recompressed result is larger, the original file is returned unchanged.

Browser PDF libraries are loaded only after a processing action is requested. No account is required. Some advanced tools use the Paperloom processing API and disclose that file upload before the user continues.
