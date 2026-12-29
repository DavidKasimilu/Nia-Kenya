// Home page: sign-in buttons, menu, search results, scroll effects, support chat, prices and numbers.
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
      let r = await sb.rpc("public_search_listings", { p_q: q, p_location: l, p_type: type, p_limit: 6 });
      if (r.error) { canSearch = false; r = await sb.rpc("public_latest_listings", { p_limit: 3 }); }
      if (r.error) failed = true; else { rows = r.data || []; total = Number(rows[0]?.total || 0); }
    } catch (e) { failed = true; }
    if (my !== seq) return;
    $("latestTitle").textContent = filtered && canSearch ? "Matching opportunities" : "Latest opportunities";
    $("latestCount").textContent = canSearch && total ? (total > rows.length ? `Showing ${rows.length} of ${total}` : `${total} open`) : "";
    $("latest").innerHTML = rows.length ? rows.map(card).join("")
      : `<div class="pv-empty">${failed ? "Listings could not load. Check your connection and refresh." : filtered ? "Nothing matches yet. Try a different word or place, or create a free account and set an alert." : "New opportunities are added regularly. Create a free account to see them as they appear."}</div>`;
    if (window.lucide) lucide.createIcons();
  }
  $("latest").addEventListener("click", (e) => { if (e.target.closest("button.pv-card")) openAuth("signup"); });
  // Listings stay out of sight until the visitor searches or picks a type.
  const showResults = () => { $("results").classList.remove("hidden"); $("latest").innerHTML = '<div class="pv-card sk"></div><div class="pv-card sk"></div><div class="pv-card sk"></div>'; };
  const hideResults = () => { seq++; $("results").classList.add("hidden"); };
  const search = async () => {
    showResults();
    $("results").scrollIntoView({ block: "start" });
    $("latestTitle").focus({ preventScroll: true });
    if (!sb) { $("latest").innerHTML = `<div class="pv-empty">Listings could not load. Please refresh.</div>`; return; }
    await load();
    if (!canSearch && ($("hsQ").value || $("hsL").value || type)) openAuth("signup");
  };
  const setType = (t) => { type = t; document.querySelectorAll(".path").forEach((x) => x.setAttribute("aria-pressed", x.dataset.type === type)); };
  $("heroSearch").addEventListener("submit", (e) => { e.preventDefault(); search(); });
  $("paths").addEventListener("click", (e) => {
    const b = e.target.closest(".path"); if (!b) return;
    const off = type === b.dataset.type;
    setType(off ? "" : b.dataset.type);
    if (off && !$("hsQ").value.trim() && !$("hsL").value.trim()) hideResults(); else search();
  });
  $("clearSearch").addEventListener("click", () => {
    $("hsQ").value = $("hsL").value = ""; setType(""); hideResults();
    window.scrollTo({ top: 0 }); $("hsQ").focus({ preventScroll: true });
  });

  // Scrolling: the hero pulls in from the edges, the header becomes a floating bar and the step cards stack.
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const nav = document.querySelector(".nav"), panel = $("heroPanel"), cards = [...document.querySelectorAll(".sc")];
  let queued = false;
  const onScroll = () => {
    queued = false;
    nav.classList.toggle("solid", scrollY > 24);
    panel.style.setProperty("--p", calm.matches ? 0 : Math.min(1, scrollY / 220).toFixed(3));
    const tops = cards.map((c) => c.getBoundingClientRect().top);
    cards.forEach((c, i) => {
      // how far the later cards have slid over this one
      let over = 0;
      for (let j = i + 1; j < cards.length; j++) over += Math.max(0, Math.min(1, 1 - (tops[j] - tops[i]) / c.offsetHeight));
      c.style.transform = calm.matches || !over ? "" : `scale(${(1 - over * 0.045).toFixed(4)})`;
    });
  };
  addEventListener("scroll", () => { if (!queued) { queued = true; requestAnimationFrame(onScroll); } }, { passive: true });
  addEventListener("resize", onScroll);
  onScroll();

  // App section: scrolling down slides the phone aside and reveals the install tile; scrolling back up reverses it.
  const stage = $("stage");
  if (!calm.matches) {
    let lastY = scrollY, timer = 0;
    const show = (on) => {
      if (!on) { clearTimeout(timer); timer = 0; stage.classList.add("wait"); }
      else if (!timer && stage.classList.contains("wait")) timer = setTimeout(() => { timer = 0; stage.classList.remove("wait"); }, 250);
    };
    const check = () => {
      const moved = scrollY - lastY, top = stage.getBoundingClientRect().top;
      if (Math.abs(moved) < 8) return; // ignore tiny jitters
      lastY = scrollY;
      if (moved > 0 && top < innerHeight * 0.55) show(true);
      else if (moved < 0 && top > innerHeight * 0.2) show(false);
    };
    // Start hidden, unless the page opened already past this section.
    if (stage.getBoundingClientRect().bottom > 0) stage.classList.add("wait");
    if (stage.getBoundingClientRect().top < innerHeight * 0.55) show(true);
    addEventListener("scroll", check, { passive: true });
  }
  $("installTile").addEventListener("click", () => {
    if (window.niaCanInstall && niaCanInstall()) return; // the browser's own install prompt opens
    $("installHelp").textContent = matchMedia("(display-mode: standalone)").matches ? "Nia is already installed on this device."
      : /iphone|ipad|ipod/i.test(navigator.userAgent) ? "In Safari, tap Share, then Add to Home Screen."
      : "Open your browser menu, then choose Install app or Add to Home screen.";
  });

  // Support chat: messages arrive one at a time once the section is on screen.
  const chat = $("chat");
  if (!calm.matches && "IntersectionObserver" in window) {
    chat.classList.add("wait");
    const io = new IntersectionObserver(([en]) => {
      if (!en.isIntersecting) return;
      io.disconnect();
      chat.querySelectorAll("li").forEach((li, i) => setTimeout(() => li.classList.add("in"), 200 + i * 1100));
    }, { threshold: 0.35 });
    io.observe(chat);
  }

  // Verification, prices and About: each part animates once, when it first comes into view.
  if (!calm.matches && "IntersectionObserver" in window) {
    const countUp = (el) => {
      const text = el.textContent, end = Number(text.replace(/\D/g, "")), from = performance.now();
      if (!end) return;
      const tick = (now) => {
        const k = Math.max(0, Math.min(1, (now - from) / 1600));
        el.textContent = k < 1 ? "KES " + Math.round(end * (1 - (1 - k) ** 3)).toLocaleString("en-KE") : text;
        if (k < 1) requestAnimationFrame(tick);
      };
      tick(from);
    };
    const ro = new IntersectionObserver((entries) => {
      // parts that arrive together follow one another
      entries.filter((e) => e.isIntersecting).forEach(({ target }, n) => {
        ro.unobserve(target);
        target.style.setProperty("--d", (target.id === "prices" ? 0 : n * 0.35) + "s");
        target.classList.add("in");
        if (target.id === "prices") target.querySelectorAll("b").forEach(countUp);
      });
    }, { rootMargin: "0px 0px -28% 0px" }); // start once the part is well inside the screen
    document.querySelectorAll("#verify .card .icon > *").forEach((p) => p.setAttribute("pathLength", "1"));
    document.querySelectorAll("#verify .card, #prices, #about .sec-head, #about .card").forEach((el) => { el.classList.add("rv"); ro.observe(el); });
  }

  // Real numbers only, and only once they are worth showing (the database decides).
  if (sb) (async () => {
    try {
      const { data } = await sb.rpc("public_site_stats");
      const items = [["listings", "open opportunities"], ["employers", "approved employers"], ["students", "students and graduates"]].filter(([k]) => data?.[k] > 0);
      if (items.length) { $("stats").innerHTML = items.map(([k, label]) => `<div><b>${Number(data[k]).toLocaleString("en-KE")}</b><span>${label}</span></div>`).join(""); $("stats").classList.remove("hidden"); }
    } catch (e) {}
    try {
      const { data } = await sb.rpc("public_plans");
      if (data?.length) document.querySelectorAll(".from-price").forEach((x) => x.textContent = Math.min(...data.map((p) => Number(p.amount_kes))).toLocaleString("en-KE"));
      if (data?.length) $("prices").innerHTML = data.map((p) => `<div class="price"><h3>${esc(p.name)}</h3><p><b>KES ${Number(p.amount_kes).toLocaleString("en-KE")}</b></p></div>`).join("");
    } catch (e) {}
  })();

  const proof = window.NIA_PROOF || {};
  if (proof.logos?.length) { $("logos").innerHTML = proof.logos.map((x) => `<img src="${esc(x.src)}" alt="${esc(x.name)}" loading="lazy">`).join(""); $("logos").classList.remove("hidden"); }
  if (proof.quotes?.length) { $("quoteList").innerHTML = proof.quotes.map((x) => `<figure class="card"><blockquote>${esc(x.text)}</blockquote><figcaption><b>${esc(x.name)}</b><br>${esc(x.role)}</figcaption></figure>`).join(""); $("quotes").classList.remove("hidden"); }
})();
