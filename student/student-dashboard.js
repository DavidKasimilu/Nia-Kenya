const sb = window.supabase ? window.supabase.createClient(GATEWAY_URL, EDGE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }) : null;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const icons = () => window.__icons && window.__icons();
const TYPE_ICON = { job: "briefcase", internship: "graduation-cap", attachment: "building-2" };
const TYPES = ["All", "Job", "Internship", "Attachment"], PAGE = 12, NONE = "00000000-0000-0000-0000-000000000000";
const REASONS = { scam: "Looks like a scam", asks_for_payment: "Asks for payment", misleading: "Misleading or inaccurate", expired: "Already closed or expired", other: "Something else" };
const state = { user: null, profile: null, staff: false, items: [], total: 0, applied: new Set(), saved: new Set(), fields: {}, type: "All", current: null, seq: 0, subActive: false, required: false, plan: null, extra: false, mode: "", sort: "new", selected: null };
const find = (id) => [...state.items, ...(state.savedItems || []), ...(state.found || [])].find((x) => String(x.id) === String(id));
const feedKey = () => "nia_feed_" + state.user.id;
const wide = () => matchMedia("(min-width: 1000px)").matches;
const day = (d, year) => new Date(d).toLocaleDateString("en-KE", { day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}) });
const daysLeft = (o) => (o.deadline ? Math.ceil((new Date(o.deadline) - Date.now()) / 864e5) : null);
const closingLabel = (o) => { const n = daysLeft(o); return isOpen(o) && n !== null && n >= 0 && n <= 7 ? (n <= 1 ? "Closes today or tomorrow" : `Closes in ${n} days`) : ""; };
const clean = (v) => v.replace(/[%,()*\\]/g, " ").trim();

function toast(t) { const d = document.createElement("div"); d.className = "toast"; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 3200); }
function coHtml(o) { return o.logo_url ? `<div class="co lg"><img src="${esc(o.logo_url)}" alt="" onerror="this.remove()"></div>` : `<div class="co ty"><i data-lucide="${TYPE_ICON[String(o.type || "").toLowerCase()] || "briefcase"}" class="icon"></i></div>`; }
function ago(iso) { const d = Math.floor((Date.now() - new Date(iso)) / 864e5); return d <= 0 ? "Today" : d === 1 ? "1 day ago" : d < 30 ? d + " days ago" : new Date(iso).toLocaleDateString("en-KE", { day: "numeric", month: "short" }); }
function isOpen(o) { return o.status !== "closed" && (!o.deadline || new Date(o.deadline) > new Date()); }
function avatarHtml(p, email) { const n = (p?.full_name || email || "?").trim()[0].toUpperCase(); return p?.avatar_url ? `<img src="${esc(p.avatar_url)}" alt="" onerror="this.replaceWith(document.createTextNode('${esc(n)}'))">` : esc(n); }
const closeAll = () => ["jobModal", "applyModal", "reportModal", "payModal", "alertModal", "avatarModal", "confirmModal", "deleteModal", "wdModal"].forEach((m) => $(m).classList.add("hidden"));

document.addEventListener("DOMContentLoaded", async () => {
  if (!sb) return;
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return (location.href = "/index.html");
  state.user = session.user;
  try {
    const k = "nia_seen_" + state.user.id;
    if (sessionStorage.getItem(k) === null) { sessionStorage.setItem(k, localStorage.getItem(k) || ""); localStorage.setItem(k, new Date().toISOString()); }
    state.since = sessionStorage.getItem(k);
  } catch (e) {}
  paintCached();
  const { data: p } = await sb.from("profiles").select("status, role, resume_url, full_name, phone, whatsapp, county, avatar_url, referred_by").eq("id", session.user.id).maybeSingle();
  if (p?.status === "banned") { await sb.auth.signOut(); alert("Your account has been suspended. Please contact administration."); return (location.href = "/index.html"); }
  if (!p?.referred_by) claimReferral();
  if (p?.role === "employer") return (location.href = "/employer/employer.html");
  state.profile = p || {}; state.staff = ["admin", "moderator"].includes(p?.role);

  $("avatarBtn").innerHTML = avatarHtml(p, session.user.email); if (window.NiaNav) NiaNav.setAvatar($("avatarBtn").innerHTML);
  $("menuName").textContent = p?.full_name || "Student"; $("menuEmail").textContent = session.user.email;
  if (state.staff) $("adminLink").classList.remove("hidden");
  $("avatarBtn").onclick = (e) => { e.stopPropagation(); const m = $("menu"); m.classList.toggle("hidden"); $("avatarBtn").setAttribute("aria-expanded", !m.classList.contains("hidden")); };
  document.addEventListener("click", (e) => { if (!$("menu").contains(e.target)) $("menu").classList.add("hidden"); });
  $("logoutBtn").onclick = async () => { await sb.auth.signOut(); try { localStorage.removeItem(feedKey()); } catch (e) {} location.href = "/index.html"; };

  $("chips").innerHTML = TYPES.map((t) => `<button type="button" class="chip${t === state.type ? " on" : ""}" data-t="${t}" aria-pressed="${t === state.type}">${t === "All" ? t : t + "s"}</button>`).join("");
  $("chips").onclick = (e) => { const b = e.target.closest(".chip"); if (!b) return; state.type = b.dataset.t; document.querySelectorAll("#chips .chip").forEach((c) => { c.classList.toggle("on", c === b); c.setAttribute("aria-pressed", c === b); }); loadFeed(true); };
  $("filterBtn").onclick = () => $("filterBtn").setAttribute("aria-expanded", !$("filterPanel").classList.toggle("hidden"));
  $("filterPanel").onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    "mode" in b.dataset ? (state.mode = b.dataset.mode) : (state.sort = b.dataset.sort);
    b.parentElement.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b));
    $("filterBtn").classList.toggle("on", !!state.mode || state.sort !== "new");
    loadFeed(true);
  };
  $("moreBtn").onclick = () => loadFeed(false); $("alertOpen").onclick = () => openAlert(false);
  $("feed").onclick = (e) => {
    const b = e.target.closest("[data-view],[data-save]");
    if (b?.dataset.save) return toggleSave(b.dataset.save);
    const id = b ? b.dataset.view : e.target.closest("article[data-id]")?.dataset.id;
    if (id) openJob(id);
  };
  // Save and Report inside the job itself, in the side panel or the window.
  const jobActions = (e) => {
    const b = e.target.closest("[data-save],[data-report]"); if (!b) return;
    if (b.dataset.save) return toggleSave(b.dataset.save);
    $("jobModal").classList.add("hidden"); openReport(b.dataset.report);
  };
  $("jobBody").onclick = jobActions; $("pane").onclick = jobActions;
  matchMedia("(min-width: 1000px)").addEventListener("change", () => { closeAll(); render(); });
  ["applyClose", "applyCancel"].forEach((id) => ($(id).onclick = closeAll)); ["reportClose", "reportCancel", "payClose", "alertClose"].forEach((id) => ($(id).onclick = closeAll)); $("payGo").onclick = startPayment;
  $("jobClose").onclick = closeAll; swipeToClose($("jobModal").querySelector(".job-sheet"));
  ["jobModal", "applyModal", "reportModal", "payModal", "alertModal"].forEach((m) => ($(m).onclick = (e) => { if (e.target === $(m)) closeAll(); }));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeAll(); });
  $("applyForm").onsubmit = submitApply; $("reportForm").onsubmit = submitReport;
  $("reportReason").innerHTML = `<option value="">Select a reason…</option>` + Object.entries(REASONS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("");

  const [a, s, f, su, pl, rq, wm] = await Promise.all([
    sb.from("applications").select("opportunity_id").eq("user_id", session.user.id),
    sb.from("saved_listings").select("opportunity_id").eq("user_id", session.user.id),
    sb.from("application_fields").select("*"),
    sb.from("subscriptions").select("paid_until").eq("user_id", session.user.id).maybeSingle(),
    sb.from("plans").select("*").eq("active", true).order("sort_order"),
    sb.from("app_settings").select("value").eq("key", "subscriptions_required").maybeSingle(),
    sb.from("opportunities").select("work_mode").limit(1),
  ]);
  state.subActive = !!(su.data && new Date(su.data.paid_until) > new Date()); state.plans = pl.data || []; state.plan = state.plans.find((p) => p.code === "monthly") || state.plans[0] || null; state.required = rq.data?.value === true;
  state.applied = new Set((a.data || []).map((x) => x.opportunity_id)); state.saved = new Set((s.data || []).map((x) => x.opportunity_id));
  (f.data || []).forEach((x) => (state.fields[x.key] = x));
  state.extra = !wm.error; $("modeGroup").classList.toggle("hidden", !state.extra);
  loadFeed(true).then(openChosenJob); icons();
  if (window.NiaOnboard) Promise.resolve(window.NiaPilot?.ready).then(() => NiaOnboard.start({ sb, user: state.user, profile: state.profile, staff: state.staff, onSaved: (p) => Object.assign(state.profile, p), showMatches: applyPreferences }));
  document.dispatchEvent(new Event("nia:ready"));
});

async function loadFeed(reset) {
  const my = ++state.seq;
  const plain = state.type === "All" && !state.mode && state.sort === "new";
  if (reset && !(plain && state.fromCache)) { state.items = []; state.selected = null; $("feed").innerHTML = skeleton(); $("pane").innerHTML = ""; $("moreBtn").classList.add("hidden"); $("count").textContent = "Loading…"; }
  const from = reset ? 0 : state.items.length;
  let q = sb.from("opportunities").select("*", { count: "exact" });
  q = state.sort === "closing" ? q.order("deadline", { ascending: true, nullsFirst: false }).order("created_at", { ascending: false }) : q.order("featured", { ascending: false }).order("created_at", { ascending: false });
  q = q.range(from, from + PAGE - 1);
  // Closed and expired listings stay out of the feed.
  q = q.eq("status", "published").or(`deadline.is.null,deadline.gt.${new Date().toISOString()}`);
  if (state.type !== "All") q = q.ilike("type", state.type);
  if (state.mode && state.extra) q = q.eq("work_mode", state.mode);
  const { data, count, error } = await q; if (my !== state.seq) return;
  if (error && state.fromCache && plain) return toast("Showing your last loaded list.");
  state.fromCache = false;
  if (error) { $("count").textContent = ""; $("feed").innerHTML = emptyBox("wifi-off", "Could not load opportunities"); icons(); return; }
  state.items = reset ? data || [] : state.items.concat(data || []); state.total = count ?? state.items.length; render();
  if (reset && plain) try { localStorage.setItem(feedKey(), JSON.stringify({ items: state.items, total: state.total, saved: [...state.saved], applied: [...state.applied] })); } catch (e) {}
  if (reset && state.total === 0) maybeAutoAlert();
}

function paintCached() {
  try {
    const c = JSON.parse(localStorage.getItem(feedKey())); if (!c?.items?.length) return;
    Object.assign(state, { items: c.items.filter(isOpen), total: c.total, saved: new Set(c.saved), applied: new Set(c.applied), fromCache: true });
    $("feed").onclick = (e) => { const id = e.target.closest("article[data-id]")?.dataset.id; if (id && !e.target.closest("[data-save]")) openJob(id); };
    $("jobClose").onclick = closeAll; render();
  } catch (e) {}
}

function render() {
  $("count").textContent = `${state.total} open ${state.total === 1 ? "opportunity" : "opportunities"}`;
  $("feed").innerHTML = state.items.length ? state.items.map(card).join("") : `<div class="empty"><i data-lucide="search-x" class="icon"></i><p>No opportunities match your filters.</p></div>`;
  $("moreBtn").classList.toggle("hidden", state.items.length >= state.total); $("alertCta").classList.toggle("hidden", state.staff);
  $("split").classList.toggle("none", !state.items.length);
  // On a wide screen the first job is shown beside the list. It is not counted as a view until chosen.
  if (wide() && state.items.length) showInPane(state.items.find((x) => String(x.id) === state.selected) || state.items[0]);
  else $("pane").innerHTML = "";
  window.NiaTabs?.sync();
  icons();
}

// The pictures on a post. A PDF shows its first page.
function mediaHtml(o) {
  const list = Array.isArray(o.media) ? o.media.filter((m) => /^https:\/\//i.test(m?.url || "")).slice(0, 2) : [];
  return list.length ? `<div class="media n${list.length}">${list.map((m) => `<figure${m.pdf ? ' class="doc"' : ""}><img src="${esc(m.url)}" alt="${m.pdf ? "First page of the advert" : ""}" loading="lazy" decoding="async">${m.pdf ? `<figcaption>PDF${m.pages ? ` · ${Number(m.pages)} ${m.pages > 1 ? "pages" : "page"}` : ""}</figcaption>` : ""}</figure>`).join("")}</div>` : "";
}

function card(o) {
  const done = state.applied.has(o.id), open = isOpen(o), sv = state.saved.has(o.id), soon = closingLabel(o);
  const fresh = state.since && new Date(o.created_at) > new Date(state.since);
  const act = done ? `<span class="post-state"><i data-lucide="check" class="icon"></i> Applied</span>` : open ? `<button type="button" class="post-apply" data-apply="${esc(o.id)}">Apply</button>` : `<span class="post-state">Closed</span>`;
  return `<article class="job post" data-id="${esc(o.id)}"><div class="post-by">${coHtml(o)}<div class="grow"><b><span>${esc(o.company)}</span>${o.verified_at ? `<span class="mark" role="img" aria-label="Verified" title="Verified"><i data-lucide="badge-check" class="icon"></i></span>` : ""}</b><small>${ago(o.created_at)}${o.featured ? " · Featured" : ""}</small></div>${fresh ? `<span class="fresh">New</span>` : ""}</div>
    <div class="post-text"><h3><button type="button" class="job-link" data-view="${esc(o.id)}">${esc(o.title)}</button></h3>
    <p class="post-meta">${[o.location, o.work_mode, o.pay].filter(Boolean).map(esc).join(" · ")}</p>
    ${o.description ? `<p class="post-desc">${esc(o.description.slice(0, 220))}</p><span class="post-more">…more</span>` : ""}
    ${open && soon ? `<p class="post-soon"><i data-lucide="clock" class="icon"></i> ${esc(soon)}</p>` : ""}</div>
    ${mediaHtml(o)}
    <div class="post-acts"><button type="button" class="post-btn${state.popped === o.id ? " pop" : ""}" data-save="${esc(o.id)}" aria-pressed="${sv}"><i data-lucide="bookmark" class="icon"></i> ${sv ? "Saved" : "Save"}</button><button type="button" class="post-btn" data-share="${esc(o.id)}"><i data-lucide="share-2" class="icon"></i> Share</button>${act}</div></article>`;
}

function jobHtml(o, titleId) {
  const sv = state.saved.has(o.id), asks = (o.required_fields || []).map((k) => state.fields[k]?.label).filter(Boolean);
  const facts = [["Location", o.location], ["Type", o.type], ...(state.extra ? [["Work mode", o.work_mode || "Not stated"], ["Pay or stipend", o.pay || "Not stated"], ["Duration", o.duration || "Not stated"]] : []), ["Closes", o.deadline ? day(o.deadline, true) : "No deadline given"], ["Posted", ago(o.created_at)]];
  return `<div class="job-tools"><button type="button" class="ib" data-save="${esc(o.id)}" data-label="${sv ? "Saved" : "Save"}" aria-label="${sv ? "Saved" : "Save"}" aria-pressed="${sv}"><i data-lucide="bookmark" class="icon"></i></button><button type="button" class="ib" data-share="${esc(o.id)}" data-label="Share" aria-label="Share"><i data-lucide="share-2" class="icon"></i></button><button type="button" class="ib" data-report="${esc(o.id)}" data-label="Report" aria-label="Report"><i data-lucide="flag" class="icon"></i></button></div>
    <div class="job-top">${coHtml(o)}<div class="jt"><h2 id="${titleId}">${esc(o.title)}</h2><div class="company">${esc(o.company)}</div></div></div>
    <dl class="facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
    ${o.verified_at ? `<p class="job-ver"><span class="badge"><i data-lucide="badge-check" class="icon"></i> Verified ${day(o.verified_at, true)}</span>${/^https?:\/\//i.test(o.source_url || "") ? ` <a href="${esc(o.source_url)}" target="_blank" rel="noopener noreferrer">View source</a>` : ""}</p>` : ""}
    ${mediaHtml(o)}${o.media?.[0]?.pdf && /^https:\/\//i.test(o.media[0].pdf) ? `<p><a class="pdf-link" href="${esc(o.media[0].pdf)}" target="_blank" rel="noopener noreferrer">Open the PDF</a></p>` : ""}
    <h3>About this opportunity</h3><p class="job-desc">${esc(o.description)}</p>
    ${asks.length ? `<h3>You will be asked for</h3><ul class="job-asks">${asks.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>` : ""}
    <div data-emp></div>
    <p class="fine">Never pay an employer to be considered. If a listing asks for money, report it.</p>`;
}
const barHtml = (o) => (state.applied.has(o.id) ? `<span class="applied-note"><span class="badge"><i data-lucide="check" class="icon"></i> Applied</span> <a href="/student/student-dashboard.html#applications">Track your application</a></span>` : isOpen(o) ? `<button class="btn btn-primary btn-lg" data-apply="${esc(o.id)}">${window.NiaPilot?.on ? "Apply at the source" : "Apply"} <i data-lucide="arrow-right" class="icon"></i></button>` : `<span class="badge gray">Closed</span>`);
function wireBar(box, o) { const b = box.querySelector("[data-apply]"); if (b) b.onclick = () => { closeAll(); openApply(o.id); }; }

function swipeToClose(sheet) {
  let y0 = null, dy = 0;
  sheet.addEventListener("touchstart", (e) => { y0 = $("jobBody").scrollTop <= 0 && !e.target.closest(".job-bar") ? e.touches[0].clientY : null; dy = 0; }, { passive: true });
  sheet.addEventListener("touchmove", (e) => { if (y0 === null) return; dy = Math.max(0, e.touches[0].clientY - y0); sheet.style.transform = dy ? `translateY(${dy}px)` : ""; }, { passive: true });
  const end = () => { if (y0 === null) return; y0 = null; sheet.style.transform = ""; if (dy > 110) closeAll(); };
  sheet.addEventListener("touchend", end); sheet.addEventListener("touchcancel", end);
}

const employers = new Map();
async function fillEmployer(box, o) {
  if (!employers.has(o.id)) employers.set(o.id, sb.rpc("public_employer", { p_opp: String(o.id) }).then((r) => [].concat(r.data || [])[0] || null, () => null));
  const e = await employers.get(o.id), slot = box.querySelector("[data-emp]");
  if (!e || !slot || box.dataset.job !== String(o.id)) return;
  const site = /^https?:\/\//i.test(e.website || "") ? e.website : "";
  slot.innerHTML = `<h3>About the employer</h3><div class="emp-box">${/^https?:\/\//i.test(e.logo_url || "") ? `<img src="${esc(e.logo_url)}" alt="">` : ""}<div><b>${esc(e.org_name)}</b><span>${[e.location, e.since ? "On Nia since " + new Date(e.since).toLocaleDateString("en-KE", { month: "short", year: "numeric" }) : "", e.live_listings > 1 ? e.live_listings + " open listings" : ""].filter(Boolean).map(esc).join(" · ")}</span></div></div>${e.about ? `<p class="job-desc">${esc(e.about)}</p>` : ""}${site ? `<p><a class="lnk" href="${esc(site)}" target="_blank" rel="noopener noreferrer">Visit website</a></p>` : ""}`;
}

function showInPane(o) {
  state.selected = String(o.id);
  const p = $("pane"); p.dataset.job = state.selected;
  p.innerHTML = `<div class="pane-body">${jobHtml(o, "paneTitle")}</div><div class="job-bar">${barHtml(o)}</div>`;
  wireBar(p, o); fillEmployer(p, o);
  document.querySelectorAll("#feed article").forEach((a) => a.classList.toggle("sel", a.dataset.id === state.selected));
  icons();
}
function showInModal(o) {
  state.selected = String(o.id);
  const b = $("jobBody"); b.dataset.job = state.selected;
  b.innerHTML = jobHtml(o, "jobTitle"); $("jobBar").innerHTML = barHtml(o); wireBar($("jobBar"), o); fillEmployer(b, o);
  $("jobModal").classList.remove("hidden"); b.scrollTop = 0; $("jobClose").focus(); icons();
}
function openJob(id) {
  const o = find(id); if (!o) return;
  wide() && (state.view || "home") === "home" ? showInPane(o) : showInModal(o);
  // Counts one view per student per day for the employer's figures (needs database/database-06-employer-workspace.sql; otherwise does nothing).
  if (!state.staff) sb.rpc("log_listing_view", { p_id: String(o.id) }).then(() => {}, () => {});
}
// Opens the job picked on the public listing page, once.
async function openChosenJob() {
  let id = new URLSearchParams(location.search).get("job");
  try { const j = JSON.parse(localStorage.getItem("nia_job")); if (!id && j && Date.now() - j.t < 7 * 864e5) id = j.id; localStorage.removeItem("nia_job"); } catch (e) {}
  if (!id) return;
  history.replaceState(null, "", location.pathname);
  if (!state.items.some((x) => String(x.id) === id)) {
    const { data } = await sb.from("opportunities").select("*").eq("id", id).eq("status", "published").maybeSingle();
    if (!data) return;
    state.items.unshift(data); render();
  }
  openJob(id);
}
// After onboarding: show what matches what they said they want.
function applyPreferences(p) {
  state.type = p.types?.length === 1 ? p.types[0] : "All";
  document.querySelectorAll("#chips .chip").forEach((c) => c.classList.toggle("on", c.dataset.t === state.type));
  $("searchInput").value = p.keyword || ""; $("locationFilterInput").value = p.location || "";
  loadFeed(true); if (p.keyword || p.location) NiaTabs.search();
}

const saving = new Set();
// Shows the change at once, then tells the server. Undone if the server refuses.
async function toggleSave(id) {
  if (saving.has(id)) return;
  const on = state.saved.has(id), item = find(id);
  const paint = () => {
    const open = !$("jobModal").classList.contains("hidden") && find(state.selected);
    render(); if (open) showInModal(open);
  };
  const set = (v) => { v ? state.saved.add(id) : state.saved.delete(id); if (v && item && !state.savedItems?.some((x) => x.id === item.id)) state.savedItems?.unshift(item); paint(); };
  saving.add(id); if (!on) { state.popped = id; setTimeout(() => (state.popped = null), 400); } set(!on); toast(on ? "Removed from saved." : "Saved.");
  const { error } = on ? await sb.from("saved_listings").delete().match({ user_id: state.user.id, opportunity_id: id }) : await sb.from("saved_listings").insert([{ user_id: state.user.id, opportunity_id: id }]);
  saving.delete(id);
  if (error) { set(on); toast("Could not update saved. Please try again."); }
}

function openReport(id) {
  if (state.staff) return toast("Use the admin console to manage listings.");
  const o = find(id); if (!o) return;
  state.current = o; $("reportFor").textContent = `${o.title} · ${o.company}`; $("reportForm").reset(); $("reportMsg").classList.add("hidden"); $("reportModal").classList.remove("hidden");
}
async function submitReport(e) {
  e.preventDefault(); const o = state.current, b = $("reportSubmit"); b.disabled = true;
  const { error } = await sb.from("listing_reports").insert([{ opportunity_id: o.id, reporter_id: state.user.id, reason: $("reportReason").value, details: $("reportDetails").value.trim() || null }]); b.disabled = false;
  if (error) { const m = $("reportMsg"); m.className = "message error"; m.textContent = error.code === "23505" ? "You have already reported this listing." : error.message; return; }
  closeAll(); toast("Thank you. Our team will review this listing.");
}

function fieldHtml(k) {
  const f = state.fields[k]; if (!f) return "";
  const pre = state.profile?.[k] || "", id = "f_" + k, lab = `<label for="${id}">${esc(f.label)}</label>`; let inp;
  if (f.input_type === "textarea") inp = `<textarea id="${id}" name="${k}" rows="3" required>${esc(pre)}</textarea>`;
  else if (f.input_type === "select" || f.input_type === "boolean") { const opts = f.input_type === "boolean" ? ["Yes", "No"] : f.options || []; inp = `<select id="${id}" name="${k}" required><option value="">Select…</option>${opts.map((x) => `<option>${esc(x)}</option>`).join("")}</select>`; }
  else inp = `<input id="${id}" name="${k}" type="${esc(f.input_type)}" value="${esc(pre)}" required />`;
  return `<div class="form-group">${lab}${inp}${f.help_text ? `<small style="color:var(--mute)">${esc(f.help_text)}</small>` : ""}</div>`;
}
function openApply(id) {
  if (state.staff) return toast("Administrators can't apply for opportunities.");
  const o = find(id); if (!o) return;
  if (window.NiaPilot?.on) {
    const url = NiaPilot.link(o); if (!url) return toast("No application link yet for this opportunity.");
    return void (url.startsWith("mailto:") ? (location.href = url) : window.open(url, "_blank", "noopener,noreferrer"));
  }
  if (state.required && !state.subActive) return openPaywall(o);
  state.current = o; $("applyTitle").textContent = o.title; $("applyCompany").textContent = `${o.company} · ${o.location}`;
  $("applyFields").innerHTML = (o.required_fields || []).map(fieldHtml).join("");
  const noCv = !state.profile?.resume_url; $("applyWarn").classList.toggle("hidden", !noCv); $("applySubmit").disabled = noCv;
  $("applyMsg").classList.add("hidden"); $("applyModal").classList.remove("hidden"); icons();
}
async function submitApply(e) {
  e.preventDefault(); const o = state.current; if (!o) return;
  const answers = {}; new FormData($("applyForm")).forEach((v, k) => (answers[k] = String(v).trim()));
  const btn = $("applySubmit"); btn.disabled = true;
  const run = NiaUI.progress(btn);
  const [{ error }] = await Promise.all([sb.from("applications").insert([{ opportunity_id: o.id, user_id: state.user.id, user_email: state.user.email, resume_url: state.profile.resume_url, answers }]), run]);
  btn.classList.remove("progress"); btn.textContent = error ? "Submit application" : "Applied ✓";
  if (!error) await new Promise((r) => setTimeout(r, 700));
  btn.disabled = false; btn.textContent = "Submit application";
  if (error && /row-level security|42501/i.test((error.code || "") + error.message)) { closeAll(); state.subActive = false; return openPaywall(o); }
  if (error) { const m = $("applyMsg"); m.className = "message error"; m.textContent = error.code === "23505" ? "You have already applied to this opportunity." : error.message.replace(/^.*Missing required detail: /, "Please fill in: "); return; }
  state.applied.add(o.id); closeAll(); render(); toast("Application submitted. Good luck!");
}

/* ---------- Membership paywall ---------- */
function openPaywall(o, after) {
  state.current = o; state.afterPay = after || null;
  $("payFor").textContent = o ? `To apply for ${o.title}, you need an active membership.` : "Choose a membership to get alerts and apply to opportunities.";
  $("payPlans").innerHTML = NiaPlans.html(state.plans, state.plan?.code); NiaPlans.bind($("payPlans")); $("payMsg").classList.add("hidden");
  $("payGo").disabled = false; $("payGo").textContent = "Subscribe with M-Pesa or card"; $("payModal").classList.remove("hidden"); icons();
}
function payErr(t) { const m = $("payMsg"); m.className = "message error"; m.textContent = t; $("payGo").disabled = false; $("payGo").textContent = "Subscribe with M-Pesa or card"; }
async function startPayment() {
  const plan = state.plans.find((p) => p.code === NiaPlans.selected($("payPlans"))) || state.plan;
  if (!plan) return payErr("Membership is not available right now.");
  $("payGo").disabled = true; $("payMsg").classList.add("hidden");
  await NiaPay.subscribe({
    sb, user: state.user, plan,
    onBusy: (v) => ($("payGo").textContent = v ? "Confirming your payment…" : "Subscribe with M-Pesa or card"),
    onClose: () => { if (!state.subActive) $("payGo").disabled = false; },
    onError: payErr,
    onDone: () => { state.subActive = true; $("payModal").classList.add("hidden"); toast("You are subscribed. Welcome!"); if (state.afterPay) { const f = state.afterPay; state.afterPay = null; f(); } else if (state.current) openApply(state.current.id); },
  });
}

async function claimReferral() {
  try {
    const raw = localStorage.getItem("nia_ref"); if (!raw) return; localStorage.removeItem("nia_ref");
    const r = JSON.parse(raw); if (!r.c || Date.now() - r.t > 30 * 864e5) return;
    await sb.rpc("claim_referral", { p_code: r.c });
  } catch (e) {}
}

/* ---------- Alerts and the subscribe reminder ---------- */
function maybeAutoAlert() {
  if (state.staff) return;
  // Never interrupt someone who is still typing a search; the "Notify me" box is on the page.
  if (["searchInput", "locationFilterInput"].includes(document.activeElement?.id)) return;
  const sig = [state.type, $("searchInput").value.trim(), $("locationFilterInput").value.trim()].join("|");
  try { if (sessionStorage.getItem("nia_al_sig") === sig) return; sessionStorage.setItem("nia_al_sig", sig); } catch (e) {}
  setTimeout(() => openAlert(true), 500);
}
async function openAlert(auto) {
  if (state.staff) return;
  if (auto && !$("onboardModal").classList.contains("hidden")) return;
  const prefs = await NiaAlerts.load(sb, state.user.id);
  if (auto && prefs && prefs.enabled) return;
  const pre = prefs || { types: ["Job", "Internship", "Attachment"].includes(state.type) ? [state.type] : [], keyword: $("searchInput").value.trim() || null, location: $("locationFilterInput").value.trim() || null };
  $("alertModal").classList.remove("hidden");
  if (!state.required || state.subActive) renderAlertForm(pre); else renderAlertPitch(pre, auto);
}
function renderAlertPitch(pre, auto) {
  $("alertBody").innerHTML = `<h2>Do not miss the right one</h2><p class="sub">${auto ? "You did not find a match today. " : ""}Subscribe and we will email you when a new opportunity matches what you are looking for.</p>
    <div class="price"><span>From </span><b>KES ${NiaPlans.min(state.plans)}</b></div>
    <ul class="perks"><li><i data-lucide="bell" class="icon"></i> A daily email when new matches are posted</li><li><i data-lucide="sliders-horizontal" class="icon"></i> Choose the types, keyword and location you care about</li><li><i data-lucide="check" class="icon"></i> Apply to any listing, as many as you like</li></ul>
    <button class="btn btn-green btn-lg" id="alSub" style="width:100%">See membership options</button>
    <button class="btn btn-ghost" id="alLater" style="width:100%;margin-top:.5rem">Maybe later</button>
    <p class="fine">No automatic charges. Secure payment by Paystack.</p>`;
  icons(); $("alLater").onclick = closeAll;
  $("alSub").onclick = () => { closeAll(); openPaywall(null, () => { $("alertModal").classList.remove("hidden"); renderAlertForm(pre); }); };
}
function renderAlertForm(pre) {
  $("alertBody").innerHTML = `<h2>Get notified</h2><p class="sub">We send one email a day when new opportunities match.</p><div id="alMsg" class="message hidden"></div>${NiaAlerts.formHtml(pre)}<button class="btn btn-submit" id="alSave">Save alert</button>`;
  $("alSave").onclick = async () => {
    $("alSave").disabled = true; const { error } = await NiaAlerts.save(sb, state.user.id, NiaAlerts.read($("alertBody"))); $("alSave").disabled = false;
    if (error) { const m = $("alMsg"); m.className = "message error"; m.textContent = error.message; return; }
    closeAll(); toast("Alert saved. We will email you when something matches.");
  };
}


document.addEventListener("click", (e) => {
  const apply = e.target.closest(".post [data-apply]");
  if (apply) { e.stopPropagation(); return openApply(find(apply.dataset.apply)?.id); }
  const b = e.target.closest("[data-share]"); if (!b) return;
  e.stopPropagation();
  const o = find(b.dataset.share); if (!o) return;
  const link = new URL("/listing/listing.html?id=" + encodeURIComponent(o.id), location.href).href;
  window.open("https://wa.me/?text=" + encodeURIComponent(`${o.title} at ${o.company}\n${link}`), "_blank", "noopener");
}, true);

// Records one visit per student per day, for the admin traction figures.
if (sb) sb.auth.getSession().then(({ data }) => data.session && sb.rpc("touch_activity").then(() => {}));
