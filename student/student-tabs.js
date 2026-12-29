// Opportunities, Saved, Search and Messages are views of one page. The feed stays loaded and keeps its place.
// The phone's back button closes an open job first, then returns to the feed.
(() => {
  const VIEWS = ["home", "saved", "search", "messages", "profile"], SUBS = ["me", "profile", "applications", "alerts", "subscription", "affiliate", "settings"];
  const MODALS = ["jobModal", "applyModal", "reportModal", "payModal", "alertModal", "avatarModal", "confirmModal", "deleteModal", "wdModal"];
  const viewOf = (h) => (SUBS.includes(h) ? "profile" : VIEWS.includes(h) ? h : "home");
  const fromHash = () => viewOf(location.hash.slice(1));
  const scroll = {}; let ready = false, seq = 0, timer;
  history.scrollRestoration = "manual"; state.view = "home"; state.found = []; state.savedItems = null;

  const empty = emptyBox, skel = skeleton("card", 2);
  function paintSaved() {
    if (!state.savedItems) return;
    const list = state.savedItems.filter((o) => state.saved.has(o.id));
    $("savedFeed").innerHTML = list.length ? list.map(card).join("") : empty("bookmark", "Nothing saved yet");
  }
  async function loadSaved() {
    if (!ready) return;
    if (!state.savedItems) $("savedFeed").innerHTML = skel;
    const { data, error } = await sb.from("opportunities").select("*").in("id", state.saved.size ? [...state.saved] : [NONE]).order("created_at", { ascending: false });
    if (error) { if (!state.savedItems) $("savedFeed").innerHTML = empty("wifi-off", "Could not load. Try again."); icons(); return; }
    state.savedItems = data || []; paintSaved(); icons();
  }

  const term = () => ({ s: $("searchInput").value.trim(), l: $("locationFilterInput").value.trim() });
  const recentKey = () => "nia_recent_" + state.user?.id;
  const recent = () => { try { return JSON.parse(localStorage.getItem(recentKey())) || []; } catch (e) { return []; } };
  function remember() {
    const t = term(); if (!t.s && !t.l) return;
    try { localStorage.setItem(recentKey(), JSON.stringify([t, ...recent().filter((r) => r.s !== t.s || r.l !== t.l)].slice(0, 6))); } catch (e) {}
  }
  function paintSearch() {
    const { s, l } = term(), idle = !s && !l, r = recent();
    $("recent").innerHTML = idle && r.length ? `<div class="recent"><b>Recent searches</b>${r.map((x, i) => `<button type="button" class="chip" data-recent="${i}">${esc([x.s, x.l].filter(Boolean).join(", "))}</button>`).join("")}<button type="button" class="btn btn-ghost btn-sm" data-forget>Clear</button></div>` : "";
    if (idle) $("foundFeed").innerHTML = "";
    else if (state.foundFor === s + "|" + l) $("foundFeed").innerHTML = state.found.length ? state.found.map(card).join("") : empty("search-x", "No matches found");
    icons();
  }
  async function runSearch() {
    const my = ++seq, { s, l } = term(); paintSearch(); if ((!s && !l) || !ready) return;
    if (!state.found.length) $("foundFeed").innerHTML = skel;
    let q = sb.from("opportunities").select("*").eq("status", "published").or(`deadline.is.null,deadline.gt.${new Date().toISOString()}`).order("created_at", { ascending: false }).limit(30);
    if (clean(s)) q = q.or(`title.ilike.%${clean(s)}%,company.ilike.%${clean(s)}%`);
    if (clean(l)) q = q.ilike("location", `%${clean(l)}%`);
    const { data, error } = await q; if (my !== seq) return;
    if (error) return ($("foundFeed").innerHTML = empty("wifi-off", "Could not search. Try again."));
    state.found = data || []; state.foundFor = s + "|" + l; paintSearch();
  }

  function show(view) {
    const changed = view !== state.view;
    if (changed) scroll[state.view] = scrollY;
    state.view = view; document.body.dataset.page = view; window.NiaNav?.mark();
    VIEWS.forEach((v) => $("view-" + v).classList.toggle("hidden", v !== view));
    document.querySelectorAll(".top-links a").forEach((a) => a.classList.toggle("active", (a.hash.slice(1) || "home") === view && a.pathname === location.pathname));
    if (changed) window.scrollTo(0, scroll[view] || 0);
    if (view === "saved") loadSaved();
    if (view === "search") paintSearch();
    if (view === "profile" && ready) NiaProfile.show();
    if (view === "messages" && ready) NiaMessages.load();
  }
  function go(target) {
    const view = viewOf(target), hash = view === "home" ? "" : target === "profile" && state.view !== "profile" ? "me" : target;
    const sub = view === "profile" && state.view === "profile" && hash !== "me", d = history.state?.d || 0;
    if (view === state.view && (view !== "profile" || hash === location.hash.slice(1))) return window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    if ((view === "home" && d) || (hash === "me" && history.state?.sub)) return history.go(view === "home" ? -d : -1);
    const push = !d || sub;
    history[push ? "pushState" : "replaceState"]({ tab: true, sub, d: push ? d + 1 : d }, "", location.pathname + (hash ? "#" + hash : ""));
    show(view);
    if (view === "search") $("searchInput").focus();
  }
  window.NiaTabs = { go, sync: () => { paintSaved(); if (state.view === "search") paintSearch(); }, search: () => { go("search"); runSearch(); } };

  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[href]");
    if (a && a.pathname === location.pathname && !e.ctrlKey && !e.metaKey) { e.preventDefault(); const to = a.hash.slice(1) || "home";
      // A link inside an open job or pop-up closes it first, then moves.
      if (anyOpen()) { window.addEventListener("popstate", () => go(to), { once: true }); closeAll(); } else go(to);
    }
  });
  $("searchToggle").onclick = () => go("search");
  ["searchInput", "locationFilterInput"].forEach((id) => {
    $(id).oninput = () => { clearTimeout(timer); timer = setTimeout(runSearch, 300); };
    $(id).onkeydown = (e) => { if (e.key === "Enter") { remember(); e.target.blur(); runSearch(); } };
  });
  $("recent").onclick = (e) => {
    if (e.target.closest("[data-forget]")) { localStorage.removeItem(recentKey()); return paintSearch(); }
    const b = e.target.closest("[data-recent]"); if (!b) return;
    const r = recent()[b.dataset.recent]; $("searchInput").value = r.s; $("locationFilterInput").value = r.l; runSearch();
  };
  const listClick = (e) => {
    const save = e.target.closest("[data-save]"); if (save) return toggleSave(save.dataset.save);
    const id = e.target.closest("article[data-id]")?.dataset.id; if (!id) return;
    if (state.view === "search") remember();
    openJob(id);
  };
  $("savedFeed").onclick = listClick; $("foundFeed").onclick = listClick;

  // An open job or sheet gets its own history entry, so Back closes it.
  const anyOpen = () => MODALS.some((m) => !$(m).classList.contains("hidden"));
  const watch = new MutationObserver(() => {
    if (anyOpen() && !history.state?.job) history.pushState({ ...history.state, job: true }, "");
    else if (!anyOpen() && history.state?.job) history.back();
  });
  MODALS.forEach((m) => watch.observe($(m), { attributes: true, attributeFilter: ["class"] }));
  window.addEventListener("popstate", (e) => { if (!e.state?.job && anyOpen()) closeAll(); show(fromHash()); });
  window.addEventListener("hashchange", () => show(fromHash()));

  document.addEventListener("nia:ready", () => { ready = true; show(state.view); if (state.view === "search") runSearch(); });
  document.addEventListener("DOMContentLoaded", () => { if (fromHash() !== "home") show(fromHash()); });
})();
