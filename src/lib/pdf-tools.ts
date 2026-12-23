import { degrees, PDFDocument, rgb, StandardFonts } from "pdf-lib";

export type Progress = (message: string) => void;

export interface ToolResult {
  blob: Blob;
  filename: string;
  message: string;
}

function safeStem(filename: string): string {
  return filename.replace(/\.[^.]+$/, "").replace(/[^a-z0-9-_]+/gi, "-").replace(/^-+|-+$/g, "") || "paperloom";
}

function pdfBlob(bytes: Uint8Array): Blob {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy.buffer], { type: "application/pdf" });
}

function parsePageSelection(value: string, pageCount: number): number[] {
  const trimmed = value.trim();
  if (!trimmed || trimmed.toLowerCase() === "all") {
    return Array.from({ length: pageCount }, (_, index) => index);
  }

  const pages = new Set<number>();
  for (const part of trimmed.split(/[\s,]+/).filter(Boolean)) {
    const match = /^(\d+)(?:-(\d+))?$/.exec(part);
    if (!match) throw new Error(`“${part}” is not a page or range. Try 1-3, 5.`);
    const first = Number(match[1]);
    const last = Number(match[2] ?? match[1]);
    if (first < 1 || last < first || last > pageCount) {
      throw new Error(`Page range “${part}” is outside this ${pageCount}-page PDF.`);
    }
    for (let page = first; page <= last; page += 1) pages.add(page - 1);
  }
  if (pages.size === 0) throw new Error("Choose at least one page.");
  return [...pages].sort((a, b) => a - b);
}

async function loadPdf(file: File): Promise<PDFDocument> {
  try {
    return await PDFDocument.load(await file.arrayBuffer());
  } catch {
    throw new Error("This file could not be opened as a PDF. Check that it is a valid, unlocked PDF and try again.");
  }
}

export async function mergePdfs(files: File[], progress: Progress): Promise<ToolResult> {
  if (files.length < 2) throw new Error("Choose at least two PDF files to merge.");
  const merged = await PDFDocument.create();
  for (let index = 0; index < files.length; index += 1) {
    progress(`Reading ${files[index].name} (${index + 1} of ${files.length})…`);
    const source = await loadPdf(files[index]);
    const pages = await merged.copyPages(source, source.getPageIndices());
    pages.forEach((page) => merged.addPage(page));
  }
  progress("Preparing your combined PDF…");
  return {
    blob: pdfBlob(await merged.save()),
    filename: "paperloom-merged.pdf",
    message: `Combined ${files.length} PDFs into one file.`,
  };
}

export async function extractPages(
  file: File,
  selection: string,
  splitEachPage: boolean,
  progress: Progress,
): Promise<ToolResult> {
  const source = await loadPdf(file);
  const selected = parsePageSelection(selection, source.getPageCount());
  const stem = safeStem(file.name);

  if (splitEachPage) {
    const { default: JSZip } = await import("jszip");
    const zip = new JSZip();
    for (let index = 0; index < selected.length; index += 1) {
      const pageIndex = selected[index];
      progress(`Separating page ${pageIndex + 1} (${index + 1} of ${selected.length})…`);
      const single = await PDFDocument.create();
      const [page] = await single.copyPages(source, [pageIndex]);
      single.addPage(page);
      zip.file(`${stem}-page-${pageIndex + 1}.pdf`, await single.save());
    }
    progress("Packing the page files…");
    return {
      blob: await zip.generateAsync({ type: "blob", compression: "DEFLATE" }),
      filename: `${stem}-pages.zip`,
      message: `Created ${selected.length} individual page PDFs in a ZIP file.`,
    };
  }

  const extracted = await PDFDocument.create();
  const pages = await extracted.copyPages(source, selected);
  pages.forEach((page) => extracted.addPage(page));
  return {
    blob: pdfBlob(await extracted.save()),
    filename: `${stem}-selected-pages.pdf`,
    message: `Extracted ${selected.length} ${selected.length === 1 ? "page" : "pages"}.`,
  };
}

export async function removePages(file: File, selection: string, progress: Progress): Promise<ToolResult> {
  const pdf = await loadPdf(file);
  const selected = parsePageSelection(selection, pdf.getPageCount());
  if (selected.length === pdf.getPageCount()) throw new Error("Keep at least one page in the PDF.");
  for (let index = selected.length - 1; index >= 0; index -= 1) {
    progress(`Removing page ${selected[index] + 1} (${selected.length - index} of ${selected.length})…`);
    pdf.removePage(selected[index]);
  }
  return {
    blob: pdfBlob(await pdf.save()),
    filename: `${safeStem(file.name)}-pages-removed.pdf`,
    message: `Removed ${selected.length} ${selected.length === 1 ? "page" : "pages"}.`,
  };
}

function parsePageOrder(value: string, pageCount: number): number[] {
  const parts = value.trim().split(/[\s,]+/).filter(Boolean);
  if (!parts.length) throw new Error("Enter the page order, for example 3, 1, 2.");
  const order: number[] = [];
  for (const part of parts) {
    const match = /^(\d+)(?:-(\d+))?$/.exec(part);
    if (!match) throw new Error(`“${part}” is not a page or range. Use a sequence like 3, 1, 2.`);
    const first = Number(match[1]);
    const last = Number(match[2] ?? match[1]);
    if (first < 1 || last < first || last > pageCount) {
      throw new Error(`Page “${part}” is outside this ${pageCount}-page PDF.`);
    }
    for (let page = first; page <= last; page += 1) order.push(page - 1);
  }
  if (order.length !== pageCount || new Set(order).size !== pageCount) {
    throw new Error(`Enter every page from 1 to ${pageCount} exactly once.`);
  }
  return order;
}

export async function reorderPages(file: File, orderText: string, progress: Progress): Promise<ToolResult> {
  const source = await loadPdf(file);
  const order = parsePageOrder(orderText, source.getPageCount());
  const output = await PDFDocument.create();
  const pages = await output.copyPages(source, order);
  pages.forEach((page, index) => {
    progress(`Placing page ${order[index] + 1} in position ${index + 1} of ${order.length}…`);
    output.addPage(page);
  });
  return {
    blob: pdfBlob(await output.save()),
    filename: `${safeStem(file.name)}-reordered.pdf`,
    message: `Reordered all ${order.length} pages.`,
  };
}

export async function duplicatePages(file: File, selection: string, progress: Progress): Promise<ToolResult> {
  const source = await loadPdf(file);
  const selected = new Set(parsePageSelection(selection, source.getPageCount()));
  const output = await PDFDocument.create();
  for (const index of source.getPageIndices()) {
    progress(`Copying page ${index + 1} of ${source.getPageCount()}…`);
    const [original] = await output.copyPages(source, [index]);
    output.addPage(original);
    if (selected.has(index)) {
      const [copy] = await output.copyPages(source, [index]);
      output.addPage(copy);
    }
  }
  return { blob: pdfBlob(await output.save()), filename: `${safeStem(file.name)}-pages-duplicated.pdf`, message: `Duplicated ${selected.size} ${selected.size === 1 ? "page" : "pages"}.` };
}

export async function editPdfMetadata(file: File, metadata: { title?: string; author?: string; subject?: string; keywords?: string }, progress: Progress): Promise<ToolResult> {
  const pdf = await loadPdf(file);
  const fields = [metadata.title, metadata.author, metadata.subject, metadata.keywords];
  if (fields.some((value) => (value ?? "").length > 500)) throw new Error("Keep each metadata field to 500 characters or fewer.");
  progress("Updating document information…");
  pdf.setTitle((metadata.title ?? "").trim());
  pdf.setAuthor((metadata.author ?? "").trim());
  pdf.setSubject((metadata.subject ?? "").trim());
  pdf.setKeywords((metadata.keywords ?? "").split(",").map((word) => word.trim()).filter(Boolean));
  return { blob: pdfBlob(await pdf.save()), filename: `${safeStem(file.name)}-metadata.pdf`, message: "Updated PDF title, author, subject and keywords." };
}

export async function extractPdfText(file: File, progress: Progress): Promise<ToolResult> {
  const [{ getDocument, GlobalWorkerOptions }, worker] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  GlobalWorkerOptions.workerSrc = worker.default;
  const pdf = await getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages: string[] = [];
  try {
    for (let number = 1; number <= pdf.numPages; number += 1) {
      progress(`Extracting text from page ${number} of ${pdf.numPages}…`);
      const page = await pdf.getPage(number);
      const content = await page.getTextContent();
      pages.push(`--- Page ${number} ---\n${content.items.map((item) => "str" in item ? item.str : "").join(" ").trim()}`);
      page.cleanup();
    }
  } finally {
    await pdf.destroy();
  }
  return { blob: new Blob([pages.join("\n\n")], { type: "text/plain;charset=utf-8" }), filename: `${safeStem(file.name)}.txt`, message: `Extracted text from ${pages.length} pages. Scanned pages without a text layer may be blank.` };
}

export type PageNumberPosition = "bottom-center" | "bottom-right" | "top-center";

export async function addPageNumbers(
  file: File,
  position: PageNumberPosition,
  progress: Progress,
): Promise<ToolResult> {
  const pdf = await loadPdf(file);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const pages = pdf.getPages();
  pages.forEach((page, index) => {
    progress(`Numbering page ${index + 1} of ${pages.length}…`);
    const label = `${index + 1} / ${pages.length}`;
    const size = 10;
    const textWidth = font.widthOfTextAtSize(label, size);
    const { width, height } = page.getSize();
    const x = position === "bottom-right" ? width - textWidth - 28 : (width - textWidth) / 2;
    const y = position === "top-center" ? height - 28 : 18;
    page.drawText(label, { x: Math.max(18, x), y, size, font, color: rgb(0.30, 0.34, 0.30) });
  });
  return {
    blob: pdfBlob(await pdf.save()),
    filename: `${safeStem(file.name)}-numbered.pdf`,
    message: `Added page numbers to ${pages.length} ${pages.length === 1 ? "page" : "pages"}.`,
  };
}

export async function addTextWatermark(file: File, text: string, progress: Progress): Promise<ToolResult> {
  const watermark = text.trim();
  if (!watermark) throw new Error("Enter the text to use as a watermark.");
  if (watermark.length > 80) throw new Error("Keep watermark text to 80 characters or fewer.");
  const pdf = await loadPdf(file);
  const font = await pdf.embedFont(StandardFonts.HelveticaBold);
  const pages = pdf.getPages();
  pages.forEach((page, index) => {
    progress(`Watermarking page ${index + 1} of ${pages.length}…`);
    const { width, height } = page.getSize();
    const size = Math.min(46, (width * 0.78) / Math.max(1, font.widthOfTextAtSize(watermark, 1)));
    const textWidth = font.widthOfTextAtSize(watermark, size);
    page.drawText(watermark, {
      x: Math.max(18, (width - textWidth) / 2),
      y: height * 0.52,
      size,
      font,
      rotate: degrees(-35),
      opacity: 0.24,
      color: rgb(0.24, 0.34, 0.28),
    });
  });
  return {
    blob: pdfBlob(await pdf.save()),
    filename: `${safeStem(file.name)}-watermarked.pdf`,
    message: `Added “${watermark}” to ${pages.length} ${pages.length === 1 ? "page" : "pages"}.`,
  };
}

export async function rotatePdf(
  file: File,
  selection: string,
  angle: number,
  progress: Progress,
): Promise<ToolResult> {
  const pdf = await loadPdf(file);
  const selected = parsePageSelection(selection, pdf.getPageCount());
  selected.forEach((index, position) => {
    progress(`Rotating page ${index + 1} (${position + 1} of ${selected.length})…`);
    const page = pdf.getPage(index);
    page.setRotation(degrees((page.getRotation().angle + angle) % 360));
  });
  return {
    blob: pdfBlob(await pdf.save()),
    filename: `${safeStem(file.name)}-rotated.pdf`,
    message: `Rotated ${selected.length} ${selected.length === 1 ? "page" : "pages"} by ${angle}°.`,
  };
}

export type CompressionPreset = "smaller" | "balanced" | "sharper";

const compressionSettings: Record<CompressionPreset, { dpi: number; jpegQuality: number }> = {
  smaller: { dpi: 110, jpegQuality: 0.58 },
  balanced: { dpi: 144, jpegQuality: 0.72 },
  sharper: { dpi: 180, jpegQuality: 0.84 },
};

function canvasJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Your browser could not encode this page as JPEG."));
    }, "image/jpeg", quality);
  });
}

export async function compressPdf(
  file: File,
  progress: Progress,
  preset: CompressionPreset = "balanced",
): Promise<ToolResult> {
  const [{ getDocument, GlobalWorkerOptions }, worker] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  GlobalWorkerOptions.workerSrc = worker.default;
  progress("Opening your PDF on this device…");
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const source = await task.promise;
  const output = await PDFDocument.create();
  const settings = compressionSettings[preset];
  try {
    for (let number = 1; number <= source.numPages; number += 1) {
      progress(`Downsampling page ${number} of ${source.numPages}…`);
      const page = await source.getPage(number);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(settings.dpi / 72, 2400 / Math.max(base.width, base.height));
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.ceil(viewport.width));
      canvas.height = Math.max(1, Math.ceil(viewport.height));
      const context = canvas.getContext("2d", { alpha: false });
      if (!context) throw new Error("Your browser could not prepare a page image.");
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: context, viewport }).promise;
      const jpeg = new Uint8Array(await (await canvasJpeg(canvas, settings.jpegQuality)).arrayBuffer());
      const image = await output.embedJpg(jpeg);
      const outputPage = output.addPage([base.width, base.height]);
      outputPage.drawImage(image, { x: 0, y: 0, width: base.width, height: base.height });
      canvas.width = 0;
      canvas.height = 0;
      page.cleanup();
    }
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Your browser")) throw error;
    throw new Error("This PDF could not be rendered for compression. Try another unlocked PDF.");
  } finally {
    await source.destroy();
  }

  progress("Saving the compressed PDF…");
  const bytes = await output.save({ useObjectStreams: true });
  const reducedBytes = Math.max(0, file.size - bytes.byteLength);
  const reducedPercent = file.size ? Math.floor((reducedBytes / file.size) * 100) : 0;
  const blob = reducedBytes > 0 ? pdfBlob(bytes) : new Blob([file], { type: "application/pdf" });
  return {
    blob,
    filename: `${safeStem(file.name)}-compressed.pdf`,
    message: reducedBytes > 0
      ? `Reduced ${formatSize(file.size)} to ${formatSize(blob.size)} (${reducedPercent}% smaller). Pages are now images; text is no longer selectable.`
      : `This file is already smaller than the recompressed copy. Downloading the original unchanged (${formatSize(file.size)}).`,
  };
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function canvasPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Your browser could not prepare this image."));
    }, "image/png");
  });
}

export async function imagesToPdf(files: File[], progress: Progress): Promise<ToolResult> {
  if (files.length === 0) throw new Error("Choose at least one image.");
  const pdf = await PDFDocument.create();
  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const margin = 28;

  for (let index = 0; index < files.length; index += 1) {
    const file = files[index];
    progress(`Preparing ${file.name} (${index + 1} of ${files.length})…`);
    let bitmap: ImageBitmap | undefined;
    try {
      bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Your browser could not open an image canvas.");
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0);
      const pngBytes = new Uint8Array(await (await canvasPng(canvas)).arrayBuffer());
      const image = await pdf.embedPng(pngBytes);
      const scale = Math.min((pageWidth - margin * 2) / image.width, (pageHeight - margin * 2) / image.height, 1);
      const width = image.width * scale;
      const height = image.height * scale;
      const page = pdf.addPage([pageWidth, pageHeight]);
      page.drawImage(image, {
        x: (pageWidth - width) / 2,
        y: (pageHeight - height) / 2,
        width,
        height,
      });
      canvas.width = 0;
      canvas.height = 0;
    } catch (error) {
      if (error instanceof Error && error.message.startsWith("Your browser")) throw error;
      throw new Error(`Could not read “${file.name}”. Try a PNG, JPG or WebP image.`);
    } finally {
      bitmap?.close();
    }
  }

  return {
    blob: pdfBlob(await pdf.save()),
    filename: "paperloom-images.pdf",
    message: `Placed ${files.length} ${files.length === 1 ? "image" : "images"} into a PDF.`,
  };
}

export async function pdfToImages(file: File, progress: Progress): Promise<ToolResult> {
  const [{ getDocument, GlobalWorkerOptions }, worker] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  const { default: JSZip } = await import("jszip");
  GlobalWorkerOptions.workerSrc = worker.default;
  const pdf = await getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const zip = new JSZip();
  try {
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      progress(`Rendering page ${pageNumber} of ${pdf.numPages}…`);
      const page = await pdf.getPage(pageNumber);
      const initial = page.getViewport({ scale: 1 });
      const scale = Math.min(1.8, 2400 / Math.max(initial.width, initial.height));
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext("2d", { alpha: false });
      if (!context) throw new Error("Your browser could not open an image canvas.");
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: context, viewport }).promise;
      zip.file(`${safeStem(file.name)}-page-${String(pageNumber).padStart(3, "0")}.png`, await canvasPng(canvas));
      canvas.width = 0;
      canvas.height = 0;
      page.cleanup();
    }
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Your browser")) throw error;
    throw new Error("This PDF could not be rendered. Try a different or unlocked PDF.");
  } finally {
    await pdf.destroy();
  }

  progress("Packing the page images…");
  return {
    blob: await zip.generateAsync({ type: "blob", compression: "DEFLATE" }),
    filename: `${safeStem(file.name)}-images.zip`,
    message: `Exported ${pdf.numPages} pages as PNG images in a ZIP file.`,
  };
}
