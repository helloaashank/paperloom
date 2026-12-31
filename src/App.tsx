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
  Hash,
  ListOrdered,
  LockKeyhole,
  Menu,
  Minimize2,
  RotateCw,
  Search,
  ShieldCheck,
  Scissors,
  Sparkles,
  Stamp,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { CompressionPreset, PageNumberPosition, ToolResult } from "./lib/pdf-tools";

type ToolId = "merge" | "split" | "smart-split" | "rotate" | "remove-pages" | "reorder-pages" | "duplicate-pages" | "organize-pdf" | "page-numbers" | "watermark" | "images-to-pdf" | "scan-to-pdf" | "pdf-to-images" | "pdf-to-jpg" | "pdf-to-text" | "pdf-metadata" | "compress" | "office-to-pdf" | "word-to-pdf" | "powerpoint-to-pdf" | "excel-to-pdf" | "pdf-to-office" | "pdf-to-word" | "pdf-to-word-ocr" | "pdf-to-powerpoint" | "pdf-to-powerpoint-ocr" | "pdf-to-excel" | "pdf-to-excel-ocr" | "ocr-pdf" | "ocr-pdf-advanced" | "pdf-to-pdfa" | "repair-pdf" | "web-to-pdf" | "edit-pdf" | "sign-pdf" | "redact-pdf" | "smart-redact" | "compare-pdf" | "pdf-forms" | "crop-pdf" | "unlock-pdf" | "protect-pdf" | "pdf-to-markdown" | "ai-summary-standard" | "ai-summary-advanced" | "translate-standard" | "translate-advanced";
type Category = "All tools" | "Organize" | "Convert" | "Edit" | "Security" | "Forms" | "AI" | "Coming soon";

interface Tool {
  id: ToolId;
  name: string;
  description: string;
  category: Exclude<Category, "All tools">;
  status: "Ready" | "Coming soon";
  icon: typeof Files;
  iconTone: string;
  server?: boolean;
}

const tools: Tool[] = [
  { id: "merge", name: "Merge PDF", description: "Bring several files together, in the order you choose.", category: "Organize", status: "Ready", icon: Files, iconTone: "sage" },
  { id: "split", name: "Split & extract", description: "Keep the pages you need or split a PDF into single pages.", category: "Organize", status: "Ready", icon: Scissors, iconTone: "peach" },
  { id: "smart-split", name: "Smart split", description: "Split a PDF at blank-page separators.", category: "Organize", status: "Ready", icon: Scissors, iconTone: "yellow", server: true },
  { id: "rotate", name: "Rotate pages", description: "Turn a page or an entire document the right way around.", category: "Organize", status: "Ready", icon: RotateCw, iconTone: "blue" },
  { id: "remove-pages", name: "Remove pages", description: "Take out selected pages and keep the rest in order.", category: "Organize", status: "Ready", icon: Trash2, iconTone: "rose" },
  { id: "reorder-pages", name: "Reorder pages", description: "Arrange every page in the sequence that suits you.", category: "Organize", status: "Ready", icon: ListOrdered, iconTone: "sage" },
  { id: "duplicate-pages", name: "Duplicate pages", description: "Copy selected pages directly after the original pages.", category: "Organize", status: "Ready", icon: Files, iconTone: "lavender" },
  { id: "organize-pdf", name: "Organize PDF pages", description: "Review, remove and rearrange pages in one place.", category: "Organize", status: "Coming soon", icon: Files, iconTone: "blue" },
  { id: "page-numbers", name: "Add page numbers", description: "Number each page with a choice of simple placements.", category: "Edit", status: "Ready", icon: Hash, iconTone: "blue" },
  { id: "watermark", name: "Add watermark", description: "Mark every page with your own discreet text.", category: "Edit", status: "Ready", icon: Stamp, iconTone: "peach" },
  { id: "images-to-pdf", name: "Images to PDF", description: "Gather your JPGs, PNGs and WebP images into one PDF.", category: "Convert", status: "Ready", icon: Image, iconTone: "yellow" },
  { id: "scan-to-pdf", name: "Scan to PDF", description: "Turn camera photos or scanned images into a cleaned-up PDF.", category: "Convert", status: "Ready", icon: Image, iconTone: "sage", server: true },
  { id: "pdf-to-images", name: "PDF to images", description: "Save every page as a crisp PNG, neatly packed in a ZIP.", category: "Convert", status: "Ready", icon: FileImage, iconTone: "lavender" },
  { id: "pdf-to-jpg", name: "PDF to JPG", description: "Export each PDF page as a JPG image ZIP.", category: "Convert", status: "Ready", icon: FileImage, iconTone: "peach", server: true },
  { id: "pdf-to-text", name: "Extract PDF text", description: "Save selectable text with clear page breaks in a plain-text file.", category: "Convert", status: "Ready", icon: FileText, iconTone: "yellow" },
  { id: "pdf-metadata", name: "Edit PDF metadata", description: "Set the document title, author, subject and keywords locally.", category: "Edit", status: "Ready", icon: FileText, iconTone: "blue" },
  { id: "compress", name: "Compress PDF", description: "Downsample and recompress pages to shrink image-heavy PDFs.", category: "Organize", status: "Ready", icon: Minimize2, iconTone: "rose" },
  { id: "office-to-pdf", name: "Office to PDF", description: "Convert supported office documents to PDF.", category: "Convert", status: "Ready", icon: FileText, iconTone: "blue", server: true },
  { id: "word-to-pdf", name: "Word to PDF", description: "Convert DOC and DOCX files to PDF.", category: "Convert", status: "Ready", icon: FileText, iconTone: "blue", server: true },
  { id: "powerpoint-to-pdf", name: "PowerPoint to PDF", description: "Convert PPT and PPTX files to PDF.", category: "Convert", status: "Ready", icon: FileText, iconTone: "rose", server: true },
  { id: "excel-to-pdf", name: "Excel to PDF", description: "Convert XLS and XLSX spreadsheets to PDF.", category: "Convert", status: "Ready", icon: FileText, iconTone: "sage", server: true },
  { id: "pdf-to-office", name: "PDF to Office", description: "Choose an editable Word, PowerPoint or Excel export.", category: "Convert", status: "Ready", icon: Files, iconTone: "blue", server: true },
  { id: "pdf-to-word", name: "PDF to Word", description: "Rebuild editable text and layout in a DOCX document.", category: "Convert", status: "Ready", icon: FileText, iconTone: "blue", server: true },
  { id: "pdf-to-word-ocr", name: "PDF to Word (OCR)", description: "Recognize scanned pages before DOCX reconstruction.", category: "Convert", status: "Ready", icon: FileText, iconTone: "blue", server: true },
  { id: "pdf-to-powerpoint", name: "PDF to PowerPoint", description: "Create an editable PPTX slide for each PDF page.", category: "Convert", status: "Ready", icon: FileText, iconTone: "rose", server: true },
  { id: "pdf-to-powerpoint-ocr", name: "PDF to PowerPoint (OCR)", description: "Recognize scanned pages before slide reconstruction.", category: "Convert", status: "Ready", icon: FileText, iconTone: "rose", server: true },
  { id: "pdf-to-excel", name: "PDF to Excel", description: "Export extracted page text to an editable workbook.", category: "Convert", status: "Ready", icon: FileText, iconTone: "sage", server: true },
  { id: "pdf-to-excel-ocr", name: "PDF to Excel (OCR)", description: "Recognize scanned pages before workbook reconstruction.", category: "Convert", status: "Ready", icon: FileText, iconTone: "sage", server: true },
  { id: "ocr-pdf", name: "OCR PDF", description: "Make scanned PDF text searchable.", category: "Convert", status: "Ready", icon: Search, iconTone: "yellow", server: true },
  { id: "ocr-pdf-advanced", name: "OCR PDF (Advanced)", description: "Recognize, deskew and orient scanned PDF pages.", category: "Convert", status: "Ready", icon: Search, iconTone: "peach", server: true },
  { id: "pdf-to-pdfa", name: "PDF to PDF/A", description: "Prepare a document for long-term archival workflows.", category: "Convert", status: "Coming soon", icon: FileText, iconTone: "sage", server: true },
  { id: "repair-pdf", name: "Repair PDF", description: "Attempt to recover and rewrite a damaged PDF.", category: "Organize", status: "Ready", icon: FileText, iconTone: "rose", server: true },
  { id: "web-to-pdf", name: "Web to PDF", description: "Save a public web page as a PDF.", category: "Convert", status: "Ready", icon: FileText, iconTone: "lavender", server: true },
  { id: "edit-pdf", name: "Edit PDF", description: "Add text or simple shapes to a PDF page.", category: "Edit", status: "Ready", icon: FileText, iconTone: "blue", server: true },
  { id: "sign-pdf", name: "Sign PDF", description: "Place a visible typed signature on a page.", category: "Edit", status: "Ready", icon: FileText, iconTone: "peach", server: true },
  { id: "redact-pdf", name: "Redact PDF", description: "Remove chosen content using PDF redaction.", category: "Security", status: "Ready", icon: LockKeyhole, iconTone: "rose", server: true },
  { id: "smart-redact", name: "Smart Redact", description: "Review detected personal-data matches before redacting.", category: "Security", status: "Coming soon", icon: LockKeyhole, iconTone: "rose", server: true },
  { id: "compare-pdf", name: "Compare PDF", description: "Compare the extracted text in two PDFs.", category: "Organize", status: "Ready", icon: Files, iconTone: "lavender", server: true },
  { id: "pdf-forms", name: "PDF Forms", description: "Find and fill existing interactive form fields.", category: "Forms", status: "Ready", icon: FileText, iconTone: "yellow", server: true },
  { id: "crop-pdf", name: "Crop PDF", description: "Trim equal page margins in a PDF.", category: "Edit", status: "Ready", icon: FileText, iconTone: "blue", server: true },
  { id: "unlock-pdf", name: "Unlock PDF", description: "Remove a PDF password you already know.", category: "Security", status: "Ready", icon: LockKeyhole, iconTone: "sage", server: true },
  { id: "protect-pdf", name: "Protect PDF", description: "Encrypt a PDF with a password you choose.", category: "Security", status: "Ready", icon: LockKeyhole, iconTone: "rose", server: true },
  { id: "pdf-to-markdown", name: "PDF to Markdown", description: "Extract page text into a Markdown document.", category: "Convert", status: "Ready", icon: FileText, iconTone: "lavender", server: true },
  { id: "ai-summary-standard", name: "AI Summarizer (Standard)", description: "AI-powered document summaries (owner usage caps required).", category: "AI", status: "Coming soon", icon: Sparkles, iconTone: "yellow", server: true },
  { id: "ai-summary-advanced", name: "AI Summarizer (Advanced)", description: "Longer-document AI summaries (owner usage caps required).", category: "AI", status: "Coming soon", icon: Sparkles, iconTone: "lavender", server: true },
  { id: "translate-standard", name: "Translate PDF (Standard)", description: "Translate document text (owner usage caps required).", category: "AI", status: "Coming soon", icon: FileText, iconTone: "blue", server: true },
  { id: "translate-advanced", name: "Translate PDF (Advanced)", description: "Translate longer PDFs (owner usage caps required).", category: "AI", status: "Coming soon", icon: FileText, iconTone: "peach", server: true },
];

const categories: Category[] = ["All tools", "Organize", "Convert", "Edit", "Security", "Forms", "AI", "Coming soon"];

const toolTitles: Record<ToolId, string> = {
  merge: "Merge PDFs",
  split: "Split or extract pages",
  "smart-split": "Smart split PDF",
  rotate: "Rotate PDF pages",
  "remove-pages": "Remove PDF pages",
  "reorder-pages": "Reorder PDF pages",
  "duplicate-pages": "Duplicate PDF pages",
  "organize-pdf": "Organize PDF pages",
  "page-numbers": "Add page numbers",
  watermark: "Add a text watermark",
  "images-to-pdf": "Images to PDF",
  "scan-to-pdf": "Scan to PDF",
  "pdf-to-images": "PDF to images",
  "pdf-to-jpg": "PDF to JPG",
  "pdf-to-text": "Extract text from PDF",
  "pdf-metadata": "Edit PDF metadata",
  compress: "Compress PDF",
  "office-to-pdf": "Office to PDF",
  "word-to-pdf": "Word to PDF",
  "powerpoint-to-pdf": "PowerPoint to PDF",
  "excel-to-pdf": "Excel to PDF",
  "pdf-to-office": "PDF to Office",
  "pdf-to-word": "PDF to Word",
  "pdf-to-word-ocr": "PDF to Word (OCR)",
  "pdf-to-powerpoint": "PDF to PowerPoint",
  "pdf-to-powerpoint-ocr": "PDF to PowerPoint (OCR)",
  "pdf-to-excel": "PDF to Excel",
  "pdf-to-excel-ocr": "PDF to Excel (OCR)",
  "ocr-pdf": "OCR PDF",
  "ocr-pdf-advanced": "OCR PDF (Advanced)",
  "pdf-to-pdfa": "PDF to PDF/A",
  "repair-pdf": "Repair PDF",
  "web-to-pdf": "Web to PDF",
  "edit-pdf": "Edit PDF",
  "sign-pdf": "Sign PDF",
  "redact-pdf": "Redact PDF",
  "smart-redact": "Smart Redact",
  "compare-pdf": "Compare PDFs",
  "pdf-forms": "PDF Forms",
  "crop-pdf": "Crop PDF",
  "unlock-pdf": "Unlock PDF",
  "protect-pdf": "Protect PDF",
  "pdf-to-markdown": "PDF to Markdown",
  "ai-summary-standard": "AI Summarizer (Standard)",
  "ai-summary-advanced": "AI Summarizer (Advanced)",
  "translate-standard": "Translate PDF (Standard)",
  "translate-advanced": "Translate PDF (Advanced)",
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

function toolSlug(tool: Tool): string { return tool.name.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }

function ToolLandingPage({ tool }: { tool: Tool }) {
  const [active, setActive] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  useEffect(() => {
    document.title = `${tool.name} | Free Online PDF Tool | Paperloom`;
    const description = document.querySelector('meta[name="description"]');
    if (description) description.setAttribute("content", `Use Paperloom to ${tool.description.charAt(0).toLowerCase()}${tool.description.slice(1)} ${tool.server ? "This tool uploads your file for temporary server processing." : "Your file stays in your browser."}`.slice(0, 158));
  }, [tool]);
  const related = tools.filter((item) => item.id !== tool.id && item.category === tool.category && item.status === "Ready").slice(0, 8);
  return <div className="app-shell"><header className="site-header"><a className="brand" href="/"><BrandMark/><span>paperloom<span className="brand-period">.</span></span></a><nav className="main-nav"><a href="/#tools">All PDF tools</a><a href="/#privacy">Privacy</a></nav></header><main className="tool-landing"><nav className="tool-breadcrumb"><a href="/">Home</a><span>/</span><a href="/#tools">PDF tools</a><span>/</span><span>{tool.name}</span></nav><section className="tool-landing-hero"><p className="eyebrow">{tool.category.toUpperCase()} · PAPERLOOM PDF TOOL</p><h1>{tool.name}<span className="brand-period">.</span></h1><p className="tool-landing-lede">{tool.description} {tool.server ? "This tool uploads your file for temporary server processing." : "Your file stays in your browser."}</p>{tool.status === "Ready" ? <button className="button button-primary" onClick={(event) => { opener.current = event.currentTarget; setActive(true); }}>Use {tool.name} <ArrowUpRight size={16}/></button> : <p>This tool is listed in the catalog and is not available yet.</p>}</section><section className="tool-landing-content"><article><h2>How to {tool.name.toLowerCase()}</h2><ol><li>Choose a PDF from your device{tool.server ? " and review the upload notice" : ""}.</li><li>Set the options for the result you need.</li><li>Run the tool and download the finished file.</li></ol><h2>About this PDF tool</h2><p>{tool.description} Paperloom keeps the workflow simple: select your document, make the requested change, and save the result. No account is required.</p><h2>Privacy and processing</h2><p>{tool.server ? "This tool sends the selected file to Paperloom's server for temporary processing. Do not upload confidential documents unless you are comfortable with server processing." : "This tool runs in your browser. Your PDF is not uploaded to Paperloom for this operation."}</p><h2>Frequently asked questions</h2><details><summary>Is this tool free?</summary><p>Paperloom currently offers this tool without an account. Usage limits may apply to server-processed files.</p></details><details><summary>Are my PDF files stored?</summary><p>{tool.server ? "Files are used for temporary processing and removed when the request ends." : "The file stays in your browser for this operation."}</p></details></article><aside><h2>More PDF tools</h2><ul>{related.map((item) => <li key={item.id}><a href={`/tools/${toolSlug(item)}/`}>{item.name}</a></li>)}</ul><a className="text-link" href="/#tools">Browse every tool</a></aside></section></main><footer className="site-footer"><a className="brand footer-brand" href="/"><BrandMark/><span>paperloom<span className="brand-period">.</span></span></a><p>Thoughtful PDF tools, in good hands.</p></footer>{active && <ToolDialog key={tool.id} toolId={tool.id} onClose={() => setActive(false)} returnFocusTarget={opener.current}/>}</div>;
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
  const currentPath = window.location.pathname.replace(/\/+$/, "") || "/";
  const landingTool = tools.find((tool) => currentPath === `/tools/${toolSlug(tool)}`);
  const requestedTool = useMemo(() => new URLSearchParams(window.location.search).get("tool"), []);
  const requestedMatch = tools.find((tool) => tool.id === requestedTool && tool.status === "Ready");
  useEffect(() => {
    if (!requestedTool) return;
    if (requestedMatch) {
      toolOpenerRef.current = document.querySelector<HTMLElement>(`[data-paperloom-tool="${requestedTool}"]`);
      setActiveTool(requestedMatch.id);
    }
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.hash || "#tools"}`);
  }, [requestedTool, requestedMatch]);
  if (landingTool) return <ToolLandingPage tool={landingTool} />;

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
            <div className="hero-assurance"><ShieldCheck size={17} /><span>Private by default. Quick tools stay on this device; selected advanced tools upload files temporarily for processing.</span></div>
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
                    <h3><a href={`/tools/${toolSlug(tool)}/`}>{tool.name}</a></h3>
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
            <p>Quick tools process files in your browser. Some advanced tools upload selected files to Paperloom for temporary processing; uploaded files are removed when processing ends and are not stored in an account or durable queue.</p>
          </div>
          <div className="privacy-detail"><span className="privacy-number">01</span><span>Local for quick tools<br />temporary upload for advanced tools</span><ShieldCheck size={21} /></div>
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
  const [pageSelection, setPageSelection] = useState(toolId === "remove-pages" ? "" : "all");
  const [pageOrder, setPageOrder] = useState("");
  const [metadata, setMetadata] = useState({ title: "", author: "", subject: "", keywords: "" });
  const [watermarkText, setWatermarkText] = useState("CONFIDENTIAL");
  const [pageNumberPosition, setPageNumberPosition] = useState<PageNumberPosition>("bottom-center");
  const [serverText, setServerText] = useState("");
  const [serverUrl, setServerUrl] = useState("");
  const [serverPassword, setServerPassword] = useState("");
  const [pdfOfficeFormat, setPdfOfficeFormat] = useState<"pdf-to-word" | "pdf-to-powerpoint" | "pdf-to-excel">("pdf-to-word");
  const [pageNumber, setPageNumber] = useState(1);
  const [coordinateX, setCoordinateX] = useState(72);
  const [coordinateY, setCoordinateY] = useState(72);
  const [redactionRect, setRedactionRect] = useState("72,72,240,120");
  const [redactionApproved, setRedactionApproved] = useState(false);
  const [cropMargins, setCropMargins] = useState("0,0,0,0");
  const [scanGrayscale, setScanGrayscale] = useState(false);
  const [formFields, setFormFields] = useState<Array<{ name: string; type: string; value: string }>>([]);
  const [formAction, setFormAction] = useState<"list" | "fill">("list");
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [angle, setAngle] = useState(90);
  const [compressionPreset, setCompressionPreset] = useState<CompressionPreset>("balanced");
  const [splitEachPage, setSplitEachPage] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [output, setOutput] = useState<ToolResult | null>(null);

  busyRef.current = busy;
  onCloseRef.current = onClose;

  const tool = tools.find((item) => item.id === toolId)!;
  const isServerTool = Boolean(tool.server);
  const isMulti = toolId === "merge" || toolId === "images-to-pdf" || toolId === "scan-to-pdf" || toolId === "compare-pdf";
  const isImageTool = toolId === "images-to-pdf" || toolId === "scan-to-pdf";
  const isOfficeInput = ["office-to-pdf", "word-to-pdf", "powerpoint-to-pdf", "excel-to-pdf"].includes(toolId);
  const accepts = isImageTool ? "image/png,image/jpeg,image/webp,image/tiff" : isOfficeInput ? ".doc,.docx,.odt,.rtf,.ppt,.pptx,.odp,.xls,.xlsx,.ods,.csv" : "application/pdf,.pdf";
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
              : toolId === "remove-pages"
                ? "Choose the pages to take out. The remaining pages stay in their original order."
                : toolId === "reorder-pages"
                  ? "Enter a complete page sequence. Every page must appear once, in the order you want."
                  : toolId === "page-numbers"
                    ? "Add a discreet page number and total to every page."
                    : toolId === "watermark"
                      ? "Add your own subtle text mark to every page."
                      : toolId === "smart-split"
                        ? "Split a PDF into separate files at blank-page separators."
                        : toolId === "web-to-pdf"
                          ? "Render a public web page as a PDF. Private network destinations are blocked."
                          : toolId.startsWith("ai-") || toolId.startsWith("translate-")
                            ? "This hosted AI feature is not enabled yet; owner usage caps are required first."
                            : isServerTool
                              ? "This tool uses Paperloom’s temporary server processing. Its output may differ from the original layout."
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
    const officeExtensions = /\.(docx?|odt|rtf|pptx?|odp|xlsx?|ods|csv)$/i;
    const chosen = Array.from(incoming).filter((file) => isImageTool ? file.type.startsWith("image/") || /\.(tiff?|bmp)$/i.test(file.name) : isOfficeInput ? officeExtensions.test(file.name) : file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf"));
    if (!chosen.length) {
      setError(isImageTool ? "Choose supported PNG, JPG, WebP or TIFF images." : isOfficeInput ? "Choose a supported Word, PowerPoint or Excel document." : "Choose a PDF file to continue.");
      return;
    }
    setError("");
    setOutput(null);
    setFiles((current) => isMulti ? [...current, ...chosen] : [chosen[0]]);
    setFormFields([]);
    setFormValues({});
    setFormAction("list");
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
    if (toolId !== "web-to-pdf" && !files.length) {
      setError(isMulti ? "Choose files to continue." : "Choose a file to continue.");
      return;
    }
    if (toolId === "compare-pdf" && files.length !== 2) { setError("Choose exactly two PDFs to compare."); return; }
    if (toolId === "redact-pdf" && !redactionApproved) { setError("Review the coordinates and confirm before applying permanent redactions."); return; }
    if (isServerTool) {
      setBusy(true); setError(""); setOutput(null); setProgress("Uploading securely for temporary server processing…");
      try {
        const form = new FormData();
        const requestedTool = toolId === "pdf-to-office" ? pdfOfficeFormat : toolId;
        form.set("tool", requestedTool);
        files.forEach((file) => form.append("files", file));
        let options: Record<string, unknown> = {};
        if (toolId === "web-to-pdf") options.url = serverUrl;
        if (toolId === "unlock-pdf" || toolId === "protect-pdf") options.password = serverPassword;
        if (toolId === "sign-pdf" || toolId === "edit-pdf") Object.assign(options, {text: serverText, page: pageNumber, x: coordinateX, y: coordinateY});
        if (toolId === "redact-pdf") { const r=redactionRect.split(",").map(Number); if(r.length!==4 || r.some(Number.isNaN)) throw new Error("Enter four numeric PDF coordinates: x0,y0,x1,y1."); options.redactions=[{page:pageNumber,rect:r}]; }
        if (toolId === "crop-pdf") { const m=cropMargins.split(",").map(Number); if(m.length!==4 || m.some(Number.isNaN)) throw new Error("Enter margins as left,top,right,bottom points."); options.margins=m; }
        if (toolId === "scan-to-pdf") options.grayscale=scanGrayscale;
        if (toolId === "pdf-forms") options = formAction === "list" ? {action:"list"} : {action:"fill",values:formValues};
        form.set("options", JSON.stringify(options));
        const response = await fetch("/api/jobs", {method:"POST",body:form});
        if (!response.ok) { let message="Server processing failed."; try { message=(await response.json()).error || message; } catch {} throw new Error(message); }
        let job = await response.json();
        const deadline = Date.now() + 15 * 60 * 1000;
        while (job.status === "queued" || job.status === "running") {
          if (Date.now() > deadline) throw new Error("Processing took too long. Try a smaller file.");
          setProgress(job.status === "queued" ? "Waiting for a free worker…" : "Processing on Paperloom’s server…");
          await new Promise((resolve) => window.setTimeout(resolve, 1000));
          const poll = await fetch(`/api/jobs/${job.id}`, {cache:"no-store"});
          if (!poll.ok) { let message="Could not check the job status."; try { message=(await poll.json()).error || message; } catch {} throw new Error(message); }
          job = await poll.json();
        }
        if (job.status === "error") throw new Error(job.error || "Server processing failed.");
        if (toolId === "pdf-forms" && formAction === "list") { const fields = job.fields || []; setFormFields(fields); setFormValues(Object.fromEntries(fields.map((f: {name:string,value:string})=>[f.name,f.value]))); setFormAction("fill"); setProgress(job.message || "Form fields loaded."); return; }
        const downloadResponse = await fetch(`/api/jobs/${job.id}/result`);
        if (!downloadResponse.ok) { let message="Could not download the result."; try { message=(await downloadResponse.json()).error || message; } catch {} throw new Error(message); }
        const blob=await downloadResponse.blob();
        const disposition=downloadResponse.headers.get("content-disposition") || "";
        const encoded=disposition.match(/filename\*=UTF-8([^;]+)/i)?.[1];
        const plain=disposition.match(/filename="([^"]+)"/i)?.[1];
        const filename=encoded ? decodeURIComponent(encoded) : plain || "paperloom-result";
        const message=decodeURIComponent(downloadResponse.headers.get("x-paperloom-message") || job.message || "Processing complete.");
        const result: ToolResult={blob,filename,message}; setOutput(result); setProgress(message);
      } catch (caught) { setError(caught instanceof Error ? caught.message : "Server processing failed."); setProgress(""); }
      finally { setBusy(false); }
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
      else if (toolId === "remove-pages") result = await pdfTools.removePages(files[0], pageSelection, update);
      else if (toolId === "reorder-pages") result = await pdfTools.reorderPages(files[0], pageOrder, update);
      else if (toolId === "duplicate-pages") result = await pdfTools.duplicatePages(files[0], pageSelection, update);
      else if (toolId === "pdf-to-text") result = await pdfTools.extractPdfText(files[0], update);
      else if (toolId === "pdf-metadata") result = await pdfTools.editPdfMetadata(files[0], metadata, update);
      else if (toolId === "page-numbers") result = await pdfTools.addPageNumbers(files[0], pageNumberPosition, update);
      else if (toolId === "watermark") result = await pdfTools.addTextWatermark(files[0], watermarkText, update);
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
          <p className="eyebrow">{isServerTool ? "TEMPORARY SERVER PROCESSING" : "YOUR FILE, YOUR DEVICE"}</p>
          <h2 id="dialog-title">{title}</h2>
          <p className="dialog-subtitle" id="dialog-subtitle">{subtitle}</p>

          {(
            <>
              {isServerTool && <div className="form-message progress-message" role="note"><LockKeyhole size={15}/><span>{toolId === "web-to-pdf" ? "Before you continue: Paperloom’s server will fetch and render the URL you provide. Avoid private or confidential pages." : `Before you continue: this tool uploads your selected file${isMulti ? "s" : ""} to Paperloom for temporary processing. Files are deleted when the request ends. Avoid sensitive documents if you are not comfortable uploading them.`}</span></div>}
              {toolId === "web-to-pdf" && <label className="field-group"><span className="field-label">Public webpage URL</span><input className="text-field" type="url" required value={serverUrl} onChange={e=>setServerUrl(e.target.value)} placeholder="https://example.com" /></label>}
              {toolId !== "web-to-pdf" && <><input ref={fileInputRef} className="visually-hidden" type="file" tabIndex={-1} accept={accepts} multiple={isMulti} onChange={(event) => { if (event.target.files) addFiles(event.target.files); event.target.value = ""; }} />
              <div className={dragging ? "upload-zone is-dragging" : "upload-zone"} onDragEnter={(event) => { event.preventDefault(); setDragging(true); }} onDragOver={(event) => event.preventDefault()} onDragLeave={(event) => { if (event.currentTarget === event.target) setDragging(false); }} onDrop={dropFiles}>
                <span className="upload-icon"><Upload size={21} /></span>
                <strong>{isMulti ? "Drop your files here" : "Drop a file here"}</strong>
                <span className="upload-or">or</span>
                <button type="button" className="button button-outline" onClick={() => fileInputRef.current?.click()}>{isMulti ? "Choose files" : "Choose a file"}</button>
                <span className="upload-help">{isServerTool ? "Files upload to Paperloom for temporary processing" : isImageTool ? "PNG, JPG or WebP · files stay on your device" : "PDF files · files stay on your device"}</span>
              </div></>}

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

              {(toolId === "split" || toolId === "rotate" || toolId === "compress" || toolId === "remove-pages" || toolId === "reorder-pages" || toolId === "duplicate-pages" || toolId === "page-numbers" || toolId === "watermark") && files.length > 0 && <div className="options-panel">
                {toolId === "compress" ? <>
                  <label className="field-label" htmlFor="compression-quality">Compression level</label>
                  <select id="compression-quality" className="text-field" value={compressionPreset} onChange={(event) => setCompressionPreset(event.target.value as CompressionPreset)}>
                    <option value="smaller">Smaller file · 110 DPI</option>
                    <option value="balanced">Balanced · 144 DPI</option>
                    <option value="sharper">Sharper pages · 180 DPI</option>
                  </select>
                  <p className="field-hint">Compression rasterizes all pages and removes selectable text, links, and form fields. Keep the original if those matter.</p>
                </> : toolId === "reorder-pages" ? <>
                  <label className="field-label" htmlFor="page-order">Page order <span>·</span> <small>1-based</small></label>
                  <input id="page-order" className="text-field" value={pageOrder} onChange={(event) => setPageOrder(event.target.value)} placeholder="3, 1, 2, 4" />
                  <p className="field-hint">List every page once, separated by commas. Ranges such as <code>1-3, 5</code> are also supported.</p>
                </> : toolId === "watermark" ? <>
                  <label className="field-label" htmlFor="watermark-text">Watermark text</label>
                  <input id="watermark-text" className="text-field" value={watermarkText} maxLength={80} onChange={(event) => setWatermarkText(event.target.value)} placeholder="CONFIDENTIAL" />
                  <p className="field-hint">Up to 80 characters. Uses a standard PDF font; Latin text is recommended.</p>
                </> : toolId === "page-numbers" ? <>
                  <label className="field-label" htmlFor="page-number-position">Placement</label>
                  <select id="page-number-position" className="text-field" value={pageNumberPosition} onChange={(event) => setPageNumberPosition(event.target.value as PageNumberPosition)}>
                    <option value="bottom-center">Bottom · centered</option><option value="bottom-right">Bottom · right</option><option value="top-center">Top · centered</option>
                  </select>
                  <p className="field-hint">Adds “page / total” on each page.</p>
                </> : <>
                <label className="field-label" htmlFor="page-selection">{toolId === "remove-pages" ? "Pages to remove" : toolId === "duplicate-pages" ? "Pages to duplicate" : "Pages"} <span>·</span> <small>1-based</small></label>
                <input id="page-selection" className="text-field" value={pageSelection} onChange={(event) => setPageSelection(event.target.value)} placeholder={toolId === "remove-pages" ? "1-3, 5" : "all or 1-3, 5"} />
                <p className="field-hint">Use {toolId === "remove-pages" ? <>a page like <code>4</code> or ranges like <code>1-3, 5</code>. Keep at least one page.</> : <> <code>all</code>, a page like <code>4</code>, or ranges like <code>1-3, 5</code>.</>}</p>
                {toolId === "split" ? <label className="check-option"><input type="checkbox" checked={splitEachPage} onChange={(event) => setSplitEachPage(event.target.checked)} /><span>Save each selected page as a separate PDF (ZIP)</span></label> : toolId === "rotate" && <div className="field-group"><label className="field-label" htmlFor="rotation">Turn pages by</label><select id="rotation" className="text-field" value={angle} onChange={(event) => setAngle(Number(event.target.value))}><option value={90}>90° clockwise</option><option value={180}>180°</option><option value={270}>270° clockwise</option></select></div>}
                </>}
              </div>}

              {toolId === "pdf-metadata" && files.length > 0 && <div className="options-panel">
                <p className="field-hint">Blank fields are cleared. Keywords are comma-separated. Changes stay in your browser.</p>
                {(["title", "author", "subject", "keywords"] as const).map((field) => <label className="field-group" key={field}><span className="field-label">{field[0].toUpperCase() + field.slice(1)}</span><input className="text-field" maxLength={500} value={metadata[field]} onChange={(event) => setMetadata((current) => ({ ...current, [field]: event.target.value }))} placeholder={`Document ${field}`} /></label>)}
              </div>}
              {isServerTool && files.length > 0 && <div className="options-panel">
                {toolId === "pdf-to-office" && <><label className="field-label">Export format</label><select className="text-field" value={pdfOfficeFormat} onChange={e=>setPdfOfficeFormat(e.target.value as typeof pdfOfficeFormat)}><option value="pdf-to-word">Word (.docx)</option><option value="pdf-to-powerpoint">PowerPoint (.pptx)</option><option value="pdf-to-excel">Excel (.xlsx)</option></select></>}
                {(toolId === "unlock-pdf" || toolId === "protect-pdf") && <><label className="field-label">{toolId === "unlock-pdf" ? "Current PDF password" : "New PDF password"}</label><input className="text-field" type="password" autoComplete="new-password" value={serverPassword} onChange={e=>setServerPassword(e.target.value)} /></>}
                {(toolId === "sign-pdf" || toolId === "edit-pdf") && <><label className="field-label">{toolId === "sign-pdf" ? "Typed signature" : "Text to add"}</label><input className="text-field" value={serverText} onChange={e=>setServerText(e.target.value)} /><label className="field-label">Page number (1-based)</label><input className="text-field" type="number" min="1" value={pageNumber} onChange={e=>setPageNumber(Number(e.target.value))} /><label className="field-label">Position X / Y (PDF points)</label><div className="field-group"><input className="text-field" type="number" value={coordinateX} onChange={e=>setCoordinateX(Number(e.target.value))}/><input className="text-field" type="number" value={coordinateY} onChange={e=>setCoordinateY(Number(e.target.value))}/></div></>}
                {toolId === "redact-pdf" && <><label className="field-label">Page number</label><input className="text-field" type="number" min="1" value={pageNumber} onChange={e=>setPageNumber(Number(e.target.value))}/><label className="field-label">Redaction rectangle x0,y0,x1,y1 (PDF points)</label><input className="text-field" value={redactionRect} onChange={e=>{setRedactionRect(e.target.value);setRedactionApproved(false)}}/><label className="check-option"><input type="checkbox" checked={redactionApproved} onChange={e=>setRedactionApproved(e.target.checked)}/><span>I reviewed the source PDF coordinates and approve permanent removal of this area.</span></label></>}
                {toolId === "crop-pdf" && <><label className="field-label">Margins in points: left,top,right,bottom</label><input className="text-field" value={cropMargins} onChange={e=>setCropMargins(e.target.value)}/></>}
                {toolId === "scan-to-pdf" && <label className="check-option"><input type="checkbox" checked={scanGrayscale} onChange={e=>setScanGrayscale(e.target.checked)}/><span>Convert scan to grayscale</span></label>}
                {toolId === "pdf-forms" && formFields.map(field=><label className="field-group" key={field.name}><span className="field-label">{field.name} ({field.type})</span><input className="text-field" value={formValues[field.name] ?? field.value} onChange={e=>setFormValues(v=>({...v,[field.name]:e.target.value}))}/></label>)}
              </div>}
              {error && <div className="form-message error-message" role="alert">{error}</div>}
              {progress && <div className={output ? "form-message success-message" : "form-message progress-message"} role="status">{output ? <CheckCircle2 size={17} /> : <span className={busy ? "processing-pulse" : "processing-dot"} />}<span>{progress}</span></div>}
              {output && <button type="button" className="button button-download" onClick={download}><CheckCircle2 size={18} /> Download {output.filename} <ArrowDown size={16} /></button>}
              <button type="button" className="button button-primary process-button" disabled={busy || (toolId !== "web-to-pdf" && !files.length) || (toolId === "merge" && files.length < 2) || (toolId === "compare-pdf" && files.length !== 2) || (toolId === "web-to-pdf" && !serverUrl)} onClick={run}>
                {busy ? <><span className="button-spinner" /> Working on it…</> : <>{isServerTool ? toolId === "pdf-forms" ? formAction === "list" ? "Find form fields" : "Fill form and download" : toolId === "web-to-pdf" ? "Create PDF" : "Process and download" : toolId === "pdf-to-text" ? "Extract text" : toolId === "pdf-metadata" ? "Save metadata" : toolId === "duplicate-pages" ? "Duplicate pages" : toolId === "merge" ? "Merge PDFs" : toolId === "split" ? "Make page files" : toolId === "rotate" ? "Rotate pages" : toolId === "remove-pages" ? "Remove pages" : toolId === "reorder-pages" ? "Reorder pages" : toolId === "page-numbers" ? "Add page numbers" : toolId === "watermark" ? "Add watermark" : toolId === "images-to-pdf" ? "Create PDF" : toolId === "compress" ? "Compress PDF" : "Export page images"}<ArrowUpRight size={17} /></>}
              </button>
              <p className="local-note"><LockKeyhole size={13} /> {isServerTool ? "Uploaded files are processed temporarily and removed when the request ends." : "Processing happens in your browser. No upload, no account."}</p>
            </>
          )}
        </div>
      </section>
    </div>
  );
}

export default App;
