// Listing images (up to 2) or a PDF, for the admin and employer forms.
window.NiaMedia = (() => {
  const BUCKET = "listing-media", PDFJS = "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/";
  const e = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  let on = false;
  const ready = async (sb) => (on = !(await sb.from("opportunities").select("media").limit(1)).error);
  const show = (media) => (media?.length ? `<div style="display:flex;gap:.4rem;margin:.6rem 0">${media.map((m) => `<a href="${e(m.pdf || m.url)}" target="_blank" rel="noopener" style="flex:1;min-width:0"><img src="${e(m.url)}" alt="${m.pdf ? "First page of the PDF" : "Listing image"}" style="width:100%;height:140px;object-fit:cover;border:1px solid var(--line);border-radius:10px"></a>`).join("")}</div>` : "");
  const field = (o = {}) => (on ? `<div class="form-group"><label>Images or PDF (optional)</label>${show(o.media)}${o.media?.length ? `<label style="font-weight:500;font-size:.88rem"><input type="checkbox" name="rmmedia"> Remove these</label>` : ""}<input type="file" name="media" multiple accept="image/png,image/jpeg,image/webp,application/pdf"><small style="color:var(--mute)">Up to 2 images, or 1 PDF (10 MB each). New files replace the old ones. The first page of a PDF is shown as its picture.</small></div>` : "");

  const jpeg = (canvas) => new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("Could not read the image."))), "image/jpeg", 0.82));
  // Large photos are shrunk so students on slow data are not made to download them.
  async function shrink(file) {
    const img = await createImageBitmap(file), k = Math.min(1, 1200 / Math.max(img.width, img.height)), c = document.createElement("canvas");
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    return jpeg(c);
  }
  const script = () => window.pdfjsLib ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement("script"); s.src = PDFJS + "pdf.min.js"; s.onload = ok; s.onerror = () => no(new Error("Could not load the PDF reader. Check your connection.")); document.head.appendChild(s); });
  async function firstPage(file) {
    await script(); pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + "pdf.worker.min.js";
    const doc = await pdfjsLib.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise, page = await doc.getPage(1);
    const viewport = page.getViewport({ scale: 1000 / page.getViewport({ scale: 1 }).width }), c = document.createElement("canvas");
    c.width = viewport.width; c.height = viewport.height;
    await page.render({ canvasContext: c.getContext("2d"), viewport }).promise;
    return { blob: await jpeg(c), pages: doc.numPages };
  }
  // Returns {} when nothing changes, {media} with the new value, or {error}.
  async function save(sb, data) {
    if (!on) return {};
    const files = data.getAll("media").filter((f) => f.size);
    if (!files.length) return data.get("rmmedia") ? { media: null } : {};
    const pdf = files.some((f) => f.type === "application/pdf");
    if (files.length > (pdf ? 1 : 2)) return { error: "Choose up to 2 images, or 1 PDF." };
    if (files.some((f) => !/^(image\/(png|jpeg|webp)|application\/pdf)$/.test(f.type) || f.size > 10485760)) return { error: "Use PNG, JPG, WebP or PDF files of up to 10 MB." };
    try {
      const uid = (await sb.auth.getSession()).data.session.user.id, bucket = sb.storage.from(BUCKET);
      const put = async (blob, ext) => {
        const path = `${uid}/${crypto.randomUUID()}.${ext}`, up = await bucket.upload(path, blob, { contentType: blob.type });
        if (up.error) throw up.error;
        return bucket.getPublicUrl(path).data.publicUrl;
      };
      if (pdf) { const p = await firstPage(files[0]); return { media: [{ url: await put(p.blob, "jpg"), pdf: await put(files[0], "pdf"), pages: p.pages }] }; }
      const media = [];
      for (const f of files) media.push({ url: await put(await shrink(f), "jpg") });
      return { media };
    } catch (err) { return { error: "Upload failed: " + err.message }; }
  }
  // Removes files that were in `before`, are not in `after`, and that no other listing or draft uses.
  async function cleanup(sb, before, after) {
    const kept = new Set((after || []).flatMap((m) => [m.url, m.pdf]));
    for (const m of before || []) for (const key of ["url", "pdf"]) {
      const url = m[key]; if (!url || kept.has(url)) continue;
      const match = JSON.stringify([{ [key]: url }]);
      const used = await Promise.all([["opportunities", "media"], ["listing_drafts", "data->media"]].map(([t, col]) => sb.from(t).select("id").contains(col, match).limit(1)));
      // If a check fails, the file is kept. A database without drafts has nothing to check there.
      if (used.some((r) => r.data?.length || (r.error && !["42P01", "PGRST205"].includes(r.error.code)))) continue;
      const path = url.split(`/public/${BUCKET}/`)[1];
      if (path) await sb.storage.from(BUCKET).remove([decodeURIComponent(path)]);
    }
  }
  return { ready, field, show, save, cleanup };
})();
