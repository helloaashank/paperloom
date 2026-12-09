import { degrees, PDFDocument } from "pdf-lib";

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

export async function compressPdf(file: File, progress: Progress): Promise<ToolResult> {
  progress("Reading your PDF on this device…");
  const source = await loadPdf(file);
  progress("Rebuilding the document without unused data…");
  const bytes = await source.save({
    useObjectStreams: true,
    addDefaultPage: false,
    updateFieldAppearances: false,
  });
  const reduction = file.size - bytes.byteLength;
  const percent = file.size ? Math.round((reduction / file.size) * 100) : 0;
  return {
    blob: pdfBlob(bytes),
    filename: `${safeStem(file.name)}-compressed.pdf`,
    message: reduction > 0
      ? `Reduced ${formatSize(file.size)} to ${formatSize(bytes.byteLength)} (${percent}% smaller).`
      : `Optimized PDF is ${formatSize(bytes.byteLength)}. This file was already compact, so its size did not decrease.`,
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
