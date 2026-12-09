import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, DragEvent } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Check,
  CheckCircle2,
  FileImage,
  FileText,
  Files,
  Image,
  LockKeyhole,
  Menu,
  Minimize2,
  RotateCw,
  Search,
  ShieldCheck,
  Scissors,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import type { CompressionPreset, ToolResult } from "./lib/pdf-tools";

type ToolId = "merge" | "split" | "rotate" | "images-to-pdf" | "pdf-to-images" | "compress";
type Category = "All tools" | "Organize" | "Convert" | "Coming soon";

interface Tool {
  id: ToolId;
  name: string;
  description: string;
  category: Exclude<Category, "All tools">;
  status: "Ready" | "Coming soon";
  icon: typeof Files;
  iconTone: string;
}

const tools: Tool[] = [
  { id: "merge", name: "Merge PDF", description: "Bring several files together, in the order you choose.", category: "Organize", status: "Ready", icon: Files, iconTone: "sage" },
  { id: "split", name: "Split & extract", description: "Keep the pages you need or split a PDF into single pages.", category: "Organize", status: "Ready", icon: Scissors, iconTone: "peach" },
  { id: "rotate", name: "Rotate pages", description: "Turn a page or an entire document the right way around.", category: "Organize", status: "Ready", icon: RotateCw, iconTone: "blue" },
  { id: "images-to-pdf", name: "Images to PDF", description: "Gather your JPGs, PNGs and WebP images into one PDF.", category: "Convert", status: "Ready", icon: Image, iconTone: "yellow" },
  { id: "pdf-to-images", name: "PDF to images", description: "Save every page as a crisp PNG, neatly packed in a ZIP.", category: "Convert", status: "Ready", icon: FileImage, iconTone: "lavender" },
  { id: "compress", name: "Compress PDF", description: "Downsample and recompress pages to shrink image-heavy PDFs.", category: "Organize", status: "Ready", icon: Minimize2, iconTone: "rose" },
];

const categories: Category[] = ["All tools", "Organize", "Convert", "Coming soon"];

const toolTitles: Record<ToolId, string> = {
  merge: "Merge PDFs",
  split: "Split or extract pages",
  rotate: "Rotate PDF pages",
  "images-to-pdf": "Images to PDF",
  "pdf-to-images": "PDF to images",
  compress: "Compress PDF",
};

function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 44 44" role="img" aria-label="Paperloom mark">
      <rect width="44" height="44" rx="14" fill="currentColor" />
      <path d="M13 8h13l8 8v19a2 2 0 0 1-2 2H13a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2Z" fill="#f6f4ec" />
      <path d="M26 8v8h8" fill="#e5a176" />
      <path d="M17 23h12M17 28h12M17 33h7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function App() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Category>("All tools");
  const [activeTool, setActiveTool] = useState<ToolId | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const toolOpenerRef = useRef<HTMLElement | null>(null);
  const filteredTools = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return tools.filter((tool) => {
      const categoryMatch = category === "All tools" || tool.category === category;
      const queryMatch = !normalized || `${tool.name} ${tool.description} ${tool.category}`.toLowerCase().includes(normalized);
      return categoryMatch && queryMatch;
    });
  }, [category, query]);

  return (
    <div className="app-shell">
      <header className="site-header">
        <a className="brand" href="#top" aria-label="Paperloom home">
          <BrandMark />
          <span>paperloom<span className="brand-period">.</span></span>
        </a>
        <button className="mobile-menu-toggle" type="button" aria-label={mobileMenuOpen ? "Close menu" : "Open menu"} aria-expanded={mobileMenuOpen} onClick={() => setMobileMenuOpen((open) => !open)}>
          {mobileMenuOpen ? <X size={21} /> : <Menu size={21} />}
        </button>
        <nav className={mobileMenuOpen ? "main-nav is-open" : "main-nav"} aria-label="Main navigation">
          <a href="#tools" onClick={() => setMobileMenuOpen(false)}>The tools</a>
          <a href="#privacy" onClick={() => setMobileMenuOpen(false)}>Your privacy</a>
          <a className="nav-action" href="#tools" onClick={() => setMobileMenuOpen(false)}>Find your tool <ArrowUpRight size={16} /></a>
        </nav>
      </header>

      <main id="top">
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <p className="eyebrow"><span className="eyebrow-dot" /> PDF TOOLS, THOUGHTFULLY MADE</p>
            <h1 id="hero-title">A little less<br /><em>paperwork.</em></h1>
            <p className="hero-description">Tidy up PDFs, turn them around, and get on with your day. The useful tools, without the fuss.</p>
            <div className="hero-actions">
              <button className="button button-primary" type="button" onClick={(event) => { toolOpenerRef.current = event.currentTarget; setActiveTool("merge"); }}>Merge a few files <ArrowUpRight size={17} /></button>
              <a className="text-link" href="#tools">Browse all tools <ArrowDown size={15} /></a>
            </div>
            <div className="hero-assurance"><ShieldCheck size={17} /><span>Private by default. Your files stay on this device.</span></div>
          </div>
          <div className="hero-visual" aria-hidden="true">
            <div className="visual-ring ring-one" />
            <div className="visual-ring ring-two" />
            <div className="paper paper-back"><span className="paper-line line-long" /><span className="paper-line" /><span className="paper-line line-short" /></div>
            <div className="paper paper-front">
              <div className="paper-fold" />
              <span className="mini-label">READY TO TIDY</span>
              <div className="paper-file-icon"><FileText size={25} /></div>
              <strong>the good stuff.pdf</strong>
              <span className="paper-size">12 pages <span>·</span> 2.4 MB</span>
              <div className="paper-progress"><span /></div>
              <div className="paper-finish"><Check size={13} /> Pages in order</div>
            </div>
            <div className="visual-note note-left"><LockKeyhole size={15} /><span>Files stay with you</span></div>
            <div className="visual-note note-right"><Sparkles size={14} /><span>Neat in a moment</span></div>
            <span className="visual-caption">A calmer way to work with PDFs</span>
          </div>
          <span className="hero-index">01 <span /> A BETTER KIND OF PDF TOOLKIT</span>
        </section>

        <section className="tool-section" id="tools" aria-labelledby="tools-title">
          <div className="section-heading">
            <div>
              <p className="eyebrow">THE TOOL SHELF</p>
              <h2 id="tools-title">What are we sorting out?</h2>
              <p className="section-intro">A focused collection for the little PDF jobs that add up.</p>
            </div>
            <div className="tool-count"><span>{tools.filter((tool) => tool.status === "Ready").length}</span> tools ready to use</div>
          </div>

          <div className="tool-controls">
            <div className="category-tabs" role="group" aria-label="Filter tools by category">
              {categories.map((item) => (
                <button key={item} type="button" className={category === item ? "category-tab active" : "category-tab"} aria-pressed={category === item} onClick={() => setCategory(item)}>{item}</button>
              ))}
            </div>
            <label className="search-box">
              <Search size={17} aria-hidden="true" />
              <span className="sr-only">Search PDF tools</span>
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a tool" />
              {query && <button type="button" aria-label="Clear search" className="clear-search" onClick={() => setQuery("")}><X size={15} /></button>}
            </label>
          </div>

          {filteredTools.length ? (
            <div className="tool-grid">
              {filteredTools.map((tool, index) => {
                const Icon = tool.icon;
                const isReady = tool.status === "Ready";
                return (
                  <article className={isReady ? "tool-card" : "tool-card is-coming"} key={tool.id} style={{ "--card-index": index } as CSSProperties}>
                    <div className="card-topline"><span className={`tool-icon ${tool.iconTone}`}><Icon size={21} strokeWidth={1.8} /></span><span className={isReady ? "tool-status ready" : "tool-status"}>{isReady ? "Ready" : "Soon"}</span></div>
                    <h3>{tool.name}</h3>
                    <p>{tool.description}</p>
                    {isReady ? <button className="card-action" type="button" onClick={(event) => { toolOpenerRef.current = event.currentTarget; setActiveTool(tool.id); }} aria-label={`Open ${tool.name}`}>Open tool <ArrowUpRight size={15} /></button> : <span className="coming-copy">On the way</span>}
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="empty-results"><Search size={22} /><strong>No tools found</strong><p>Try another word or clear your filters.</p><button type="button" className="text-link" onClick={() => { setQuery(""); setCategory("All tools"); }}><RotateCw size={14} aria-hidden="true" /> Clear filters</button></div>
          )}
        </section>

        <section className="privacy-section" id="privacy" aria-labelledby="privacy-title">
          <div className="privacy-icon"><LockKeyhole size={24} /></div>
          <div className="privacy-copy">
            <p className="eyebrow">A NOTE ON PRIVACY</p>
            <h2 id="privacy-title">Your files stay yours.</h2>
            <p>Paperloom works right here in your browser. Your PDFs and images aren’t sent to a server, stored in an account, or added to a queue. Close the tab and your work leaves with you.</p>
          </div>
          <div className="privacy-detail"><span className="privacy-number">01</span><span>Local processing<br />from first click to download</span><ShieldCheck size={21} /></div>
        </section>

        <section className="closing-note">
          <div className="closing-mark"><BrandMark /></div>
          <div><p className="eyebrow">A SMALLER, CALMER TOOLKIT</p><h2>Good work. No extra noise.</h2></div>
          <a href="#top" className="back-top">Back to top <ArrowUpRight size={16} /></a>
        </section>
      </main>

      <footer className="site-footer">
        <a className="brand footer-brand" href="#top"><BrandMark /><span>paperloom<span className="brand-period">.</span></span></a>
        <p>Handy PDF tools. Files kept close.</p>
        <span className="footer-note">MADE FOR THE MOMENT YOU NEED IT</span>
      </footer>

      {activeTool && <ToolDialog key={activeTool} toolId={activeTool} onClose={() => setActiveTool(null)} returnFocusTarget={toolOpenerRef.current} />}
    </div>
  );
}

interface ToolDialogProps {
  toolId: ToolId;
  onClose: () => void;
  returnFocusTarget: HTMLElement | null;
}

function ToolDialog({ toolId, onClose, returnFocusTarget }: ToolDialogProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const busyRef = useRef(false);
  const onCloseRef = useRef(onClose);
  const [files, setFiles] = useState<File[]>([]);
  const [dragging, setDragging] = useState(false);
  const [pageSelection, setPageSelection] = useState("all");
  const [angle, setAngle] = useState(90);
  const [compressionPreset, setCompressionPreset] = useState<CompressionPreset>("balanced");
  const [splitEachPage, setSplitEachPage] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [output, setOutput] = useState<ToolResult | null>(null);

  busyRef.current = busy;
  onCloseRef.current = onClose;

  const isMulti = toolId === "merge" || toolId === "images-to-pdf";
  const isImageTool = toolId === "images-to-pdf";
  const accepts = isImageTool ? "image/png,image/jpeg,image/webp" : "application/pdf,.pdf";
  const title = toolTitles[toolId];
  const subtitle = toolId === "merge"
    ? "Arrange files in the order you want. Everything is combined on this device."
    : toolId === "split"
      ? "Keep a page range or make a separate PDF for each page you select."
      : toolId === "rotate"
        ? "Choose the pages and turn them to the right orientation."
        : toolId === "images-to-pdf"
          ? "Place your images into a tidy, page-sized PDF."
          : toolId === "pdf-to-images"
            ? "Export each page as a PNG image, packed in one ZIP."
            : toolId === "compress"
              ? "Downsample and recompress every page locally. This turns each page into an image."
              : "";

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (!busyRef.current) onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ));
      if (!focusable.length) {
        event.preventDefault();
        dialogRef.current.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !dialogRef.current.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialogRef.current.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.body.classList.add("dialog-open");
    closeButtonRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.classList.remove("dialog-open");
      if (returnFocusTarget?.isConnected) returnFocusTarget.focus({ preventScroll: true });
    };
  }, [returnFocusTarget]);

  const addFiles = (incoming: FileList | File[]) => {
    const chosen = Array.from(incoming).filter((file) => isImageTool ? file.type.startsWith("image/") : file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf"));
    if (!chosen.length) {
      setError(isImageTool ? "Choose PNG, JPG or WebP images." : "Choose a PDF file to continue.");
      return;
    }
    setError("");
    setOutput(null);
    setFiles((current) => isMulti ? [...current, ...chosen] : [chosen[0]]);
  };

  const removeFile = (index: number) => {
    setFiles((current) => current.filter((_, itemIndex) => itemIndex !== index));
    setOutput(null);
  };

  const moveFile = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= files.length) return;
    setFiles((current) => {
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
    setOutput(null);
  };

  const run = async () => {
    if (!files.length) {
      setError(isMulti ? "Choose files to continue." : "Choose a file to continue.");
      return;
    }
    if (toolId === "merge" && files.length < 2) {
      setError("Choose at least two PDFs to merge.");
      return;
    }
    setBusy(true);
    setError("");
    setOutput(null);
    setProgress("Starting on your device…");
    try {
      const pdfTools = await import("./lib/pdf-tools");
      let result: ToolResult;
      const update = (message: string) => setProgress(message);
      if (toolId === "merge") result = await pdfTools.mergePdfs(files, update);
      else if (toolId === "split") result = await pdfTools.extractPages(files[0], pageSelection, splitEachPage, update);
      else if (toolId === "rotate") result = await pdfTools.rotatePdf(files[0], pageSelection, angle, update);
      else if (toolId === "images-to-pdf") result = await pdfTools.imagesToPdf(files, update);
      else if (toolId === "pdf-to-images") result = await pdfTools.pdfToImages(files[0], update);
      else if (toolId === "compress") result = await pdfTools.compressPdf(files[0], update, compressionPreset);
      else throw new Error("This tool is not ready yet.");
      setOutput(result);
      setProgress(result.message);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong while processing the file.");
      setProgress("");
    } finally {
      setBusy(false);
    }
  };

  const download = () => {
    if (!output) return;
    const url = URL.createObjectURL(output.blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = output.filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const dropFiles = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    if (event.dataTransfer.files.length) addFiles(event.dataTransfer.files);
  };

  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="tool-dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title" aria-describedby="dialog-subtitle" tabIndex={-1}>
        <div className="dialog-header">
          <span className="dialog-brand"><BrandMark /><span>paperloom<span className="brand-period">.</span></span></span>
          <button ref={closeButtonRef} type="button" className="icon-button" aria-label="Close tool" onClick={onClose} disabled={busy}><X size={20} /></button>
        </div>
        <div className="dialog-body">
          <p className="eyebrow">YOUR FILE, YOUR DEVICE</p>
          <h2 id="dialog-title">{title}</h2>
          <p className="dialog-subtitle" id="dialog-subtitle">{subtitle}</p>

          {(
            <>
              <input ref={fileInputRef} className="visually-hidden" type="file" tabIndex={-1} accept={accepts} multiple={isMulti} onChange={(event) => { if (event.target.files) addFiles(event.target.files); event.target.value = ""; }} />
              <div className={dragging ? "upload-zone is-dragging" : "upload-zone"} onDragEnter={(event) => { event.preventDefault(); setDragging(true); }} onDragOver={(event) => event.preventDefault()} onDragLeave={(event) => { if (event.currentTarget === event.target) setDragging(false); }} onDrop={dropFiles}>
                <span className="upload-icon"><Upload size={21} /></span>
                <strong>{isMulti ? "Drop your files here" : "Drop a file here"}</strong>
                <span className="upload-or">or</span>
                <button type="button" className="button button-outline" onClick={() => fileInputRef.current?.click()}>{isMulti ? "Choose files" : "Choose a file"}</button>
                <span className="upload-help">{isImageTool ? "PNG, JPG or WebP · files stay on your device" : "PDF files · files stay on your device"}</span>
              </div>

              {files.length > 0 && <div className="selected-files" aria-label="Selected files">
                <div className="selected-heading"><span>{files.length} {files.length === 1 ? "file" : "files"} selected</span><span>{isMulti && toolId === "merge" ? "Use arrows to arrange" : "Ready on this device"}</span></div>
                {files.map((file, index) => (
                  <div className="file-row" key={`${file.name}-${file.size}-${index}`}>
                    <span className="file-row-icon">{isImageTool ? <Image size={17} /> : <FileText size={17} />}</span>
                    <span className="file-meta"><strong>{file.name}</strong><small>{formatBytes(file.size)}</small></span>
                    {isMulti && toolId === "merge" && <div className="file-order">
                      <button type="button" className="tiny-button" aria-label={`Move ${file.name} up`} onClick={() => moveFile(index, -1)} disabled={index === 0}><ArrowUp size={15} /></button>
                      <button type="button" className="tiny-button" aria-label={`Move ${file.name} down`} onClick={() => moveFile(index, 1)} disabled={index === files.length - 1}><ArrowDown size={15} /></button>
                    </div>}
                    <button type="button" className="tiny-button remove-file" aria-label={`Remove ${file.name}`} onClick={() => removeFile(index)}><X size={15} /></button>
                  </div>
                ))}
              </div>}

              {(toolId === "split" || toolId === "rotate" || toolId === "compress") && files.length > 0 && <div className="options-panel">
                {toolId === "compress" ? <>
                  <label className="field-label" htmlFor="compression-quality">Compression level</label>
                  <select id="compression-quality" className="text-field" value={compressionPreset} onChange={(event) => setCompressionPreset(event.target.value as CompressionPreset)}>
                    <option value="smaller">Smaller file · 110 DPI</option>
                    <option value="balanced">Balanced · 144 DPI</option>
                    <option value="sharper">Sharper pages · 180 DPI</option>
                  </select>
                  <p className="field-hint">Compression rasterizes all pages and removes selectable text, links, and form fields. Keep the original if those matter.</p>
                </> : <>
                <label className="field-label" htmlFor="page-selection">Pages <span>·</span> <small>1-based</small></label>
                <input id="page-selection" className="text-field" value={pageSelection} onChange={(event) => setPageSelection(event.target.value)} placeholder="all or 1-3, 5" />
                <p className="field-hint">Use <code>all</code>, a page like <code>4</code>, or ranges like <code>1-3, 5</code>.</p>
                {toolId === "split" ? <label className="check-option"><input type="checkbox" checked={splitEachPage} onChange={(event) => setSplitEachPage(event.target.checked)} /><span>Save each selected page as a separate PDF (ZIP)</span></label> : <div className="field-group"><label className="field-label" htmlFor="rotation">Turn pages by</label><select id="rotation" className="text-field" value={angle} onChange={(event) => setAngle(Number(event.target.value))}><option value={90}>90° clockwise</option><option value={180}>180°</option><option value={270}>270° clockwise</option></select></div>}
                </>}
              </div>}

              {error && <div className="form-message error-message" role="alert">{error}</div>}
              {progress && <div className={output ? "form-message success-message" : "form-message progress-message"} role="status">{output ? <CheckCircle2 size={17} /> : <span className={busy ? "processing-pulse" : "processing-dot"} />}<span>{progress}</span></div>}
              {output && <button type="button" className="button button-download" onClick={download}><CheckCircle2 size={18} /> Download {output.filename} <ArrowDown size={16} /></button>}
              <button type="button" className="button button-primary process-button" disabled={busy || !files.length || (toolId === "merge" && files.length < 2)} onClick={run}>
                {busy ? <><span className="button-spinner" /> Working on it…</> : <>{toolId === "merge" ? "Merge PDFs" : toolId === "split" ? "Make page files" : toolId === "rotate" ? "Rotate pages" : toolId === "images-to-pdf" ? "Create PDF" : toolId === "compress" ? "Compress PDF" : "Export page images"}<ArrowUpRight size={17} /></>}
              </button>
              <p className="local-note"><LockKeyhole size={13} /> Processing happens in your browser. No upload, no account.</p>
            </>
          )}
        </div>
      </section>
    </div>
  );
}

export default App;
