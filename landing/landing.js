// Home page: sign-in buttons, menu, search, latest listings, prices and numbers.
(() => {
  if (window.lucide) lucide.createIcons();
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const openAuth = (mode) => { $("openModalBtn").click(); if (mode === "signup") $("tabSignUp").click(); };
  $("yr").textContent = new Date().getFullYear();
  document.querySelectorAll("[data-open-auth]").forEach((b) => b.addEventListener("click", () => openAuth(b.dataset.openAuth)));
  if (window.NiaCaptcha) NiaCaptcha.watch(["signInSubmitBtn", "signUpSubmitBtn", "resendOtpBtn"]);
  $("openModalBtn").addEventListener("click", () => setTimeout(() => window.NiaCaptcha && NiaCaptcha.ensure(), 0));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") $("closeModalBtn").click(); });

  const menu = (open) => { $("navLinks").classList.toggle("open", open); $("menuBtn").setAttribute("aria-expanded", open); };
  $("menuBtn").addEventListener("click", () => menu(!$("navLinks").classList.contains("open")));
  $("navLinks").addEventListener("click", () => menu(false));

  const sb = window.supabase ? window.supabase.createClient(GATEWAY_URL, EDGE_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "nia-public" } }) : null;
  const ICON = { job: "briefcase", internship: "graduation-cap", attachment: "building-2" };
  const ago = (iso) => { const d = Math.floor((Date.now() - new Date(iso)) / 864e5); return d <= 0 ? "Today" : d === 1 ? "1 day ago" : d < 30 ? d + " days ago" : new Date(iso).toLocaleDateString("en-KE", { day: "numeric", month: "short" }); };
  const card = (o) => {
    const inner = `<div class="pv-av">${o.logo_url ? `<img src="${esc(o.logo_url)}" alt="">` : `<i data-lucide="${ICON[String(o.type).toLowerCase()] || "briefcase"}" class="icon"></i>`}</div><div class="pv-t"><h3>${esc(o.title)}</h3><p>${esc(o.company)}</p><p class="pv-m"><span><i data-lucide="map-pin" class="icon"></i> ${esc(o.location)}</span><span><i data-lucide="clock" class="icon"></i> ${ago(o.created_at)}</span></p></div><span class="badge">${esc(o.type)}</span>`;
    return o.id ? `<a class="pv-card" href="/listing/listing.html?id=${encodeURIComponent(o.id)}">${inner}</a>` : `<button type="button" class="pv-card">${inner}</button>`;
  };

  // Search and latest listings. Before database-08 is run, the three latest still show and search asks visitors to join.
  let type = "", canSearch = true, seq = 0;
  async function load() {
    const my = ++seq, q = $("hsQ").value.trim(), l = $("hsL").value.trim(), filtered = !!(q || l || type);
    let rows = [], total = 0, failed = false;
    try {
      let r = await sb.rpc("public_search_listings", { p_q: q, p_location: l, p_type: type, p_limit: 5 });
      if (r.error) { canSearch = false; r = await sb.rpc("public_latest_listings", { p_limit: 3 }); }
      if (r.error) failed = true; else { rows = r.data || []; total = Number(rows[0]?.total || 0); }
    } catch (e) { failed = true; }
    if (my !== seq) return;
    $("latestTitle").textContent = filtered && canSearch ? "Matching opportunities" : "Latest opportunities";
    $("latestCount").textContent = canSearch && total ? `${total} open` : "";
    $("latest").innerHTML = rows.length ? rows.map(card).join("")
      : `<div class="pv-empty">${failed ? "Listings could not load. Check your connection and refresh." : filtered ? "Nothing matches yet. Try a different word or place, or create a free account and set an alert." : "New opportunities are added regularly. Create a free account to see them as they appear."}</div>`;
    if (window.lucide) lucide.createIcons();
  }
  $("latest").addEventListener("click", (e) => { if (e.target.closest("button.pv-card")) openAuth("signup"); });
  const search = async () => { await load(); if (!canSearch && ($("hsQ").value || $("hsL").value || type)) openAuth("signup"); };
  $("heroSearch").addEventListener("submit", (e) => { e.preventDefault(); search().then(() => { if (matchMedia("(max-width:860px)").matches) $("latestTitle").scrollIntoView({ block: "start" }); }); });
  $("paths").addEventListener("click", (e) => {
    const b = e.target.closest(".path"); if (!b) return;
    type = type === b.dataset.type ? "" : b.dataset.type;
    document.querySelectorAll(".path").forEach((x) => x.setAttribute("aria-pressed", x.dataset.type === type));
    search();
  });
  if (sb) load(); else $("latest").innerHTML = `<div class="pv-empty">Listings could not load. Please refresh.</div>`;

  // Real numbers only, and only once they are worth showing (the database decides).
  if (sb) (async () => {
    try {
      const { data } = await sb.rpc("public_site_stats");
      const items = [["listings", "open opportunities"], ["employers", "approved employers"], ["students", "students and graduates"]].filter(([k]) => data?.[k] > 0);
      if (items.length) { $("stats").innerHTML = items.map(([k, label]) => `<div><b>${Number(data[k]).toLocaleString("en-KE")}</b><span>${label}</span></div>`).join(""); $("stats").classList.remove("hidden"); }
    } catch (e) {}
    try {
      const { data } = await sb.rpc("public_plans");
      if (data?.length) $("prices").innerHTML = data.map((p) => `<div class="price"><h3>${esc(p.name)}</h3><p><b>KES ${Number(p.amount_kes).toLocaleString("en-KE")}</b></p></div>`).join("");
    } catch (e) {}
  })();

  const proof = window.NIA_PROOF || {};
  if (proof.logos?.length) { $("logos").innerHTML = proof.logos.map((x) => `<img src="${esc(x.src)}" alt="${esc(x.name)}" loading="lazy">`).join(""); $("logos").classList.remove("hidden"); }
  if (proof.quotes?.length) { $("quoteList").innerHTML = proof.quotes.map((x) => `<figure class="card"><blockquote>${esc(x.text)}</blockquote><figcaption><b>${esc(x.name)}</b><br>${esc(x.role)}</figcaption></figure>`).join(""); $("quotes").classList.remove("hidden"); }
})();
