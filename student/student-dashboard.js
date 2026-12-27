const sb = window.supabase ? window.supabase.createClient(GATEWAY_URL, EDGE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }) : null;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const icons = () => window.__icons && window.__icons();
const TYPE_ICON = { job: "briefcase", internship: "graduation-cap", attachment: "building-2" };
const TYPES = ["All", "Job", "Internship", "Attachment"], PAGE = 12, NONE = "00000000-0000-0000-0000-000000000000";
const REASONS = { scam: "Looks like a scam", asks_for_payment: "Asks for payment", misleading: "Misleading or inaccurate", expired: "Already closed or expired", other: "Something else" };
const state = { user: null, profile: null, staff: false, items: [], total: 0, applied: new Set(), saved: new Set(), fields: {}, type: "All", current: null, seq: 0, subActive: false, required: false, plan: null, extra: false, mode: "", sort: "new", selected: null };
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
const closeAll = () => ["jobModal", "applyModal", "reportModal", "payModal", "alertModal"].forEach((m) => $(m).classList.add("hidden"));

document.addEventListener("DOMContentLoaded", async () => {
  if (!sb) return;
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return (location.href = "/index.html");
  state.user = session.user;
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
  $("logoutBtn").onclick = async () => { await sb.auth.signOut(); location.href = "/index.html"; };

  $("chips").innerHTML = [...TYPES, "Saved"].map((t) => `<button type="button" class="chip${t === state.type ? " on" : ""}" data-t="${t}" aria-pressed="${t === state.type}">${t === "All" || t === "Saved" ? t : t + "s"}</button>`).join("");
  $("chips").onclick = (e) => { const b = e.target.closest(".chip"); if (!b) return; state.type = b.dataset.t; document.querySelectorAll("#chips .chip").forEach((c) => { c.classList.toggle("on", c === b); c.setAttribute("aria-pressed", c === b); }); loadFeed(true); };
  let t; const deb = () => { clearTimeout(t); t = setTimeout(() => loadFeed(true), 300); };
  const dot = () => $("searchClear").classList.toggle("hidden", !($("searchInput").value || $("locationFilterInput").value));
  $("searchInput").oninput = () => { dot(); deb(); }; $("locationFilterInput").oninput = () => { dot(); deb(); };
  $("searchClear").onclick = () => { $("searchInput").value = ""; $("locationFilterInput").value = ""; dot(); loadFeed(true); $("searchInput").focus(); };
  $("sortSel").onchange = () => { state.sort = $("sortSel").value; loadFeed(true); };
  $("workSel").onchange = () => { state.mode = $("workSel").value; loadFeed(true); };
  // Search is tucked away until the search icon is used (bottom bar on phones, top bar on computers).
  const searching = () => !$("searchBar").classList.contains("hidden");
  $("searchToggle").onclick = () => toggleSearch(!searching());
  if ($("searchInput").value || $("locationFilterInput").value) toggleSearch(true, false);
  window.NiaSearch = { toggle: () => { const on = !searching(); if (on) window.scrollTo({ top: 0 }); toggleSearch(on); } };
  $("searchBar").addEventListener("keydown", (e) => { if (e.key === "Escape") toggleSearch(false); });
  const toSearch = () => { if (location.hash === "#search") { toggleSearch(true); history.replaceState(null, "", location.pathname); } };
  window.addEventListener("hashchange", toSearch); toSearch();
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
  $("jobClose").onclick = closeAll;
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
  state.extra = !wm.error; $("workSel").classList.toggle("hidden", !state.extra);
  loadFeed(true).then(openChosenJob); icons();
  if (window.NiaOnboard) NiaOnboard.start({ sb, user: state.user, profile: state.profile, staff: state.staff, onSaved: (p) => Object.assign(state.profile, p), showMatches: applyPreferences });
});

async function loadFeed(reset) {
  const my = ++state.seq;
  if (reset) { state.items = []; state.selected = null; $("feed").innerHTML = `<div class="skel"></div><div class="skel"></div><div class="skel"></div>`; $("pane").innerHTML = ""; $("moreBtn").classList.add("hidden"); $("count").textContent = "Loading…"; }
  const from = state.items.length, saved = state.type === "Saved";
  let q = sb.from("opportunities").select("*", { count: "exact" });
  q = state.sort === "closing" ? q.order("deadline", { ascending: true, nullsFirst: false }).order("created_at", { ascending: false }) : q.order("featured", { ascending: false }).order("created_at", { ascending: false });
  q = q.range(from, from + PAGE - 1);
  // Closed and expired listings stay out of the feed. Saved keeps them so nothing you saved vanishes.
  if (saved) q = q.in("id", state.saved.size ? [...state.saved] : [NONE]);
  else q = q.eq("status", "published").or(`deadline.is.null,deadline.gt.${new Date().toISOString()}`);
  if (!saved && state.type !== "All") q = q.ilike("type", state.type);
  if (state.mode && state.extra) q = q.eq("work_mode", state.mode);
  const s = clean($("searchInput").value), l = clean($("locationFilterInput").value);
  if (s) q = q.or(`title.ilike.%${s}%,company.ilike.%${s}%`);
  if (l) q = q.ilike("location", `%${l}%`);
  const { data, count, error } = await q; if (my !== state.seq) return;
  if (error) { $("count").textContent = ""; $("feed").innerHTML = `<div class="empty">Could not load opportunities. Please refresh.</div>`; return; }
  state.items = state.items.concat(data || []); state.total = count ?? state.items.length; render();
  if (reset && state.total === 0 && !saved) maybeAutoAlert();
}

function render() {
  const saved = state.type === "Saved";
  $("count").textContent = `${state.total} ${saved ? "saved" : "open"} ${state.total === 1 ? "opportunity" : "opportunities"}`;
  $("feed").innerHTML = state.items.length ? state.items.map(card).join("") : `<div class="empty"><i data-lucide="${saved ? "bookmark" : "search-x"}" class="icon"></i><p>${saved ? "You haven't saved anything yet." : "No opportunities match your filters."}</p></div>`;
  $("moreBtn").classList.toggle("hidden", state.items.length >= state.total); $("alertCta").classList.toggle("hidden", state.staff);
  $("split").classList.toggle("none", !state.items.length);
  // On a wide screen the first job is shown beside the list. It is not counted as a view until chosen.
  if (wide() && state.items.length) showInPane(state.items.find((x) => String(x.id) === state.selected) || state.items[0]);
  else $("pane").innerHTML = "";
  icons();
}

function card(o) {
  const done = state.applied.has(o.id), open = isOpen(o), sv = state.saved.has(o.id), soon = closingLabel(o);
  const bit = (icon, text) => (text ? `<span><i data-lucide="${icon}" class="icon"></i>${esc(text)}</span>` : "");
  return `<article class="job" data-id="${esc(o.id)}"><div class="job-top">${coHtml(o)}<div class="jt"><h3><button type="button" class="job-link" data-view="${esc(o.id)}">${esc(o.title)}</button></h3><div class="company">${esc(o.company)}</div></div>
    <button type="button" class="tool${sv ? " on" : ""}" data-save="${esc(o.id)}" aria-label="${sv ? "Remove from saved" : "Save listing"}" title="${sv ? "Saved" : "Save"}"><i data-lucide="bookmark" class="icon"></i></button></div>
    <div class="meta">${bit("map-pin", o.location)}${bit("tag", o.type)}${bit("monitor", o.work_mode)}${bit("banknote", o.pay)}</div>
    <div class="job-foot"><span class="tags">${done ? `<span class="badge"><i data-lucide="check" class="icon"></i> Applied</span>` : ""}${!open ? `<span class="badge gray">Closed</span>` : soon ? `<span class="badge amber">${soon}</span>` : ""}${o.verified_at ? `<span class="badge"><i data-lucide="badge-check" class="icon"></i> Verified</span>` : ""}${o.featured ? `<span class="badge gray">Featured</span>` : ""}</span><small>${open && o.deadline && !soon ? "Closes " + day(o.deadline) : ago(o.created_at)}</small></div></article>`;
}

function jobHtml(o, titleId) {
  const sv = state.saved.has(o.id), asks = (o.required_fields || []).map((k) => state.fields[k]?.label).filter(Boolean);
  const facts = [["Location", o.location], ["Type", o.type], ...(state.extra ? [["Work mode", o.work_mode || "Not stated"], ["Pay or stipend", o.pay || "Not stated"], ["Duration", o.duration || "Not stated"]] : []), ["Closes", o.deadline ? day(o.deadline, true) : "No deadline given"], ["Posted", ago(o.created_at)]];
  return `<div class="job-top">${coHtml(o)}<div class="jt"><h2 id="${titleId}">${esc(o.title)}</h2><div class="company">${esc(o.company)}</div></div></div>
    <div class="job-tools"><button type="button" class="btn btn-ghost btn-sm" data-save="${esc(o.id)}" aria-pressed="${sv}"><i data-lucide="bookmark" class="icon"></i> ${sv ? "Saved" : "Save"}</button><button type="button" class="btn btn-ghost btn-sm" data-share="${esc(o.id)}"><i data-lucide="share-2" class="icon"></i> Share</button><button type="button" class="btn btn-ghost btn-sm" data-report="${esc(o.id)}"><i data-lucide="flag" class="icon"></i> Report</button></div>
    <dl class="facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
    ${o.verified_at ? `<p class="job-ver"><span class="badge"><i data-lucide="badge-check" class="icon"></i> Verified ${day(o.verified_at, true)}</span>${/^https?:\/\//i.test(o.source_url || "") ? ` <a href="${esc(o.source_url)}" target="_blank" rel="noopener noreferrer">View source</a>` : ""}</p>` : ""}
    <h3>About this opportunity</h3><p class="job-desc">${esc(o.description)}</p>
    ${asks.length ? `<h3>You will be asked for</h3><ul class="job-asks">${asks.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>` : ""}
    <div data-emp></div>
    <p class="fine">Never pay an employer to be considered. If a listing asks for money, report it.</p>`;
}
const barHtml = (o) => (state.applied.has(o.id) ? `<span class="applied-note"><span class="badge"><i data-lucide="check" class="icon"></i> Applied</span> <a href="/student/student-profile.html#applications">Track your application</a></span>` : isOpen(o) ? `<button class="btn btn-primary btn-lg" data-apply="${esc(o.id)}">Apply <i data-lucide="arrow-right" class="icon"></i></button>` : `<span class="badge gray">Closed</span>`);
function wireBar(box, o) { const b = box.querySelector("[data-apply]"); if (b) b.onclick = () => { closeAll(); openApply(o.id); }; }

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
  const o = state.items.find((x) => String(x.id) === String(id)); if (!o) return;
  wide() ? showInPane(o) : showInModal(o);
  // Counts one view per student per day for the employer's figures (needs database/database-06-employer-workspace.sql; otherwise does nothing).
  if (!state.staff) sb.rpc("log_listing_view", { p_id: String(o.id) }).then(() => {}, () => {});
}
// Shows or hides the role and location fields. Hiding them also clears them, so nothing filters unseen.
function toggleSearch(on, focus = true) {
  const had = $("searchInput").value || $("locationFilterInput").value;
  $("searchBar").classList.toggle("hidden", !on);
  document.querySelectorAll('#searchToggle, .bn [data-k="search"]').forEach((b) => { b.setAttribute("aria-expanded", on); b.classList.toggle("active", on); });
  if (on) { if (focus) $("searchInput").focus(); return; }
  if (had) { $("searchInput").value = ""; $("locationFilterInput").value = ""; $("searchClear").classList.add("hidden"); loadFeed(true); }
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
  $("searchClear").classList.toggle("hidden", !(p.keyword || p.location)); if (p.keyword || p.location) toggleSearch(true, false); loadFeed(true);
}

async function toggleSave(id) {
  const on = state.saved.has(id);
  const { error } = on ? await sb.from("saved_listings").delete().match({ user_id: state.user.id, opportunity_id: id }) : await sb.from("saved_listings").insert([{ user_id: state.user.id, opportunity_id: id }]);
  if (error) return toast(error.message);
  if (on) { state.saved.delete(id); if (state.type === "Saved") { state.items = state.items.filter((x) => x.id !== id); state.total = Math.max(0, state.total - 1); } } else state.saved.add(id);
  const open = !$("jobModal").classList.contains("hidden") && state.items.find((x) => String(x.id) === state.selected);
  render(); if (open) showInModal(open); toast(on ? "Removed from saved." : "Saved.");
}

function openReport(id) {
  if (state.staff) return toast("Use the admin console to manage listings.");
  const o = state.items.find((x) => x.id === id); if (!o) return;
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
  const o = state.items.find((x) => x.id === id); if (!o) return;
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
  const b = e.target.closest("[data-share]"); if (!b) return;
  const o = state.items.find((x) => String(x.id) === b.dataset.share); if (!o) return;
  const link = new URL("/listing/listing.html?id=" + encodeURIComponent(o.id), location.href).href;
  window.open("https://wa.me/?text=" + encodeURIComponent(`${o.title} at ${o.company}\n${link}`), "_blank", "noopener");
});

// Records one visit per student per day, for the admin traction figures.
if (sb) sb.auth.getSession().then(({ data }) => data.session && sb.rpc("touch_activity").then(() => {}));
