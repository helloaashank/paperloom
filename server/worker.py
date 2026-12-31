#!/usr/bin/env python3
"""Bounded Paperloom document worker. Protocol: one JSON request in, one JSON response out."""
from __future__ import annotations

import difflib
import ipaddress
import json
import mimetypes
import os
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
import zipfile
from pathlib import Path
from typing import Any

MAX_TOTAL = 50 * 1024 * 1024
MAX_FILE = 50 * 1024 * 1024
MAX_PAGES = 500
MAX_OUTPUT = 200 * 1024 * 1024
COMMAND_TIMEOUT = 120

class UserError(Exception):
    pass


def fail(message: str):
    raise UserError(message)


def validate_request(req: Any):
    if not isinstance(req, dict): fail("Request must be a JSON object.")
    tool = req.get("tool")
    if not isinstance(tool, str) or not re.fullmatch(r"[a-zA-Z0-9_-]{1,80}", tool): fail("A valid tool name is required.")
    paths = req.get("files")
    if not isinstance(paths, list) or len(paths) > 20: fail("Files must be an array containing at most 20 inputs.")
    files, total = [], 0
    for raw in paths:
        if not isinstance(raw, str) or not os.path.isabs(raw): fail("Each input must be an absolute file path.")
        p = Path(raw)
        try:
            if p.is_symlink() or not p.is_file(): fail("An input is not a regular file.")
            resolved = p.resolve(strict=True)
            size = resolved.stat().st_size
        except OSError: fail("An input file is unavailable.")
        if size > MAX_FILE: fail("An input exceeds the 50 MiB size limit.")
        total += size
        files.append(resolved)
    if total > MAX_TOTAL: fail("Combined input size exceeds the 50 MiB limit.")
    opts = req.get("options", {})
    if not isinstance(opts, dict): fail("Options must be an object.")
    rawout = req.get("output_dir")
    if not isinstance(rawout, str) or not os.path.isabs(rawout): fail("An absolute output directory is required.")
    out = Path(rawout)
    try:
        if out.is_symlink() or not out.is_dir(): fail("Output directory must be an existing directory.")
        out = out.resolve(strict=True)
    except OSError: fail("Output directory is unavailable.")
    return tool.lower().replace("_", "-"), files, opts, out


def output(out: Path, name: str, data: bytes | None = None, writer=None, ext: str | None = None):
    safe = re.sub(r"[^A-Za-z0-9._-]+", "-", name).strip(".-")[:100] or "result"
    if ext and not safe.lower().endswith(ext): safe += ext
    path = out / f"{uuid.uuid4().hex}-{safe}"
    if path.parent != out: fail("Unsafe output filename.")
    try:
        if writer: writer(path)
        else: path.write_bytes(data or b"")
        if not path.is_file() or path.stat().st_size > MAX_OUTPUT:
            path.unlink(missing_ok=True); fail("Generated output exceeds the allowed size.")
    except UserError: raise
    except Exception:
        path.unlink(missing_ok=True)
        raise
    return {"path": str(path), "filename": safe, "contentType": mimetypes.guess_type(safe)[0] or "application/octet-stream"}


def pdfs(files, count=1):
    if len(files) != count: fail(f"This operation requires exactly {count} input file(s).")
    if any(p.suffix.lower() != ".pdf" for p in files): fail("Input must be a PDF file.")


def opt_text(opts, key, default="", limit=1000, required=False):
    v = opts.get(key, default)
    if not isinstance(v, str) or len(v) > limit or (required and not v.strip()): fail(f"Option '{key}' must be text of at most {limit} characters.")
    return v


def run(cmd, timeout=COMMAND_TIMEOUT):
    try:
        p = subprocess.run(cmd, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                           timeout=timeout, check=False, shell=False, close_fds=True)
    except FileNotFoundError: fail(f"Required executable is unavailable: {cmd[0]}.")
    except subprocess.TimeoutExpired: fail("Document processing timed out.")
    if p.returncode:
        detail = p.stderr.decode("utf-8", "replace")[:300].strip()
        fail("Document processing failed" + (f": {detail}" if detail else "."))
    return p


def import_pdf():
    try: import pymupdf; return pymupdf
    except ImportError: fail("PyMuPDF is not installed on this worker.")


def pdf_doc(path: Path, password=""):
    fitz = import_pdf()
    try: doc = fitz.open(path)
    except Exception: fail("Could not read the PDF.")
    if not doc.is_pdf or doc.page_count > MAX_PAGES:
        doc.close(); fail("PDF is invalid or exceeds the 500-page limit.")
    if doc.is_encrypted and not doc.authenticate(password):
        doc.close(); fail("PDF password is missing or incorrect.")
    return doc


def office_to_pdf(files, opts, out):
    if len(files) != 1: fail("Office-to-PDF requires exactly one input file.")
    allowed = {".doc", ".docx", ".odt", ".rtf", ".ppt", ".pptx", ".odp", ".xls", ".xlsx", ".ods", ".csv"}
    if files[0].suffix.lower() not in allowed: fail("Unsupported Office document type.")
    with tempfile.TemporaryDirectory(prefix="paperloom-lo-") as td:
        run(["libreoffice", "-env:UserInstallation=file://" + td + "/profile", "--headless", "--convert-to", "pdf", "--outdir", td, str(files[0])])
        generated = Path(td) / (files[0].stem + ".pdf")
        if not generated.is_file(): fail("LibreOffice did not produce a PDF.")
        return output(out, files[0].stem + ".pdf", generated.read_bytes())


def pdf_to_word(files, opts, out):
    pdfs(files)
    try: from pdf2docx import Converter
    except ImportError: fail("pdf2docx is not installed on this worker.")
    def write(dst):
        cv = Converter(str(files[0]))
        try: cv.convert(str(dst), start=0, end=MAX_PAGES)
        finally: cv.close()
    return output(out, files[0].stem + ".docx", writer=write, ext=".docx")


def pdf_to_ppt(files, opts, out):
    pdfs(files)
    try: from pptx import Presentation
    except ImportError: fail("python-pptx is not installed on this worker.")
    doc = pdf_doc(files[0]); prs = Presentation()
    for page in doc:
        if len(prs.slides) >= MAX_PAGES: break
        slide = prs.slides.add_slide(prs.slide_layouts[6])
        text = page.get_text().strip()[:30000]
        if text:
            box = slide.shapes.add_textbox(457200, 457200, prs.slide_width-914400, prs.slide_height-914400)
            box.text_frame.text = text
    doc.close()
    return output(out, files[0].stem + ".pptx", writer=lambda p: prs.save(str(p)), ext=".pptx")


def pdf_to_xlsx(files, opts, out):
    pdfs(files)
    try: from openpyxl import Workbook
    except ImportError: fail("openpyxl is not installed on this worker.")
    doc = pdf_doc(files[0]); wb = Workbook(); ws = wb.active; ws.title = "PDF text"
    ws.append(["Page", "Text"])
    for i, page in enumerate(doc, 1): ws.append([i, page.get_text()[:30000]])
    doc.close()
    return output(out, files[0].stem + ".xlsx", writer=lambda p: wb.save(p), ext=".xlsx")


def ocr_pdf(files, opts, out, advanced=False):
    pdfs(files)
    dest = out / (uuid.uuid4().hex + "-ocr.pdf")
    cmd = ["ocrmypdf", "--skip-text"]
    if advanced: cmd += ["--deskew", "--rotate-pages", "--clean"]
    cmd += [str(files[0]), str(dest)]
    try: run(cmd, 300)
    except Exception: dest.unlink(missing_ok=True); raise
    if not dest.is_file(): fail("OCR did not produce a PDF.")
    return {"path": str(dest), "filename": "ocr.pdf", "contentType": "application/pdf"}


def pdf_to_jpg(files, opts, out):
    pdfs(files); fitz = import_pdf(); doc = pdf_doc(files[0])
    dpi = opts.get("dpi", 150)
    if isinstance(dpi, bool) or not isinstance(dpi, int) or not 50 <= dpi <= 300: fail("DPI must be an integer from 50 to 300.")
    scale = dpi / 72
    dest = out / (uuid.uuid4().hex + "-pages.zip")
    try:
        with zipfile.ZipFile(dest, "w", compression=zipfile.ZIP_DEFLATED) as z:
            for i, page in enumerate(doc, 1): z.writestr(f"page-{i:03}.jpg", page.get_pixmap(matrix=fitz.Matrix(scale,scale), alpha=False).tobytes("jpg"))
    finally: doc.close()
    return {"path": str(dest), "filename": "pages.zip", "contentType": "application/zip"}


def protect(files, opts, out, unlock=False):
    pdfs(files)
    password = opt_text(opts, "password", "", 256, required=not unlock)
    doc = pdf_doc(files[0], password if unlock else "")
    if unlock and not doc.is_encrypted: fail("This PDF is not password-protected.")
    if not unlock and not password: fail("A password is required.")
    def write(p):
        if unlock: doc.save(p, encryption=0, garbage=4, deflate=True)
        else:
            try: doc.save(p, encryption=import_pdf().PDF_ENCRYPT_AES_256, owner_pw=opt_text(opts,"owner_password",password,256), user_pw=password, permissions=int(opts.get("permissions", -1)), garbage=4, deflate=True)
            except (TypeError, ValueError): fail("Invalid PDF permissions option.")
        doc.close()
    return output(out, files[0].stem + ("-unlocked.pdf" if unlock else "-protected.pdf"), writer=write, ext=".pdf")


def pdfa(files, opts, out):
    pdfs(files)
    # Require an explicitly configured valid ICC profile; do not synthesize a false PDF/A claim.
    profile = opts.get("icc_profile") or os.environ.get("PAPERLOOM_ICC_PROFILE")
    if not isinstance(profile, str) or not os.path.isabs(profile) or not os.path.isfile(profile): fail("PDF/A conversion requires a configured ICC profile (options.icc_profile or PAPERLOOM_ICC_PROFILE).")
    dest = out / (uuid.uuid4().hex + "-pdfa.pdf")
    cmd = ["gs", "-dBATCH", "-dNOPAUSE", "-dSAFER", "-sDEVICE=pdfwrite", "-dPDFA=2", "-dPDFACompatibilityPolicy=1", "-sColorConversionStrategy=RGB", "-sOutputICCProfile="+profile, "-sOutputFile="+str(dest), str(files[0])]
    try: run(cmd, 180)
    except Exception: dest.unlink(missing_ok=True); raise
    return {"path": str(dest), "filename": "converted-pdfa.pdf", "contentType": "application/pdf"}


def repair(files, opts, out):
    pdfs(files); fitz = import_pdf()
    try:
        d=fitz.open(files[0]);
        if d.is_encrypted: fail("Password-protected PDFs cannot be repaired without the password.")
        if d.page_count > MAX_PAGES: fail("PDF exceeds the 500-page limit.")
        return output(out, files[0].stem+"-repaired.pdf", writer=lambda p: d.save(p, garbage=4, deflate=True, clean=True), ext=".pdf")
    except UserError: raise
    except Exception: fail("PDF repair failed; the file may be severely damaged.")


def public_url(url):
    try:
        u=urllib.parse.urlsplit(url)
        if u.scheme not in ("http","https") or not u.hostname or u.username or u.password: return False
        port=u.port
        addresses=socket.getaddrinfo(u.hostname, port or (443 if u.scheme=="https" else 80), type=socket.SOCK_STREAM)
        return bool(addresses) and all((lambda ip: ip.is_global)(ipaddress.ip_address(a[4][0].split("%",1)[0])) for a in addresses)
    except Exception: return False


def restricted_fetch(url, timeout=15):
    current=url
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, req, fp, code, msg, headers, newurl):
            return None
    opener=urllib.request.build_opener(NoRedirect)
    for _ in range(6):
        if not public_url(current): raise ValueError("Blocked non-public URL or redirect")
        req=urllib.request.Request(current, headers={"User-Agent":"Paperloom-PDF/1.0"})
        try: resp=opener.open(req, timeout=timeout)
        except urllib.error.HTTPError as e: resp=e
        if resp.status in (301,302,303,307,308):
            loc=resp.headers.get("Location"); resp.close()
            if not loc: raise ValueError("Invalid redirect")
            current=urllib.parse.urljoin(current,loc); continue
        length=resp.headers.get("Content-Length")
        if length and int(length)>10*1024*1024: resp.close(); raise ValueError("Resource too large")
        data=resp.read(10*1024*1024+1); mime=resp.headers.get_content_type(); resp.close()
        if len(data)>10*1024*1024: raise ValueError("Resource too large")
        return {"string":data,"mime_type":mime,"redirected_url":current}
    raise ValueError("Too many redirects")


def web_to_pdf(files, opts, out):
    if files: fail("Web-to-PDF does not accept uploaded files.")
    url=opt_text(opts,"url","",2048,True)
    if not public_url(url): fail("URL must resolve only to public HTTP or HTTPS addresses.")
    try: from weasyprint import HTML
    except ImportError: fail("WeasyPrint is not installed on this worker.")
    dest=out/(uuid.uuid4().hex+"-web.pdf")
    try: HTML(url=url, url_fetcher=restricted_fetch).write_pdf(str(dest))
    except Exception: dest.unlink(missing_ok=True); fail("Could not safely load or convert that web page.")
    return {"path":str(dest),"filename":"web-page.pdf","contentType":"application/pdf"}


def edit_pdf(files, opts, out, signature=False):
    pdfs(files); doc=pdf_doc(files[0]); fitz=import_pdf()
    text=opt_text(opts,"text","",500,True)
    page_num=opts.get("page",1); x=opts.get("x",72); y=opts.get("y",72)
    if any(isinstance(v,bool) or not isinstance(v,(int,float)) or not 0<=v<=100000 for v in (page_num,x,y)) or int(page_num)<1 or int(page_num)>doc.page_count: fail("Page and overlay coordinates are invalid.")
    page=doc[int(page_num)-1]
    color=opts.get("color",[0,0,0])
    if not isinstance(color,list) or len(color)!=3 or any(isinstance(v,bool) or not isinstance(v,(int,float)) or not 0<=v<=1 for v in color): fail("Color must be three numeric RGB values from 0 to 1.")
    if signature:
        text="/"+text+"/" # conspicuously visible typed signature, not a certificate
    shape=opts.get("shape")
    if shape is not None:
        if shape not in ("rect","line"): fail("Shape must be 'rect' or 'line'.")
        x2=opts.get("x2",x+100); y2=opts.get("y2",y+40)
        if any(isinstance(v,bool) or not isinstance(v,(int,float)) or not 0<=v<=100000 for v in (x2,y2)): fail("Shape coordinates are invalid.")
        if shape=="rect": page.draw_rect(fitz.Rect(x,y,x2,y2), color=color, width=1)
        else: page.draw_line(fitz.Point(x,y),fitz.Point(x2,y2),color=color,width=1)
    else: page.insert_text((x,y),text,fontsize=opts.get("font_size",12),color=color)
    suffix="-typed-signature.pdf" if signature else "-edited.pdf"
    return output(out,files[0].stem+suffix,writer=lambda p: doc.save(p,garbage=4,deflate=True),ext=".pdf")


def scan_pdf(files, opts, out):
    if not files or any(p.suffix.lower() not in (".png",".jpg",".jpeg",".tif",".tiff",".bmp",".webp") for p in files): fail("Scan-to-PDF requires one or more supported image uploads.")
    try: from PIL import Image, ImageEnhance, ImageOps
    except ImportError: fail("Pillow is not installed on this worker.")
    gray=opts.get("grayscale",False); contrast=opts.get("contrast",1.0)
    if not isinstance(gray,bool) or isinstance(contrast,bool) or not isinstance(contrast,(int,float)) or not 0.25<=contrast<=3: fail("grayscale must be boolean and contrast must be from 0.25 to 3.")
    images=[]
    for f in files:
        try:
            im=Image.open(f); im.load()
            if im.width*im.height>40_000_000: fail("An image exceeds the 40-megapixel limit.")
            im=ImageOps.exif_transpose(im).convert("RGB")
            if gray: im=ImageOps.grayscale(im).convert("RGB")
            if contrast!=1: im=ImageEnhance.Contrast(im).enhance(contrast)
            images.append(im)
        except UserError: raise
        except Exception: fail("An uploaded image could not be decoded.")
    data=images[0]; dest=out/(uuid.uuid4().hex+"-scan.pdf")
    data.save(dest,"PDF",save_all=True,append_images=images[1:])
    return {"path":str(dest),"filename":"scan.pdf","contentType":"application/pdf"}


def redact(files, opts, out, smart=False):
    pdfs(files); doc=pdf_doc(files[0]); fitz=import_pdf()
    if smart:
        action=opts.get("action","apply")
        if action not in ("apply","preview"): fail("Smart redaction action must be 'preview' or 'apply'.")
        preview=action=="preview"
        patterns=[r"\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b",r"\b(?:\+?\d[\d .()/-]{7,}\d)\b",r"\b(?:\d[ -]*?){13,19}\b"]
        matches=[]
        seen=set()
        for page_index, page in enumerate(doc, 1):
            text=page.get_text()
            for pattern in patterns:
                for m in re.finditer(pattern,text,re.I):
                    for r in page.search_for(m.group()):
                        key=(page_index, round(r.x0,1), round(r.y0,1), round(r.x1,1), round(r.y1,1))
                        if key in seen: continue
                        seen.add(key)
                        if preview:
                            if len(matches) >= 500: fail("Smart redaction found more than 500 matches. Use manual redaction for this document.")
                            matches.append({"page": page_index, "text": m.group()[:200], "rect": [round(r.x0,2), round(r.y0,2), round(r.x1,2), round(r.y1,2)]})
                        else:
                            page.add_redact_annot(r,fill=(0,0,0))
            if not preview: page.apply_redactions()
        if preview:
            doc.close()
            return {"matches": matches, "message": f"Found {len(matches)} possible match(es). Review them before redacting."}
    else:
        items=opts.get("redactions")
        if not isinstance(items,list) or not 1<=len(items)<=1000: fail("redactions must be an array of 1 to 1000 selections.")
        for item in items:
            if not isinstance(item,dict): fail("Each redaction must specify page and rectangle.")
            pg=item.get("page"); rect=item.get("rect")
            if isinstance(pg,bool) or not isinstance(pg,int) or not 1<=pg<=doc.page_count or not isinstance(rect,list) or len(rect)!=4 or any(isinstance(x,bool) or not isinstance(x,(int,float)) for x in rect): fail("A redaction page or rectangle is invalid.")
            page=doc[pg-1]; r=fitz.Rect(*rect)
            if r.is_empty or not page.rect.contains(r): fail("A redaction rectangle is outside the page.")
            page.add_redact_annot(r,fill=(0,0,0))
        for page in doc: page.apply_redactions()
    return output(out,files[0].stem+"-redacted.pdf",writer=lambda p: doc.save(p,garbage=4,deflate=True),ext=".pdf")


def compare(files, opts, out):
    pdfs(files,2); a=pdf_doc(files[0]); b=pdf_doc(files[1])
    ta="\n".join(f"[Page {i+1}]\n{p.get_text()}" for i,p in enumerate(a)); tb="\n".join(f"[Page {i+1}]\n{p.get_text()}" for i,p in enumerate(b)); a.close(); b.close()
    diff="\n".join(difflib.unified_diff(ta.splitlines(),tb.splitlines(),fromfile=files[0].name,tofile=files[1].name,lineterm=""))
    return output(out,"comparison.txt",diff.encode())


def forms(files, opts, out):
    pdfs(files)
    action=opts.get("action")
    if action=="list":
        doc=pdf_doc(files[0]); fields=[]
        for page in doc:
            widgets=page.widgets()
            if widgets:
                for w in widgets: fields.append({"name":w.field_name or "","type":str(w.field_type_string or "unknown"),"value":str(w.field_value or "")[:10000]})
        doc.close(); return {"fields":fields,"message":f"Found {len(fields)} form field(s)."}
    if action!="fill": fail("Forms action must be 'list' or 'fill'.")
    values=opts.get("values")
    if not isinstance(values,dict) or len(values)>1000 or any(not isinstance(k,str) or len(k)>500 or not isinstance(v,(str,bool,int,float)) for k,v in values.items()): fail("Form values must be an object of field names and scalar values.")
    doc=pdf_doc(files[0]); found=set()
    for page in doc:
        widgets=page.widgets()
        if widgets:
            for w in widgets:
                if w.field_name in values:
                    val=values[w.field_name]
                    try: w.field_value=str(val).lower() if isinstance(val,bool) else str(val); w.update()
                    except Exception: fail(f"Could not fill form field '{w.field_name}'.")
                    found.add(w.field_name)
    missing=set(values)-found
    if missing: fail("Unknown form field(s): "+", ".join(sorted(missing)[:10]))
    return output(out,files[0].stem+"-filled.pdf",writer=lambda p: doc.save(p,garbage=4,deflate=True),ext=".pdf")


def crop(files, opts, out):
    pdfs(files); doc=pdf_doc(files[0]); margins=opts.get("margins",[0,0,0,0])
    if not isinstance(margins,list) or len(margins)!=4 or any(isinstance(x,bool) or not isinstance(x,(int,float)) or not 0<=x<=10000 for x in margins): fail("margins must be [left, top, right, bottom] values from 0 to 10000 points.")
    l,t,r,b=margins
    for page in doc:
        rect=page.rect; box=fitz_rect(rect.x0+l,rect.y0+t,rect.x1-r,rect.y1-b)
        if box[2]<=box[0] or box[3]<=box[1]: fail("Margins would crop away the entire page.")
        page.set_cropbox(import_pdf().Rect(*box))
    return output(out,files[0].stem+"-cropped.pdf",writer=lambda p: doc.save(p,garbage=4,deflate=True),ext=".pdf")


def fitz_rect(a,b,c,d): return [a,b,c,d]


def markdown(files, opts, out):
    pdfs(files); doc=pdf_doc(files[0]); parts=[]
    for i,p in enumerate(doc,1): parts.append(f"## Page {i}\n\n{p.get_text().strip()}\n")
    doc.close(); return output(out,files[0].stem+".md",("\n".join(parts)).encode())


def smart_split(files, opts, out):
    pdfs(files); doc=pdf_doc(files[0]); fitz=import_pdf(); groups=[]; current=[]
    threshold=opts.get("blank_text_chars",5)
    if isinstance(threshold,bool) or not isinstance(threshold,int) or not 0<=threshold<=100: fail("blank_text_chars must be an integer from 0 to 100.")
    for i,p in enumerate(doc):
        text=p.get_text().strip()
        # Blank/separator means little text and no substantial non-white image coverage.
        blank=len(text)<=threshold and (not p.get_images() or sum((fitz.Rect(p.get_image_rects(x)[0]).get_area() if p.get_image_rects(x) else 0) for x in p.get_images()) < p.rect.get_area()*0.5)
        if blank:
            if current: groups.append(current); current=[]
        else: current.append(i)
    if current: groups.append(current)
    if not groups: fail("No non-blank pages were found to split.")
    dest=out/(uuid.uuid4().hex+"-split.zip")
    with zipfile.ZipFile(dest,"w",zipfile.ZIP_DEFLATED) as z:
        for i,g in enumerate(groups,1):
            part=fitz.open()
            for p in g: part.insert_pdf(doc,from_page=p,to_page=p)
            z.writestr(f"part-{i:03}.pdf",part.tobytes(garbage=4,deflate=True)); part.close()
    return {"path":str(dest),"filename":"split-parts.zip","contentType":"application/zip","message":f"Split into {len(groups)} PDF file(s) at blank pages."}


def dispatch(tool, files, opts, out):
    aliases={"ocr-pdf":"ocr-pdf","ocr-advanced":"ocr-advanced","unlock-pdf":"unlock-pdf","protect-pdf":"protect-pdf","pdf-to-pdfa":"pdf-to-pdfa","pdf-to-pdf-a":"pdf-to-pdfa","typed-signature":"typed-signature","sign-pdf":"typed-signature","smart-redact":"smart-redact","pdf-forms":"pdf-forms","forms":"pdf-forms","crop-pdf":"crop-pdf","pdf-to-markdown":"pdf-to-markdown","smart-split":"smart-split","repair-pdf":"repair-pdf","web-to-pdf":"web-to-pdf","edit-pdf":"edit-pdf","scan-to-pdf":"scan-to-pdf","compare-pdf":"compare-pdf","compare-pdfs":"compare-pdf","pdf-to-jpg":"pdf-to-jpg","pdf-to-word":"pdf-to-word","pdf-to-powerpoint":"pdf-to-powerpoint","pdf-to-excel":"pdf-to-excel","office-to-pdf":"office-to-pdf","redact-pdf":"redact-pdf"}
    t=aliases.get(tool,tool)
    if t=="office-to-pdf": return office_to_pdf(files,opts,out)
    if t=="pdf-to-word": return pdf_to_word(files,opts,out)
    if t=="pdf-to-powerpoint": return pdf_to_ppt(files,opts,out)
    if t=="pdf-to-excel": return pdf_to_xlsx(files,opts,out)
    if t=="ocr-pdf": return ocr_pdf(files,opts,out)
    if t=="ocr-advanced": return ocr_pdf(files,opts,out,True)
    if t=="pdf-to-jpg": return pdf_to_jpg(files,opts,out)
    if t=="unlock-pdf": return protect(files,opts,out,True)
    if t=="protect-pdf": return protect(files,opts,out)
    if t=="pdf-to-pdfa": return pdfa(files,opts,out)
    if t=="repair-pdf": return repair(files,opts,out)
    if t=="web-to-pdf": return web_to_pdf(files,opts,out)
    if t=="edit-pdf": return edit_pdf(files,opts,out)
    if t=="typed-signature": return edit_pdf(files,opts,out,True)
    if t=="scan-to-pdf": return scan_pdf(files,opts,out)
    if t=="redact-pdf": return redact(files,opts,out)
    if t=="smart-redact": return redact(files,opts,out,True)
    if t=="compare-pdf": return compare(files,opts,out)
    if t=="pdf-forms": return forms(files,opts,out)
    if t=="crop-pdf": return crop(files,opts,out)
    if t=="pdf-to-markdown": return markdown(files,opts,out)
    if t=="smart-split": return smart_split(files,opts,out)
    fail("Unsupported document operation.")


def capabilities():
    import importlib.util
    programs=["libreoffice","ocrmypdf","tesseract","gs","qpdf"]
    modules={"pymupdf":"fitz","pdf2docx":"pdf2docx","python-pptx":"pptx","openpyxl":"openpyxl","Pillow":"PIL","weasyprint":"weasyprint"}
    icc=os.environ.get("PAPERLOOM_ICC_PROFILE","")
    return {"ok":True,"python":sys.version.split()[0],"executables":{name: bool(shutil.which(name)) for name in programs},"modules":{name: importlib.util.find_spec(mod) is not None for name,mod in modules.items()},"iccProfile":bool(icc and os.path.isfile(icc))}


def main():
    if "--check" in sys.argv[1:]:
        sys.stdout.write(json.dumps(capabilities(),separators=(",",":"))+"\n")
        return
    try:
        raw=sys.stdin.buffer.read(MAX_TOTAL+1024*1024+1)
        if len(raw)>MAX_TOTAL+1024*1024: fail("Request JSON exceeds the allowed size.")
        try: req=json.loads(raw)
        except Exception: fail("Input must be one valid JSON object.")
        tool,files,opts,out=validate_request(req)
        result=dispatch(tool,files,opts,out)
        if "fields" in result:
            result.setdefault("message","Form fields listed.")
        else:
            result.setdefault("message",f"{tool.replace('-', ' ').capitalize()} completed successfully.")
        sys.stdout.write(json.dumps(result,separators=(",",":"),ensure_ascii=False)+"\n")
    except UserError as e:
        sys.stdout.write(json.dumps({"error":str(e)},separators=(",",":"))+"\n"); sys.exit(1)
    except Exception:
        sys.stdout.write(json.dumps({"error":"Document processing failed due to an unexpected input or processing error."},separators=(",",":"))+"\n"); sys.exit(1)

if __name__ == "__main__": main()
