# Paperloom product requirements

Paperloom is a calm, privacy-conscious PDF toolkit. Preserve its warm-paper, forest-green and persimmon visual identity. Keep current quick tools browser-local when feasible. For advanced tools that need a server, disclose clearly before upload which operation will send a file to Paperloom for processing; process transiently and delete working copies when the request ends.

## Current tools

The catalog already has merge, split/extract, rotate, images-to-PDF, PDF-to-images, compress, remove pages, reorder pages, add page numbers, and add text watermark. Current local flows validate inputs, report progress/errors accessibly, and produce downloadable outputs. Compression rasterizes content and must warn that selectable text, links and form fields are removed.

## Expanded catalog

Use [ILOVEPDF-COVERAGE.md](ILOVEPDF-COVERAGE.md) as the authoritative catalog-to-Paperloom crosswalk. It captures all PDF tools in iLovePDF's official online plan grid as checked on 16 December 2026, current Paperloom matches, planned equivalents, fidelity notes, and gating constraints. Implement the additional local/server operations where they can be delivered credibly, without representing a wrapper or approximation as full fidelity.

For server processing: enforce upload/processing limits; use request-scoped temporary directories; avoid durable document storage; clean temporary input and output files on success and failure; validate all tool options; guard Web-to-PDF against SSRF/private-network fetches; and keep public API access rate-limited. Clearly disclose server upload for server-backed tools.

For sensitive/accuracy-critical functions: remove redacted content rather than merely covering it; require user preview/approval for smart redaction; distinguish visible signatures from certificate-based digital signatures; require an existing password to unlock files; and state output-fidelity/conformance limits for PDF/A, repair, Office conversion, and reconstructed output.

AI summarization and translation are gated until the owner has approved the hosted model integration, usage cap and spend controls. Do not expose an unauthenticated unlimited endpoint that can spend the owner's AI balance.

## Interaction and accessibility

Keep the searchable, category-filtered catalog and existing dialogs as the primary interaction pattern. Reuse established Paperloom cards, icons, color palette, typography, and modal interactions. Keep responsive layouts, keyboard/focus access, labeled options, clear progress/success/error messages, and privacy notices tied to the actual processing location.
