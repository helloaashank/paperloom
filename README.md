# Paperloom

A privacy-conscious PDF utility hub. Many quick tools run in the browser; selected advanced tools upload files for temporary server processing, with the upload notice shown before processing.

## Run locally

```sh
pnpm install
pnpm dev
```

Create a production bundle with `pnpm build`.

The production build prerenders dedicated pages for ready tools, adds FAQ content and structured data, and writes `sitemap.xml` and `robots.txt` using the configured public origin. The origin defaults to `https://lovemypdf.vercel.app`; override it with `PAPERLOOM_PUBLIC_ORIGIN` only if the canonical production domain changes. Rebuild and redeploy after a change, because the origin is written into every page, the sitemap, and `robots.txt`.

## Tests and checks

```sh
pnpm typecheck
pnpm test
pnpm build
pnpm check:live        # checks the deployed site
pnpm check:live:deep   # also checks the Python worker on the deployed API
```

`pnpm test` runs the browser-tool tests, the API validation tests, and the shared rate-limit store tests. GitHub Actions runs typecheck, tests, and build on every push and pull request (`.github/workflows/ci.yml`).

## Available tools

- **Merge PDFs:** combine multiple files and change their order before downloading.
- **Split & extract:** select page numbers or ranges, save one extracted PDF, or save individual page PDFs in a ZIP.
- **Rotate pages:** rotate the whole document or selected pages by 90°, 180° or 270°.
- **Images to PDF:** place PNG, JPG and WebP images into a PDF.
- **PDF to images:** render pages as PNG files in a ZIP.
- **Compress PDF:** render pages locally, downsample them, and recompress as JPEG using smaller (110 DPI), balanced (144 DPI), or sharper (180 DPI) settings. Output pages are images, so selectable text, links, and form fields are removed. If the recompressed result is larger, the original file is returned unchanged.
- **Page tools:** remove, reorder, duplicate, number, watermark, extract text, and edit metadata, all in the browser.
- **Server-backed tools:** Office conversion, OCR, PDF to Office, repair, unlock/protect, redact, compare, forms, crop, Web to PDF, and others. These upload the file to the Paperloom API and disclose the upload before processing.

Browser PDF libraries are loaded only after a processing action is requested. No account is required.

## Server-backed tools and deployment

The Node API in `server/` starts `server/worker.py` as a subprocess for each request. The worker needs Python packages from `server/requirements.txt` plus LibreOffice, OCRmyPDF, Tesseract, Ghostscript, and the WeasyPrint libraries. **Vercel's Node runtime does not include these programs.** When they are missing, the tools fail and `/api/health?deep=1` reports which pieces are missing.

For that reason, `vercel.json` runs the `server` service as a **container** built from the root `Dockerfile`. That image installs all required programs and starts `node server/index.mjs` on the port Vercel provides. The `app` service serves the frontend, and `/api/*` is routed to the container. Locally, `vercel dev` builds the same container when Docker is available. The Dockerfile also includes a health check that calls `/api/health`, and you can deploy it on any other container host that listens on `PORT`.

### Processing jobs

Long server tasks can use jobs instead of a single long request:

- `POST /api/jobs` — same form fields as `POST /api/process` (`tool`, `files`, `options`). Returns `202` with `id`, `statusUrl`, and `resultUrl`.
- `GET /api/jobs/:id` — returns `queued`, `running`, `done`, or `error`, plus `message`, `fields`/`matches`, or result details.
- `GET /api/jobs/:id/result` — downloads the finished file.
- `DELETE /api/jobs/:id` — removes the job and its temporary files.

Jobs run in server memory with a concurrency cap and a 10-minute time-to-live after completion. Working files stay in the job's request-scoped temporary directory and are removed on completion, error, expiry, or delete. The web app submits server tools through the jobs API and polls for the result. Because jobs live in memory, run the API as one long-lived container process, not across many separate serverless instances.

### Health checks

- `GET /api/health` — cheap check for uptime monitors and the platform health check. It is not rate limited.
- `GET /api/health?deep=1` — starts `worker.py --check` and reports the Python version, available programs (`libreoffice`, `ocrmypdf`, `tesseract`, `gs`, `qpdf`), Python modules, and ICC profile presence. Returns `503` when PyMuPDF is unavailable.

### Environment variables

| Name | Purpose |
| --- | --- |
| `PAPERLOOM_PUBLIC_ORIGIN` | Canonical HTTPS origin used in the build. Defaults to `https://lovemypdf.vercel.app`. |
| `PAPERLOOM_PYTHON` | Python executable for the worker. Defaults to `python3`; the Docker image sets it to the virtual environment. |
| `PAPERLOOM_ICC_PROFILE` | ICC profile path for PDF/A conversion. The Docker image sets a bundled profile. |
| `PAPERLOOM_MAX_JOBS` | Number of jobs that may run at the same time. Default `2`. |
| `PAPERLOOM_JOB_TTL_MS` | Time a finished job is kept before cleanup. Default 10 minutes. |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Optional shared rate-limit store using a Redis REST endpoint (also `PAPERLOOM_RATE_LIMIT_URL` / `PAPERLOOM_RATE_LIMIT_TOKEN`). When absent, limits are kept in memory per server instance. |
| `PAPERLOOM_ERROR_WEBHOOK_URL` | Optional webhook that receives a JSON message for each server-side failure. Logs always go to standard error as JSON with a request ID. |

API errors are logged as one JSON object per line with a request ID, tool name, status, and message. Server failures (worker errors and unexpected errors) are also sent to the webhook when it is set. Validation errors are not sent to the webhook.

## Search listing

1. Deploy a build with the correct `PAPERLOOM_PUBLIC_ORIGIN` so the sitemap, `robots.txt`, canonical links, and structured data all use `https://lovemypdf.vercel.app`.
2. In Google Search Console, confirm ownership. Open **Sitemaps** and submit `sitemap.xml`. Use **URL Inspection** to request indexing for the home page and the most important tool pages.
3. After the deployment is live, submit pages to IndexNow with `pnpm indexnow:submit`.
4. Run `pnpm check:live` to confirm the verification file, sitemap, `robots.txt`, canonical links, structured data, and API health. Run `pnpm check:live:deep` after the worker is deployed.

Keep `public/google42e405840dececb5.html` in the repository so the ownership file stays live. Coming-soon tools use `noindex` and are left out of the sitemap and IndexNow manifest.

`pnpm check:live` also runs hourly in GitHub Actions (`.github/workflows/live-check.yml`) as an uptime and content check for the live site.
