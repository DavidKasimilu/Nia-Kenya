// In-page CV viewer for admins and employers. Nothing is saved to the device unless the download icon is pressed.
(() => {
  const PDFJS = "https://cdn.jsdelivr.net/npm/pdfjs-dist@6.2.108/legacy/build/";
  const svg = (d) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICON_DL = svg('<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>'), ICON_X = svg('<path d="M6 6l12 12M18 6L6 18"/>');
  const ICON_PREV = svg('<path d="M15 5l-7 7 7 7"/>'), ICON_NEXT = svg('<path d="M9 5l7 7-7 7"/>');
  const css = document.createElement("style");
  css.textContent = `.cvv{position:fixed;inset:0;z-index:400;background:rgba(0,0,0,.65);display:flex;align-items:center;justify-content:center;padding:1.5rem}
.cvv-box{background:#fff;width:min(880px,100%);height:100%;border-radius:16px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,.35)}
.cvv-head{display:flex;align-items:center;gap:.5rem;padding:.6rem .7rem .6rem 1.1rem;border-bottom:1px solid #e4e4e7}
.cvv-head h2{flex:1;min-width:0;font-size:1.05rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.cvv-head h2 small{display:block;font-size:.75rem;font-weight:500;color:#71717a}
.cvv-btn{width:44px;height:44px;flex:none;display:grid;place-items:center;border:1px solid #e4e4e7;border-radius:10px;background:#fff;color:#000;cursor:pointer}.cvv-btn:hover{border-color:#000}.cvv-btn:disabled{opacity:.4;cursor:default}
.cvv-body{flex:1;overflow:auto;background:#f4f4f5;padding:1rem;overscroll-behavior:contain}
.cvv-body canvas{display:block;width:100%;height:auto;margin:0 auto .8rem;background:#fff;box-shadow:0 2px 10px rgba(0,0,0,.12)}
.cvv-doc{background:#fff;max-width:760px;margin:0 auto;padding:2rem 1.5rem;line-height:1.6;overflow-wrap:anywhere;box-shadow:0 2px 10px rgba(0,0,0,.12)}.cvv-doc p{margin:0 0 .5rem;white-space:pre-wrap}.cvv-doc h3{margin:1rem 0 .4rem}.cvv-doc table{border-collapse:collapse;width:100%;margin-bottom:.8rem}.cvv-doc td{border:1px solid #e4e4e7;padding:.35rem .5rem;vertical-align:top}
.cvv-note{text-align:center;color:#52525b;font-size:.88rem;padding:.4rem 0 .8rem}
@media (max-width:640px){.cvv{padding:0}.cvv-box{border-radius:0}.cvv-body{padding:.5rem}.cvv-doc{padding:1.25rem 1rem}}`;
  document.head.appendChild(css);

  const note = (host, text) => { const p = document.createElement("p"); p.className = "cvv-note"; p.textContent = text; host.appendChild(p); };

  // What the file really is, judged by its first bytes rather than its name.
  async function kindOf(blob) {
    const b = new Uint8Array(await blob.slice(0, 4).arrayBuffer()), h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
    return h === "25504446" ? "pdf" : h === "504b0304" ? "docx" : h === "d0cf11e0" ? "doc" : "other";
  }

  async function showPdf(blob, host, alive) {
    const lib = await import(PDFJS + "pdf.min.mjs");
    lib.GlobalWorkerOptions.workerSrc = PDFJS + "pdf.worker.min.mjs";
    const task = lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), isEvalSupported: false });
    const pdf = await task.promise;
    host.textContent = "";
    for (let n = 1; n <= Math.min(pdf.numPages, 15) && alive(); n++) {
      const page = await pdf.getPage(n), base = page.getViewport({ scale: 1 });
      const width = Math.min(host.clientWidth || 800, 900), vp = page.getViewport({ scale: (width / base.width) * Math.min(window.devicePixelRatio || 1, 2) });
      const c = document.createElement("canvas"); c.width = vp.width; c.height = vp.height; c.style.maxWidth = width + "px";
      c.setAttribute("aria-label", `CV page ${n} of ${pdf.numPages}`); host.appendChild(c);
      await page.render({ canvas: c, canvasContext: c.getContext("2d"), viewport: vp }).promise;
    }
    if (pdf.numPages > 15) note(host, "Only the first 15 pages are shown. Download the file to see the rest.");
    task.destroy();
  }

  // Word (.docx) is a zip archive. Read the main document and rebuild its text, headings and tables.
  async function unzipEntry(blob, wanted) {
    const buf = await blob.arrayBuffer(), v = new DataView(buf);
    let end = buf.byteLength - 22; while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw new Error("Not a zip file");
    let at = v.getUint32(end + 16, true);
    for (let i = 0, total = v.getUint16(end + 10, true); i < total; i++) {
      const method = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), nameLen = v.getUint16(at + 28, true), local = v.getUint32(at + 42, true);
      if (new TextDecoder().decode(new Uint8Array(buf, at + 46, nameLen)) === wanted) {
        const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true), data = blob.slice(start, start + size);
        if (method === 0) return data.text();
        return new Response(data.stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
      }
      at += 46 + nameLen + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
    }
    throw new Error("Document text not found");
  }
  async function showDocx(blob, host) {
    const xml = new DOMParser().parseFromString(await unzipEntry(blob, "word/document.xml"), "application/xml");
    const kids = (el, name) => [...el.children].filter((c) => c.localName === name);
    const text = (p) => [...p.getElementsByTagName("*")].map((n) => (n.localName === "t" ? n.textContent : n.localName === "tab" && n.parentNode.localName === "r" ? "\t" : n.localName === "br" ? "\n" : "")).join("");
    const para = (p) => {
      const style = p.getElementsByTagName("w:pStyle")[0]?.getAttribute("w:val") || "", list = p.getElementsByTagName("w:numPr").length;
      const el = document.createElement(/^(Heading|Title)/i.test(style) ? "h3" : "p"); el.textContent = (list ? "• " : "") + text(p); return el;
    };
    const walk = (from, into) => [...from.children].forEach((n) => {
      if (n.localName === "p") into.appendChild(para(n));
      else if (n.localName === "tbl") {
        const t = document.createElement("table");
        kids(n, "tr").forEach((tr) => { const row = t.insertRow(); kids(tr, "tc").forEach((tc) => walk(tc, row.insertCell())); });
        into.appendChild(t);
      } else if (n.localName === "sdt" || n.localName === "sdtContent") walk(n, into);
    });
    const doc = document.createElement("div"); doc.className = "cvv-doc"; walk(xml.getElementsByTagName("w:body")[0], doc);
    host.textContent = ""; note(host, "Simplified preview of a Word file. Download it to see the original layout."); host.appendChild(doc);
  }

  let closeCurrent = null;
  window.NiaCV = {
    // onPrev, onNext and position are optional: they let a reviewer move between applicants.
    open({ sb, path, name, onPrev, onNext, position }) {
      closeCurrent?.();
      const opener = document.activeElement, el = document.createElement("div"); el.className = "cvv";
      el.innerHTML = `<div class="cvv-box" role="dialog" aria-modal="true" aria-labelledby="cvvName"><div class="cvv-head"><h2 id="cvvName"><span></span><small>Curriculum vitae${position ? " · " + position : ""}</small></h2>${onPrev || onNext ? `<button type="button" class="cvv-btn" data-prev aria-label="Previous applicant" title="Previous applicant">${ICON_PREV}</button><button type="button" class="cvv-btn" data-next aria-label="Next applicant" title="Next applicant">${ICON_NEXT}</button>` : ""}<button type="button" class="cvv-btn" data-dl aria-label="Download CV" title="Download CV" disabled>${ICON_DL}</button><button type="button" class="cvv-btn" data-x aria-label="Close" title="Close">${ICON_X}</button></div><div class="cvv-body" tabindex="0"><p class="cvv-note">Loading CV…</p></div></div>`;
      el.querySelector("h2 span").textContent = name;
      document.body.appendChild(el);
      const body = el.querySelector(".cvv-body"), dl = el.querySelector("[data-dl]"), x = el.querySelector("[data-x]");
      let open = true;
      const prev = el.querySelector("[data-prev]"), next = el.querySelector("[data-next]");
      if (prev) { prev.disabled = !onPrev; next.disabled = !onNext; prev.onclick = () => onPrev?.(); next.onclick = () => onNext?.(); }
      // Capture phase, so Escape closes the viewer and leaves the applicant window behind it open.
      const keys = (e) => {
        if (e.key === "Escape") { e.stopPropagation(); close(); }
        if (e.key === "ArrowLeft" && onPrev) { e.preventDefault(); onPrev(); }
        if (e.key === "ArrowRight" && onNext) { e.preventDefault(); onNext(); }
        if (e.key === "Tab") { const f = [dl, prev, next, x, body].filter(Boolean).filter((n) => !n.disabled), i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus(); }
      };
      function close() { open = false; el.remove(); document.removeEventListener("keydown", keys, true); closeCurrent = null; opener?.focus?.(); }
      closeCurrent = close;
      document.addEventListener("keydown", keys, true);
      el.onclick = (e) => { e.stopPropagation(); if (e.target === el) close(); };
      x.onclick = close; x.focus();

      (async () => {
        const { data: blob, error } = path ? await sb.storage.from("resumes").download(path) : { error: true };
        if (!open) return;
        if (error || !blob) { body.textContent = ""; return note(body, "Could not open this CV. Close this window and try again."); }
        const kind = await kindOf(blob), ext = kind === "other" ? (path.split(".").pop() || "bin").toLowerCase() : kind;
        dl.disabled = false;
        dl.onclick = () => {
          const url = URL.createObjectURL(blob), a = document.createElement("a");
          a.href = url; a.download = `${name.replace(/[^\p{L}\p{N} ._-]+/gu, " ").trim() || "Applicant"} - CV.${ext}`;
          a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
        };
        try {
          if (kind === "pdf") await showPdf(blob, body, () => open);
          else if (kind === "docx") await showDocx(blob, body);
          else { body.textContent = ""; note(body, "This file type cannot be previewed here. Use the download icon to open it."); }
        } catch (e) {
          console.warn("CV preview:", e); if (!open) return;
          body.textContent = ""; note(body, "The preview could not be shown. Use the download icon to open the file.");
        }
      })();
    },
  };
})();
