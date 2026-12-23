import assert from "node:assert/strict";
import { after, test } from "node:test";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { createServer } from "vite";

async function readAllPageText(blob) {
  const loading = getDocument({ data: new Uint8Array(await blob.arrayBuffer()), useSystemFonts: true });
  const document = await loading.promise;
  const pages = [];
  for (let number = 1; number <= document.numPages; number += 1) {
    const page = await document.getPage(number);
    const content = await page.getTextContent();
    pages.push(content.items.map((item) => "str" in item ? item.str : "").join(" "));
  }
  await document.destroy();
  return pages;
}

const vite = await createServer({
  configFile: "vite.config.ts",
  server: { middlewareMode: true },
  appType: "custom",
});

try {
  const tools = await vite.ssrLoadModule("/src/lib/pdf-tools.ts");
  const progress = () => {};
  const source = await PDFDocument.create();
  source.addPage([100, 160]);
  source.addPage([200, 260]);
  source.addPage([300, 360]);
  const font = await source.embedFont(StandardFonts.Helvetica);
  source.getPage(0).drawText("Paperloom local text extraction test", { x: 10, y: 100, font });
  const input = new File([await source.save()], "sample.pdf", { type: "application/pdf" });

  test("removes the selected page, preserves order, and refuses an empty PDF", async () => {
    const result = await tools.removePages(input, "2", progress);
    const output = await PDFDocument.load(await result.blob.arrayBuffer());
    assert.equal(output.getPageCount(), 2);
    assert.deepEqual(output.getPages().map((page) => page.getWidth()), [100, 300]);
    await assert.rejects(() => tools.removePages(input, "all", progress), /Keep at least one page/);
  });

  test("copies pages in requested order and rejects incomplete or duplicate sequences", async () => {
    const result = await tools.reorderPages(input, "3, 1, 2", progress);
    const output = await PDFDocument.load(await result.blob.arrayBuffer());
    assert.deepEqual(output.getPages().map((page) => page.getWidth()), [300, 100, 200]);
    await assert.rejects(() => tools.reorderPages(input, "1, 2", progress), /every page.*exactly once/i);
    await assert.rejects(() => tools.reorderPages(input, "1, 1, 3", progress), /every page.*exactly once/i);
    await assert.rejects(() => tools.reorderPages(input, "1, 2, 4", progress), /outside this 3-page PDF/);
  });

  test("duplicates selected pages immediately after each original", async () => {
    const result = await tools.duplicatePages(input, "2", progress);
    const output = await PDFDocument.load(await result.blob.arrayBuffer());
    assert.deepEqual(output.getPages().map((page) => page.getWidth()), [100, 200, 200, 300]);
    await assert.rejects(() => tools.duplicatePages(input, "5", progress), /outside this 3-page PDF/);
  });

  test("edits PDF metadata locally and enforces bounded field lengths", async () => {
    const result = await tools.editPdfMetadata(input, { title: "Project file", author: "Paperloom", subject: "Test", keywords: "one, two" }, progress);
    const output = await PDFDocument.load(await result.blob.arrayBuffer());
    assert.equal(output.getTitle(), "Project file");
    assert.equal(output.getAuthor(), "Paperloom");
    assert.equal(output.getKeywords(), "one two");
    await assert.rejects(() => tools.editPdfMetadata(input, { title: "x".repeat(501) }, progress), /500 characters/);
  });

  test("adds page numbers on every page at the chosen placement", async () => {
    const result = await tools.addPageNumbers(input, "top-center", progress);
    const output = await PDFDocument.load(await result.blob.arrayBuffer());
    assert.equal(output.getPageCount(), 3);
    const text = (await readAllPageText(result.blob)).join(" ");
    assert.match(text, /1 \/ 3/);
    assert.match(text, /3 \/ 3/);
  });

  test("adds the requested watermark on every page and rejects blank text", async () => {
    const result = await tools.addTextWatermark(input, "PAPERLOOM TEST", progress);
    const output = await PDFDocument.load(await result.blob.arrayBuffer());
    assert.equal(output.getPageCount(), 3);
    const pages = await readAllPageText(result.blob);
    assert.equal(pages.length, 3);
    assert.ok(pages.every((text) => text.includes("PAPERLOOM TEST")));
    await assert.rejects(() => tools.addTextWatermark(input, "  ", progress), /Enter the text/);
  });
} finally {
  after(async () => { await vite.close(); });
}
