const sb = window.supabase ? window.supabase.createClient(GATEWAY_URL, EDGE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }) : null;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const icons = () => window.__icons && window.__icons();
const dt = (d) => new Date(d).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" });
const HELP_EMAIL = "nia.platform.ke@gmail.com";
const ST = ["reviewing", "shortlisted", "contacted", "rejected"];
const STAGE = { new: "New", reviewing: "In review", shortlisted: "Shortlisted", contacted: "Contacted", rejected: "Not selected" };
const LS = { pending: "Awaiting approval", published: "Live", closed: "Closed", draft: "Draft", declined: "Declined", archived: "Archived" };
const badge = (s, l) => `<span class="badge b-${esc(s)}">${esc(l || s)}</span>`;
const stageOf = (a) => (ST.includes(a.status) ? a.status : "new");
const stars = (n) => (n ? "★".repeat(n) + "☆".repeat(5 - n) : "");
let user, profile = {}, ep = null, fields = [], listings = [], drafts = [], apps = [], people = {}, notes = {}, declined = {}, stats = {};
let DB = { p3: false, archive: false, extra: false }, preset = {};
// repaint redraws the page behind a window without resetting its filters. leave runs when a window is dismissed.
let repaint = () => {}, leave = null;

function toast(t) { document.querySelectorAll(".toast").forEach((x) => x.remove()); const d = document.createElement("div"); d.className = "toast"; d.setAttribute("role", "status"); d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 3200); }
function undoToast(text, undo) {
  document.querySelectorAll(".toast").forEach((t) => t.remove());
  const d = document.createElement("div"); d.className = "toast undo"; d.setAttribute("role", "status");
  d.innerHTML = `<span>${esc(text)}</span><button type="button">Undo</button>`; document.body.appendChild(d);
  const timer = setTimeout(() => d.remove(), 8000);
  d.querySelector("button").onclick = async () => { clearTimeout(timer); d.remove(); await undo(); };
}
function openModal(h) { leave = null; $("modalBody").innerHTML = h; $("modalBody").onclick = null; $("modal").classList.remove("hidden"); $("modalBody").scrollTop = 0; icons(); }
function closeModal() { $("modal").classList.add("hidden"); }
async function dismiss() { const f = leave; leave = null; if (f && !(await f())) return; closeModal(); }
const closeBtn = `<button class="close-btn" id="x" aria-label="Close"><i data-lucide="x" class="icon"></i></button>`;
function confirmBox(title, msg, ok) { return new Promise((res) => { openModal(`<h2>${esc(title)}</h2><p class="sub">${esc(msg)}</p><button class="btn btn-danger" id="cY" style="width:100%">${esc(ok)}</button><button class="btn btn-ghost" id="cN">Cancel</button>`); $("cY").onclick = () => { closeModal(); res(true); }; $("cN").onclick = () => { closeModal(); res(false); }; }); }
const fail = (id, t) => { const m = $(id); m.className = "message error"; m.textContent = t; };
const resumePath = (v) => (v && /^https?:/.test(v) ? (v.includes("/object/public/resumes/") ? decodeURIComponent(v.split("/object/public/resumes/")[1].split("?")[0]) : null) : v || null);
const logoPath = (u) => (u && !u.includes("/brand-") && u.includes("/object/public/listing-logos/") ? decodeURIComponent(u.split("/object/public/listing-logos/")[1].split("?")[0]) : null);

// The "⋯" menu. items: [icon, label, run, danger]
const closePop = () => $("navPop")?.classList.add("hidden");
function rowMenu(btn, items) {
  const pop = $("navPop");
  pop.innerHTML = items.map((i, n) => `<button type="button" class="pm ${i[3] ? "d" : ""}" data-n="${n}"><i data-lucide="${i[0]}" class="icon"></i>${i[1]}</button>`).join("");
  pop.classList.remove("hidden"); icons();
  const r = btn.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
  pop.style.left = Math.max(8, Math.min(r.right - w, innerWidth - w - 8)) + "px"; pop.style.top = (r.bottom + h + 12 > innerHeight ? Math.max(8, r.top - h - 6) : r.bottom + 6) + "px";
  pop.onclick = (e) => { e.stopPropagation(); const b = e.target.closest("[data-n]"); if (!b) return; closePop(); items[b.dataset.n][2](); };
}

/* ---------- Start-up and navigation ---------- */
const pilot = () => !!window.NiaPilot?.on;
const NAV = [["home", "Home", "layout-dashboard"], ["listings", "Listings", "briefcase"], ["applicants", "Applicants", "inbox"], ["messages", "Messages", "mail"], ["profile", "Profile", "building-2"]];
document.addEventListener("DOMContentLoaded", async () => {
  if (!sb) return;
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return (location.href = "/index.html");
  user = session.user;
  const { data: p } = await sb.from("profiles").select("role,status,full_name").eq("id", user.id).maybeSingle();
  if (p?.status === "banned") { await sb.auth.signOut(); return (location.href = "/index.html"); }
  if (["admin", "moderator"].includes(p?.role)) return (location.href = "/admin/admin.html");
  profile = p || {};
  $("modal").onclick = (e) => { if (e.target === $("modal")) dismiss(); };
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { dismiss(); closePop(); }
    else if (e.key === "Enter" && e.target.matches("[data-a],[data-msg]")) e.target.click();
  });
  document.addEventListener("click", (e) => { closePop(); if (e.target.closest("[data-out]")) signOut(); });
  window.addEventListener("resize", closePop);
  await window.NiaPilot?.ready;
  if (pilot()) NAV.find((n) => n[0] === "applicants")[1] = "Past applicants";
  const [r, f] = await Promise.all([sb.from("employer_profiles").select("*").eq("user_id", user.id).maybeSingle(), sb.from("application_fields").select("*").eq("active", true).order("sort_order")]);
  ep = r.data; fields = f.data || []; render();
});
async function signOut() { await sb.auth.signOut(); location.href = "/index.html"; }

function info(icon, title, text, extra = "") { $("view").innerHTML = `<div class="emp-card"><div class="emp-ic"><i data-lucide="${icon}" class="icon"></i></div><h2>${esc(title)}</h2><p class="sub">${text}</p>${extra}<p class="emp-foot"><a href="mailto:${HELP_EMAIL}">Get help</a> · <button type="button" data-out>Sign out</button></p></div>`; icons(); }
async function render() {
  const inside = ep && ep.status === "approved" && profile.role === "employer";
  $("side").classList.toggle("hidden", !inside); $("shell").classList.toggle("bare", !inside);
  if (!ep || ep.status === "rejected") return applyView();
  if (ep.status === "pending") return info("clock", "Application received", "We are reviewing your organisation. You will get a notification here once it is approved.");
  if (!inside) return info("clock", "Almost there", "Your account is being set up. Please refresh in a moment.");
  const [n, a] = await Promise.all([sb.from("applicant_notes").select("application_id").limit(1), sb.from("opportunities").select("archived_at").limit(1)]);
  const x = await sb.from("opportunities").select("work_mode").limit(1);
  DB = { p3: !n.error, archive: !a.error, extra: !x.error };
  await NiaMedia.ready(sb);
  $("nav").innerHTML = NAV.map(([v, label, icon]) => `<a href="#${v}" data-v="${v}"><i data-lucide="${icon}" class="icon"></i><span>${label}</span><b class="nbadge" data-badge="${v}" hidden></b></a>`).join("") +
    `<span class="sp"></span><a class="d-only" href="#account" data-v="account"><i data-lucide="settings" class="icon"></i><span>Account</span></a><a class="d-only" href="mailto:${HELP_EMAIL}"><i data-lucide="life-buoy" class="icon"></i><span>Help</span></a><button type="button" class="d-only" data-out><i data-lucide="log-out" class="icon"></i><span>Sign out</span></button>`;
  window.addEventListener("hashchange", route); route();
}

const hashParts = () => location.hash.slice(1).split("/");
const views = { home: homeView, listings: listingsView, applicants: applicantsView, messages: messagesView, profile: profileView, account: accountView };
let run = 0;
async function route() {
  let [v, arg] = hashParts(); if (!views[v]) v = "home";
  const mine = ++run;
  document.querySelectorAll("#nav a[data-v]").forEach((a) => a.classList.toggle("on", a.dataset.v === v || (v === "account" && a.dataset.v === "profile" && innerWidth <= 860)));
  closePop(); closeModal(); leave = null; repaint = () => {}; $("view").onclick = null; $("view").onchange = null;
  $("view").innerHTML = `<div class="page-bar"><h1>${esc(v === "home" ? ep.org_name : v[0].toUpperCase() + v.slice(1))}</h1><button class="rfb" id="rf" aria-label="Refresh" title="Refresh"><i data-lucide="refresh-cw" class="icon"></i></button></div><div id="pane">${NiaUI.skeleton()}</div>`;
  $("rf").onclick = async () => { const r = await sb.from("employer_profiles").select("*").eq("user_id", user.id).maybeSingle(); if (r.data) ep = r.data; if (ep.status !== "approved") return render(); route(); };
  icons(); window.scrollTo(0, 0);
  try { await load(); if (mine !== run) return; paintBadges(); await views[v](arg); } catch (e) { if (mine === run) $("pane").innerHTML = `<div class="empty">Something went wrong: ${esc(e.message)}</div>`; }
  icons();
}
const go = (hash) => { if (location.hash === "#" + hash) route(); else location.hash = hash; };

/* ---------- Data ---------- */
async function load() {
  const none = Promise.resolve({ data: [] });
  const [ls, rv, dr, nt, st] = await Promise.all([
    sb.from("opportunities").select("*").eq("employer_id", user.id).order("created_at", { ascending: false }),
    sb.from("listing_reviews").select("opportunity_id,reason,created_at").order("created_at"),
    DB.p3 ? sb.from("listing_drafts").select("*").order("updated_at", { ascending: false }) : none,
    DB.p3 ? sb.from("applicant_notes").select("application_id,rating,note") : none,
    DB.p3 ? sb.rpc("employer_listing_stats") : none,
  ]);
  if (ls.error) throw ls.error;
  listings = ls.data || []; drafts = dr.data || [];
  declined = Object.fromEntries((rv.data || []).map((x) => [String(x.opportunity_id), x.reason]));
  notes = Object.fromEntries((nt.data || []).map((x) => [String(x.application_id), x]));
  stats = Object.fromEntries((st.data || []).map((x) => [String(x.opportunity_id), x]));
  const ap = listings.length ? await sb.from("applications").select("*").in("opportunity_id", listings.map((o) => o.id)).neq("status", "withdrawn").order("created_at", { ascending: false }) : { data: [] };
  if (ap.error) throw ap.error;
  apps = ap.data || [];
  const ids = [...new Set(apps.map((a) => a.user_id))];
  const pr = ids.length ? (await sb.from("profiles").select("id,full_name,phone,whatsapp,county,institution,course,resume_url").in("id", ids)).data || [] : [];
  people = Object.fromEntries(pr.map((x) => [x.id, x]));
}
const person = (a) => people[a.user_id] || {};
const nameOf = (a) => person(a).full_name || a.user_email;
const listingOf = (a) => listings.find((o) => o.id === a.opportunity_id) || {};
const appsFor = (o) => apps.filter((a) => a.opportunity_id === o.id);
const stateOf = (o) => (o.archived_at ? "archived" : o.status === "closed" && declined[o.id] ? "declined" : o.status);
const stateBadge = (o) => { const s = stateOf(o); return badge({ published: "live", pending: "open", declined: "rejected", archived: "off" }[s] || s, LS[s]); };
const daysSince = (d) => Math.floor((Date.now() - new Date(d)) / 864e5);
const waitingLong = () => apps.filter((a) => stageOf(a) === "new" && daysSince(a.created_at) >= 7);
const closingSoon = () => listings.filter((o) => o.status === "published" && o.deadline && new Date(o.deadline) > new Date() && new Date(o.deadline) - Date.now() < 7 * 864e5);
function paintBadges() {
  const all = { applicants: apps.filter((a) => stageOf(a) === "new").length, listings: listings.filter((o) => stateOf(o) === "declined").length };
  document.querySelectorAll("#nav [data-badge]").forEach((b) => { const n = all[b.dataset.badge] || 0; b.textContent = n > 99 ? "99+" : n; b.hidden = !n; });
}
const needSql = () => (DB.p3 ? "" : `<div class="message error">Drafts, notes, views and templates are not switched on yet. Please ask Nia support.</div>`);

/* ---------- Home ---------- */
function homeView() {
  repaint = () => { homeView(); paintBadges(); icons(); };
  const live = listings.filter((o) => o.status === "published").length, fresh = apps.filter((a) => stageOf(a) === "new").length, late = waitingLong(), soon = closingSoon(), turned = listings.filter((o) => stateOf(o) === "declined");
  const tile = (icon, label, value, note, href) => `<a class="stat" href="#${href}"><div class="l"><i data-lucide="${icon}" class="icon"></i>${label}</div><div class="v">${value}</div><div class="n">${note}</div></a>`;
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const todo = [
    late.length && ["clock", plural(late.length, "applicant has", "applicants have") + " waited over 7 days", "Reply or update their status", "late", "Review"],
    turned.length && ["circle-alert", plural(turned.length, "listing was", "listings were") + " not approved", "See why, fix and resubmit", "declined", "View"],
    soon.length && ["calendar", plural(soon.length, "listing closes", "listings close") + " within 7 days", soon.map((o) => o.title).join(", "), "soon", "View"],
    drafts.length && ["file-pen", plural(drafts.length, "draft", "drafts") + " not submitted", "Finish and send for review", "drafts", "Open"],
  ].filter(Boolean);
  const shown = listings.filter((o) => !o.archived_at && o.status !== "pending" && !declined[o.id]).slice(0, 8);
  $("pane").innerHTML = `${needSql()}${pilot() ? `<div class="warn"><b>Pilot:</b> students apply directly with your organisation, so no new applications arrive here. Email your application link or address to <a href="mailto:${HELP_EMAIL}">${HELP_EMAIL}</a> so we can add it to your listing.</div>` : ""}<div class="stats">${tile("briefcase", "Live listings", live, plural(listings.filter((o) => o.status === "pending").length, "awaiting approval", "awaiting approval"), "listings")}${tile("user-plus", "New applicants", fresh, apps.length + " in total", "applicants")}${tile("clock", "Waiting over 7 days", late.length, late.length ? "Needs a reply" : "All caught up", "applicants")}${tile("calendar", "Closing soon", soon.length, "next 7 days", "listings")}</div>
    <div class="panel attn"><h2>Needs attention</h2>${todo.map(([icon, title, note, key, label]) => `<div class="attn-row"><i data-lucide="${icon}" class="icon"></i><div><b>${esc(title)}</b><span>${esc(note)}</span></div><button class="btn btn-ghost btn-sm" data-do="${key}">${label}</button></div>`).join("") || `<p class="attn-ok">Nothing needs you right now.</p>`}</div>
    <div class="cols"><div class="panel"><h2>Listing performance</h2>${shown.length ? `<table class="perf"><tr><th>Listing</th><th>Views</th><th>Saves</th><th>Applicants</th></tr>${shown.map((o) => `<tr><td>${esc(o.title)}</td><td>${stats[o.id]?.views ?? "–"}</td><td>${stats[o.id]?.saves ?? "–"}</td><td><a class="lnk" href="#applicants/${esc(o.id)}">${appsFor(o).length}</a></td></tr>`).join("")}</table><p class="none">Views count each signed-in student once a day.</p>` : `<p class="none">Figures appear once a listing is live.</p>`}</div>
    <div class="panel"><h2>Latest applicants</h2>${apps.slice(0, 5).map((a) => `<div class="li" data-a="${esc(a.id)}" role="button" tabindex="0"><div><b>${esc(nameOf(a))}</b><span>${esc(listingOf(a).title || "")} · ${dt(a.created_at)}</span></div>${badge(stageOf(a), STAGE[stageOf(a)])}</div>`).join("") || `<p class="none">No applicants yet.</p>`}<button class="btn btn-green" id="np" style="width:100%;margin-top:.6rem"><i data-lucide="plus" class="icon"></i> Post a listing</button></div></div>`;
  $("np").onclick = () => listingForm();
  $("view").onclick = (e) => {
    const d = e.target.closest("[data-do]")?.dataset.do, a = e.target.closest("[data-a]");
    if (a) return detail(apps.slice(0, 5), a.dataset.a);
    if (d === "late") { preset = { late: true }; go("applicants"); }
    else if (d === "declined") { preset = { tab: "closed" }; go("listings"); }
    else if (d === "soon") { preset = { tab: "active" }; go("listings"); }
    else if (d === "drafts") { preset = { tab: "drafts" }; go("listings"); }
  };
}

/* ---------- Listings ---------- */
let listTab = "active";
function listingsView() {
  if (preset.tab) listTab = preset.tab; preset = {};
  const groups = {
    active: listings.filter((o) => !o.archived_at && ["published", "pending"].includes(o.status)),
    ...(DB.p3 ? { drafts } : {}),
    closed: listings.filter((o) => !o.archived_at && !["published", "pending"].includes(o.status)),
    ...(DB.archive ? { archived: listings.filter((o) => o.archived_at) } : {}),
  };
  if (!groups[listTab]) listTab = "active";
  const names = { active: "Active", drafts: "Drafts", closed: "Closed", archived: "Archived" };
  const row = (o) => { const n = appsFor(o).length, fresh = appsFor(o).filter((a) => stageOf(a) === "new").length, turned = stateOf(o) === "declined";
    return `<div class="r"><div class="grow"><h3>${esc(o.title)}</h3><p>${esc(o.location)} · ${esc(o.type)}${o.deadline ? " · closes " + dt(o.deadline) : ""}${DB.p3 ? ` · ${stats[o.id]?.views ?? 0} views · ${stats[o.id]?.saves ?? 0} saves` : ""}</p>${turned ? `<p class="why"><b>Not approved:</b> ${esc(declined[o.id])}</p>` : ""}</div>
      <a class="count-link" href="#applicants/${esc(o.id)}"><b>${n}</b> applicant${n === 1 ? "" : "s"}${fresh ? `<i>${fresh} new</i>` : ""}</a>${stateBadge(o)}
      <div class="acts">${turned ? `<button class="btn btn-green btn-sm" data-fix="${esc(o.id)}">Fix and resubmit</button>` : `<a class="btn btn-ghost btn-sm" href="#applicants/${esc(o.id)}">View applicants</a>`}<button class="ib" data-more="${esc(o.id)}" aria-label="More actions" title="More actions"><i data-lucide="more-horizontal" class="icon"></i></button></div></div>`; };
  const draftRow = (d) => `<div class="r"><div class="grow"><h3>${esc(d.data.title || "Untitled draft")}</h3><p>Saved ${dt(d.updated_at)} · only you can see this</p></div>${badge("draft", "Draft")}<div class="acts"><button class="btn btn-ghost btn-sm" data-draft="${esc(d.id)}">Continue</button><button class="ib d" data-drop="${esc(d.id)}" aria-label="Delete draft" title="Delete draft"><i data-lucide="trash-2" class="icon"></i></button></div></div>`;
  const empties = { active: "No active listings. Post one and it goes live after a quick review.", drafts: "No drafts.", closed: "Nothing closed.", archived: "Nothing archived." };
  $("pane").innerHTML = `${needSql()}<div class="bar" style="justify-content:space-between;align-items:center"><div class="chips" style="margin:0">${Object.keys(groups).map((k) => `<button class="chip ${k === listTab ? "on" : ""}" data-tab="${k}">${names[k]} (${groups[k].length})</button>`).join("")}</div><button class="btn btn-green" id="np"><i data-lucide="plus" class="icon"></i> Post a listing</button></div>
    <div class="rows">${groups[listTab].map(listTab === "drafts" ? draftRow : row).join("") || `<div class="empty">${empties[listTab]}</div>`}</div>`;
  icons(); $("np").onclick = () => listingForm();
  $("view").onclick = async (e) => {
    const b = e.target.closest("button[data-tab],button[data-more],button[data-fix],button[data-draft],button[data-drop]"); if (!b) return;
    const d = b.dataset, find = (id) => listings.find((o) => String(o.id) === id);
    if (d.tab) { listTab = d.tab; return listingsView(); }
    if (d.more) { e.stopPropagation(); return listingMenu(b, find(d.more)); }
    if (d.fix) return listingForm({ ...find(d.fix), id: undefined }, { replaces: find(d.fix) });
    if (d.draft) { const x = drafts.find((y) => y.id === d.draft); return listingForm(x.data, { draft: x }); }
    if (d.drop && (await confirmBox("Delete this draft?", "It cannot be brought back.", "Delete"))) { const gone = drafts.find((y) => String(y.id) === d.drop); const { error } = await sb.from("listing_drafts").delete().eq("id", d.drop); if (error) return toast(error.message); NiaMedia.cleanup(sb, gone?.data?.media); toast("Draft deleted."); route(); }
  };
}
async function setListing(o, patch) {
  const { data, error } = await sb.from("opportunities").update(patch).eq("id", o.id).select("id,status").maybeSingle();
  if (error) { toast(error.message); return false; }
  if (!data) { toast("That change was not allowed."); return false; }
  // Archiving must not reopen a listing, whatever the database does on an edit.
  if (patch.archived_at && data.status !== "closed") await sb.from("opportunities").update({ status: "closed" }).eq("id", o.id);
  return true;
}
function listingMenu(btn, o) {
  const items = [["eye", "Preview", () => preview(o)]];
  if (!o.archived_at) {
    if (stateOf(o) !== "declined") items.push(["pencil", "Edit", () => listingForm(o)]);
    items.push(["copy", "Reuse", () => listingForm({ ...o, id: undefined, deadline: null, logo_url: null })]);
    if (["published", "pending"].includes(o.status)) items.push(["lock", "Close", async () => {
      if (!(await confirmBox("Close this listing?", "Students will no longer be able to apply. Reopening it needs a new review.", "Close listing"))) return;
      if (await setListing(o, { status: "closed" })) { toast("Listing closed."); route(); }
    }]);
    if (o.status === "closed" && DB.archive) items.push(["archive", "Archive", async () => {
      if (!(await setListing(o, { archived_at: new Date().toISOString() }))) return;
      await route(); undoToast("Listing archived.", async () => { if (await setListing(o, { archived_at: null })) route(); });
    }]);
  } else {
    items.push(["archive-restore", "Restore", async () => { if (await setListing(o, { archived_at: null })) { toast("Restored as closed."); route(); } }]);
  }
  if (o.archived_at || !DB.archive) items.push(["trash-2", "Delete…", async () => {
    if (!(await confirmBox("Delete listing for good?", `"${o.title}" and its applications will be removed. This cannot be undone.`, "Delete"))) return;
    const p = logoPath(o.logo_url); const { error } = await sb.from("opportunities").delete().eq("id", o.id); if (error) return toast(error.message); NiaMedia.cleanup(sb, o.media);
    if (p && !listings.some((x) => x.id !== o.id && x.logo_url === o.logo_url)) sb.storage.from("listing-logos").remove([p]); toast("Deleted."); route();
  }, true]);
  rowMenu(btn, items);
}

function listingCard(o) {
  const logo = /^https?:\/\//i.test(o.logo_url || "") ? `<img src="${esc(o.logo_url)}" alt="">` : `<span>${esc((o.company || "?")[0])}</span>`;
  const asks = (o.required_fields || []).map((k) => fields.find((f) => f.key === k)?.label || k).join(", ");
  return `<div class="preview"><div class="pv-top">${logo}<div><h3>${esc(o.title || "Untitled")}</h3><p>${esc(o.company)}</p></div></div><p class="pv-meta">${esc(o.location)} · ${esc(o.type)} · ${o.deadline ? "closes " + dt(o.deadline) : "no closing date"}</p><p class="pv-body">${esc(o.description)}</p>${NiaMedia.show(o.media)}</div><dl class="dl">${DB.extra ? `<dt>Work mode</dt><dd>${esc(o.work_mode || "Not stated")}</dd><dt>Pay or stipend</dt><dd>${esc(o.pay || "Not stated")}</dd><dt>Duration</dt><dd>${esc(o.duration || "Not stated")}</dd>` : ""}${pilot() ? "" : `<dt>Asks applicants for</dt><dd>${esc(asks || "Nothing extra")}</dd>`}</dl>`;
}
function preview(o) { openModal(`${closeBtn}<h2>Listing preview</h2><p class="sub">As students see it.</p>${listingCard(o)}`); $("x").onclick = closeModal; }

// o: values to fill in. opts.draft: the saved draft being continued. opts.replaces: a declined listing being fixed.
function listingForm(o = {}, opts = {}) {
  const req = new Set(o.required_fields || []), editing = !!o.id;
  let draft = opts.draft || null;
  openModal(`${closeBtn}<h2>${editing ? "Edit listing" : "Post a listing"}</h2><p class="sub">${editing && o.status === "published" ? "Changing a live listing sends it for approval again." : "New listings go live after a quick review."}${pilot() ? " Put how to apply (a web address or email) in the description." : ""}</p>${opts.replaces ? `<div class="warn"><b>Why it was not approved:</b> ${esc(declined[opts.replaces.id])}</div>` : ""}<div id="fm" class="message hidden"></div>
  <form id="lf"><div class="form-group"><label for="lT">Title</label><input id="lT" name="title" required maxlength="120" value="${esc(o.title)}"></div>
  <div class="two"><div class="form-group"><label for="lC">Company shown to students</label><input id="lC" name="company" required value="${esc(o.company || ep.org_name)}"></div><div class="form-group"><label for="lL">Location</label><input id="lL" name="location" required value="${esc(o.location || (o.title ? "" : ep.location))}"></div></div>
  <div class="two"><div class="form-group"><label for="lY">Type</label><select id="lY" name="type">${["Job", "Internship", "Attachment"].map((t) => `<option ${o.type === t ? "selected" : ""}>${t}</option>`).join("")}</select></div><div class="form-group"><label for="lD">Application deadline (optional)</label><input id="lD" type="date" name="deadline" value="${o.deadline ? new Date(o.deadline).toLocaleDateString("en-CA", { timeZone: "Africa/Nairobi" }) : ""}"></div></div>
  ${DB.extra ? `<div class="two"><div class="form-group"><label for="lW">Work mode</label><select id="lW" name="work_mode"><option value="">Not stated</option>${["On site", "Hybrid", "Remote"].map((t) => `<option ${o.work_mode === t ? "selected" : ""}>${t}</option>`).join("")}</select></div><div class="form-group"><label for="lP">Pay or stipend</label><input id="lP" name="pay" maxlength="80" placeholder="e.g. KES 15,000 a month, or Unpaid" value="${esc(o.pay)}"></div></div><div class="form-group"><label for="lU">Duration (optional)</label><input id="lU" name="duration" maxlength="60" placeholder="e.g. 3 months, or Permanent" value="${esc(o.duration)}"></div>` : ""}
  <div class="form-group"><label for="lG">Logo (optional)</label>${!editing && ep.logo_url ? `<p class="sub">Your profile logo is used unless you choose another.</p>` : ""}${o.logo_url ? `<div style="display:flex;align-items:center;gap:.7rem;margin-bottom:.4rem"><img src="${esc(o.logo_url)}" alt="" style="width:44px;height:44px;object-fit:contain;border:1px solid var(--line);border-radius:10px"><label style="font-weight:500;font-size:.88rem"><input type="checkbox" name="rmlogo"> Remove logo</label></div>` : ""}<input id="lG" type="file" name="logo" accept="image/png,image/jpeg,image/webp"><small style="color:var(--mute)">PNG, JPG or WebP, up to 1 MB.</small></div>
  ${NiaMedia.field(o)}
  <div class="form-group"><label for="lB">Description</label><textarea id="lB" name="description" rows="5" required>${esc(o.description)}</textarea></div>
  <div class="form-group${pilot() ? " hidden" : ""}"><label>Details to collect from applicants</label><div class="checks2">${fields.map((f) => `<label><input type="checkbox" name="rf" value="${esc(f.key)}" ${req.has(f.key) ? "checked" : ""}> ${esc(f.label)}</label>`).join("")}</div></div>
  <p class="sub" style="font-size:.82rem">Never ask applicants to pay anything. Listings that ask for money are removed.</p>
  <div class="two-btn"><button type="button" class="btn btn-ghost" id="pv">Preview</button>${DB.p3 && !editing ? `<button type="button" class="btn btn-ghost" id="sd">Save draft</button>` : ""}</div>
  <button class="btn btn-submit" id="sv">${editing ? "Save changes" : "Submit for review"}</button></form><div id="pvBox" class="hidden"></div>`);
  $("x").onclick = closeModal;
  const read = () => {
    const f = new FormData($("lf")), dl = f.get("deadline"), text = (k) => String(f.get(k) || "").trim();
    return { f, row: { title: text("title"), company: text("company"), location: text("location"), type: f.get("type"), description: text("description"), deadline: dl ? new Date(dl + "T23:59:59+03:00").toISOString() : null, required_fields: f.getAll("rf"), ...(DB.extra ? { work_mode: text("work_mode") || null, pay: text("pay") || null, duration: text("duration") || null } : {}) } };
  };
  const bad = (t) => { fail("fm", t); $("sv").disabled = false; if ($("sd")) $("sd").disabled = false; $("modalBody").scrollTop = 0; };
  // Uploads the chosen logo, if any, and puts its address on the row.
  async function logo(f, row) {
    const file = f.get("logo");
    if (file && file.size) {
      const ext = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" }[file.type]; if (!ext) return "Logo must be a PNG, JPG or WebP image."; if (file.size > 1048576) return "Logo must be 1 MB or smaller.";
      const path = `${user.id}/${crypto.randomUUID()}.${ext}`, up = await sb.storage.from("listing-logos").upload(path, file, { contentType: file.type }); if (up.error) return "Logo upload failed: " + up.error.message;
      row.logo_url = sb.storage.from("listing-logos").getPublicUrl(path).data.publicUrl;
    } else if (f.get("rmlogo")) row.logo_url = null;
    else if (!editing) row.logo_url = o.logo_url || ep.logo_url || null;
    const md = await NiaMedia.save(sb, f); if (md.error) return md.error;
    if ("media" in md) row.media = md.media; else if (!editing && o.media) row.media = o.media;
    return null;
  }
  $("pv").onclick = () => {
    const { row } = read();
    $("lf").classList.add("hidden"); $("pvBox").classList.remove("hidden");
    $("pvBox").innerHTML = listingCard({ ...row, logo_url: o.logo_url || ep.logo_url, media: o.media }) + `<button type="button" class="btn btn-ghost" id="pvBack" style="width:100%">Back to editing</button>`;
    $("pvBack").onclick = () => { $("pvBox").classList.add("hidden"); $("lf").classList.remove("hidden"); };
  };
  if ($("sd")) $("sd").onclick = async () => {
    const { f, row } = read(); if (!row.title) return bad("Add a title to save a draft.");
    $("sd").disabled = true; const problem = await logo(f, row); if (problem) return bad(problem);
    const { error } = draft ? await sb.from("listing_drafts").update({ data: row, updated_at: new Date().toISOString() }).eq("id", draft.id) : await sb.from("listing_drafts").insert([{ data: row }]);
    if (error) return bad(error.message);
    if ("media" in row) NiaMedia.cleanup(sb, o.media, row.media);
    closeModal(); toast("Draft saved."); listTab = "drafts"; go("listings");
  };
  $("lf").onsubmit = async (e) => {
    e.preventDefault(); const { f, row } = read(); $("sv").disabled = true;
    const problem = await logo(f, row); if (problem) return bad(problem);
    const { error } = await (editing ? sb.from("opportunities").update(row).eq("id", o.id) : sb.from("opportunities").insert([{ ...row, status: "pending" }]));
    if (error) return bad(error.message);
    if ("media" in row) NiaMedia.cleanup(sb, o.media, row.media);
    const old = logoPath(o.logo_url); if (editing && old && (row.logo_url === null || (row.logo_url && row.logo_url !== o.logo_url))) sb.storage.from("listing-logos").remove([old]);
    if (draft) await sb.from("listing_drafts").delete().eq("id", draft.id);
    if (opts.replaces && DB.archive) await sb.from("opportunities").update({ archived_at: new Date().toISOString() }).eq("id", opts.replaces.id);
    closeModal(); toast(editing ? "Saved." : "Submitted. It goes live after review."); listTab = "active"; go("listings");
  };
}

/* ---------- Applicants ---------- */
let mode = "table";
function applicantsView(listingId) {
  const only = listings.find((o) => String(o.id) === listingId), start = preset; preset = {};
  const base = only ? appsFor(only) : apps;
  let rg = null, shown = base;
  const picked = new Set();
  if (!listings.length) { $("pane").innerHTML = `<div class="empty">No applicants yet. <a href="#listings">Post a listing</a> to start receiving them.</div>`; return; }
  $("pane").innerHTML = `${needSql()}<div class="toolbar ap-top"><select id="lsel" aria-label="Listing"><option value="">All listings</option>${listings.map((o) => `<option value="${esc(o.id)}" ${o === only ? "selected" : ""}>${esc(o.title)}</option>`).join("")}</select>
      <div class="seg2" role="group" aria-label="View"><button type="button" data-mode="table">List</button><button type="button" data-mode="board">Pipeline</button></div>
      <button type="button" class="btn btn-ghost m-filter" id="fb" aria-expanded="false"><i data-lucide="sliders-horizontal" class="icon"></i> Filters</button></div>
    <div class="toolbar filters-row" id="filters"><input id="fq" type="search" placeholder="Name, institution, course or county" aria-label="Search applicants"><select id="fs" aria-label="Status"><option value="">All statuses</option>${Object.entries(STAGE).map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select><label class="pick-all"><input type="checkbox" id="late"> Waiting over 7 days</label><button type="button" class="btn btn-ghost" id="csv"><i data-lucide="download" class="icon"></i> Export CSV</button></div>
    <div class="toolbar sel-bar hidden" id="selBar"><b id="selN"></b><select id="bs" aria-label="Move selected"><option value="">Move to…</option>${ST.map((x) => `<option value="${x}">${STAGE[x]}</option>`).join("")}</select><button type="button" class="btn btn-primary btn-sm" id="msgSel">Message</button><button type="button" class="btn btn-ghost btn-sm" id="selClr">Clear</button></div>
    <div id="apRows"></div>`;
  if (start.late) { $("late").checked = true; $("fs").value = "new"; }
  const bar = () => { $("selBar").classList.toggle("hidden", !picked.size); $("selN").textContent = picked.size + " selected"; };
  const rate = (a) => (notes[a.id]?.rating ? `<span class="stars" aria-label="${notes[a.id].rating} out of 5">${stars(notes[a.id].rating)}</span>` : "");
  function table() {
    if (!shown.length) return `<div class="empty">No applicants match.</div>`;
    const every = shown.every((a) => picked.has(String(a.id))) ? "checked" : "";
    return `<label class="pick-all m-all"><input type="checkbox" class="all" ${every}> Select all ${shown.length}</label><div class="tbl t-emp"><div class="th"><input type="checkbox" class="all" aria-label="Select all shown" ${every}><span>Name</span><span>Course and institution</span><span>Listing</span><span>Applied</span><span>Status</span></div>${shown.map((a) => `<div class="tr" data-a="${esc(a.id)}" tabindex="0"><input type="checkbox" class="pick" data-k="${esc(a.id)}" ${picked.has(String(a.id)) ? "checked" : ""} aria-label="Select applicant"><div class="c-main"><h3>${esc(nameOf(a))}</h3><p>${esc(a.user_email)} ${rate(a)}</p></div><div data-l="Course">${esc([person(a).course, person(a).institution].filter(Boolean).join(", ") || "–")}</div><div data-l="Listing">${esc(listingOf(a).title || "")}</div><div data-l="Applied">${dt(a.created_at)}</div><div>${badge(stageOf(a), STAGE[stageOf(a)])}</div></div>`).join("")}</div>`;
  }
  function board() {
    return `<div class="board">${Object.entries(STAGE).map(([k, label]) => { const col = shown.filter((a) => stageOf(a) === k);
      return `<section class="col" data-col="${k}"><h3>${label} <span>${col.length}</span></h3>${col.map((a) => `<article class="kc" data-a="${esc(a.id)}" draggable="true" tabindex="0"><b>${esc(nameOf(a))}</b><p>${esc(listingOf(a).title || "")}</p>${rate(a)}<select data-move="${esc(a.id)}" aria-label="Move ${esc(nameOf(a))}">${(k === "new" ? ["new", ...ST] : ST).map((x) => `<option value="${x}" ${x === k ? "selected" : ""}>${STAGE[x]}</option>`).join("")}</select></article>`).join("") || `<p class="none">Empty</p>`}</section>`; }).join("")}</div>`;
  }
  function draw() {
    const q = $("fq").value.trim().toLowerCase(), st = $("fs").value, late = $("late").checked;
    shown = base.filter((a) => [nameOf(a), a.user_email, person(a).institution, person(a).course, person(a).county].join(" ").toLowerCase().includes(q) && (!st || stageOf(a) === st) && (!late || (stageOf(a) === "new" && daysSince(a.created_at) >= 7)) && NiaCal.has(rg, a.created_at));
    [...picked].forEach((id) => { if (!shown.some((a) => String(a.id) === id)) picked.delete(id); });
    $("apRows").innerHTML = mode === "board" ? board() : table();
    document.querySelectorAll("[data-mode]").forEach((b) => b.classList.toggle("on", b.dataset.mode === mode));
    bar(); icons();
  }
  NiaCal.button($("filters"), (r) => { rg = r; draw(); });
  $("lsel").onchange = () => go($("lsel").value ? "applicants/" + $("lsel").value : "applicants");
  $("fb").onclick = () => $("fb").setAttribute("aria-expanded", $("filters").classList.toggle("open"));
  ["fq", "fs", "late"].forEach((i) => ($(i).oninput = draw));
  $("selClr").onclick = () => { picked.clear(); draw(); };
  $("msgSel").onclick = () => composeMessage(base.filter((a) => picked.has(String(a.id))));
  $("csv").onclick = () => exportCsv(picked.size ? shown.filter((a) => picked.has(String(a.id))) : shown);
  $("bs").onchange = async () => { const s = $("bs").value; $("bs").value = ""; if (s && (await moveApps(base.filter((a) => picked.has(String(a.id))), s))) { picked.clear(); repaint(); } };
  $("view").onclick = (e) => {
    const m = e.target.closest("[data-mode]"); if (m) { mode = m.dataset.mode; return draw(); }
    if (e.target.closest("input,select,label,.ns-btn")) return;
    const r = e.target.closest("[data-a]"); if (r) detail(shown, r.dataset.a);
  };
  $("view").onchange = async (e) => {
    const t = e.target;
    if (t.classList.contains("all")) { shown.forEach((a) => (t.checked ? picked.add(String(a.id)) : picked.delete(String(a.id)))); return draw(); }
    if (t.classList.contains("pick")) { t.checked ? picked.add(t.dataset.k) : picked.delete(t.dataset.k); return bar(); }
    if (t.dataset.move) { await moveApps([apps.find((a) => String(a.id) === t.dataset.move)], t.value); draw(); paintBadges(); }
  };
  // Drag a card to another column on a computer. The menu on each card does the same on a phone or keyboard.
  let dragged = null;
  $("apRows").ondragstart = (e) => { dragged = e.target.closest("[data-a]")?.dataset.a; e.dataTransfer.setData("text/plain", dragged); };
  $("apRows").ondragover = (e) => { if (dragged && e.target.closest("[data-col]")) e.preventDefault(); };
  $("apRows").ondrop = async (e) => { e.preventDefault(); const col = e.target.closest("[data-col]")?.dataset.col, a = apps.find((x) => String(x.id) === dragged); dragged = null; if (col && a && col !== "new" && col !== stageOf(a)) { await moveApps([a], col); draw(); paintBadges(); } };
  repaint = () => { draw(); paintBadges(); };
  draw();
}
// Changes status, asking first because applicants are emailed about some of them.
async function moveApps(list, status) {
  if (!list.length || status === "new" || !ST.includes(status)) return false;
  const who = list.length === 1 ? nameOf(list[0]) : list.length + " applicants";
  const mails = status !== "reviewing";
  if ((mails || list.length > 1) && !(await confirmBox("Mark " + who + " as " + STAGE[status].toLowerCase() + "?", mails ? "They will be emailed about this." : "No email is sent.", "Update"))) return false;
  let failed = 0;
  for (const a of list) { const { error } = await sb.rpc("employer_set_application_status", { p_id: a.id, p_status: status }); if (error) failed++; else a.status = status; }
  toast(failed ? `${failed} could not be updated.` : "Updated."); return true;
}
function exportCsv(list) {
  // A leading quote stops spreadsheet apps running applicant text as a formula.
  const cell = (v) => { let t = String(v ?? ""); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; };
  const out = [["Name", "Email", "Phone", "County", "Institution", "Course", "Listing", "Status", "Applied", "Rating", "Note"], ...list.map((a) => { const p = person(a); return [p.full_name, a.user_email, p.phone, p.county, p.institution, p.course, listingOf(a).title, STAGE[stageOf(a)], dt(a.created_at), notes[a.id]?.rating, notes[a.id]?.note]; })];
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob(["\ufeff" + out.map((x) => x.map(cell).join(",")).join("\r\n")], { type: "text/csv" }));
  link.download = "applicants.csv"; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

// One applicant, with Previous and Next through the list it was opened from.
function detail(list, id) {
  const at = list.findIndex((a) => String(a.id) === String(id)); if (at < 0) return;
  const a = list[at], p = person(a), o = listingOf(a), cv = a.resume_url || p.resume_url, note = notes[a.id] || {};
  const label = (k) => fields.find((f) => f.key === k)?.label || k;
  const rows = [["Email", a.user_email], ["Phone", p.phone], ["WhatsApp", p.whatsapp], ["County", p.county], ["Institution", p.institution], ["Course", p.course]].filter((r) => r[1]);
  openModal(`${closeBtn}<div class="pager"><button type="button" class="ib" id="prev" ${at ? "" : "disabled"} aria-label="Previous applicant"><i data-lucide="chevron-left" class="icon"></i></button><span>${at + 1} of ${list.length}</span><button type="button" class="ib" id="next" ${at < list.length - 1 ? "" : "disabled"} aria-label="Next applicant"><i data-lucide="chevron-right" class="icon"></i></button></div>
    <h2>${esc(nameOf(a))}</h2><p class="sub">${esc(o.title || "")} · applied ${dt(a.created_at)}</p>
    ${cv ? `<button class="btn btn-green" id="cv" style="width:100%"><i data-lucide="file-text" class="icon"></i> View CV</button>` : `<p class="none">No CV attached.</p>`}
    <dl class="dl" style="margin-top:1rem">${rows.map((r) => `<dt>${r[0]}</dt><dd>${esc(r[1])}</dd>`).join("")}${Object.entries(a.answers || {}).map(([k, v]) => `<dt>${esc(label(k))}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
    <div class="form-group"><label for="st">Status</label><select id="st">${(ST.includes(a.status) ? ST : ["new", ...ST]).map((s) => `<option value="${s}" ${stageOf(a) === s ? "selected" : ""}>${STAGE[s]}</option>`).join("")}</select><small style="color:var(--mute)">The applicant is emailed when you shortlist, contact or reject.</small></div>
    ${DB.p3 ? `<fieldset class="rating"><legend>Your rating (private)</legend>${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-star="${n}" aria-label="${n} star${n > 1 ? "s" : ""}" class="${n <= (note.rating || 0) ? "on" : ""}">★</button>`).join("")}</fieldset><div class="form-group"><label for="nt">Your notes (private)</label><textarea id="nt" rows="3" maxlength="2000">${esc(note.note)}</textarea></div>` : ""}
    <button class="btn btn-submit" id="sv">Save</button><button type="button" class="btn btn-ghost" id="msg1" style="width:100%;margin-top:.5rem"><i data-lucide="mail" class="icon"></i> Message ${esc(nameOf(a).split(" ")[0])}</button>`);
  let rating = note.rating || null;
  // Keeps an unsaved rating or note when moving to another applicant.
  const saveNote = async () => {
    if (!DB.p3) return true;
    const text = $("nt").value.trim() || null;
    if ((note.rating || null) === rating && (note.note || null) === text) return true;
    const row = { application_id: String(a.id), employer_id: user.id, rating, note: text, updated_at: new Date().toISOString() };
    const { error } = await sb.from("applicant_notes").upsert(row, { onConflict: "application_id,employer_id" });
    if (error) { toast(error.message); return false; }
    Object.assign(note, row); notes[a.id] = note; return true;
  };
  const step = async (by) => { if (await saveNote()) detail(list, list[at + by].id); };
  leave = async () => { if (!(await saveNote())) return false; repaint(); return true; };
  $("x").onclick = dismiss;
  if (at) $("prev").onclick = () => step(-1);
  if (at < list.length - 1) $("next").onclick = () => step(1);
  $("modalBody").onclick = (e) => { const s = e.target.closest("[data-star]"); if (!s) return; rating = rating === Number(s.dataset.star) ? null : Number(s.dataset.star); document.querySelectorAll("[data-star]").forEach((b) => b.classList.toggle("on", Number(b.dataset.star) <= (rating || 0))); };
  const showCv = (i) => {
    const x = list[i], url = x.resume_url || person(x).resume_url;
    // Skips applicants who sent no CV.
    const near = (by) => { for (let j = i + by; j >= 0 && j < list.length; j += by) if (list[j].resume_url || person(list[j]).resume_url) return j; return null; };
    const prev = near(-1), next = near(1);
    NiaCV.open({ sb, path: resumePath(url), name: nameOf(x), position: `${i + 1} of ${list.length}`, onPrev: prev === null ? null : () => { detail(list, list[prev].id); showCv(prev); }, onNext: next === null ? null : () => { detail(list, list[next].id); showCv(next); } });
  };
  if (cv) $("cv").onclick = async () => { if (await saveNote()) showCv(at); };
  $("msg1").onclick = async () => { if (await saveNote()) composeMessage([a]); };
  $("sv").onclick = async () => {
    const s = $("st").value; if (!(await saveNote())) return;
    if (s !== "new" && s !== a.status) { const { error } = await sb.rpc("employer_set_application_status", { p_id: a.id, p_status: s }); if (error) return toast(error.message); a.status = s; }
    closeModal(); leave = null; toast("Saved."); repaint();
  };
}

/* ---------- Messages ---------- */
async function templates() { if (!DB.p3) return []; const { data } = await sb.from("message_templates").select("*").order("created_at"); return data || []; }
// Writes to chosen applicants, or to everyone who applied to one listing (all).
async function composeMessage(chosen, all) {
  const byListing = new Map();
  chosen.forEach((a) => byListing.set(a.opportunity_id, [...(byListing.get(a.opportunity_id) || []), a.user_id]));
  if (!all && !DB.p3) return toast("Messaging chosen people is not switched on yet. Use “New message” to write to everyone on a listing.");
  const tpl = await templates();
  const to = all ? `Everyone who applied to ${all.title}` : chosen.length === 1 ? nameOf(chosen[0]) : `${chosen.length} applicants across ${byListing.size} listing${byListing.size > 1 ? "s" : ""}`;
  openModal(`${closeBtn}<h2>New message</h2><p class="sub">To: ${esc(to)}. They read it in their Messages.</p><div id="fm" class="message hidden"></div>
    ${tpl.length ? `<div class="form-group"><label for="tp">Start from a template</label><select id="tp"><option value="">None</option>${tpl.map((t) => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join("")}</select></div>` : ""}
    <div class="form-group"><label for="mt">Title</label><input id="mt" maxlength="120"></div><div class="form-group"><label for="mb">Message</label><textarea id="mb" rows="4" maxlength="500"></textarea></div><button class="btn btn-submit" id="go">Send</button>`);
  $("x").onclick = closeModal;
  if ($("tp")) $("tp").onchange = () => { const t = tpl.find((x) => x.id === $("tp").value); if (t) { $("mt").value = t.title; $("mb").value = t.body || ""; } };
  $("go").onclick = async () => {
    const title = $("mt").value.trim(), body = $("mb").value.trim() || null; if (!title) return fail("fm", "Add a title."); $("go").disabled = true;
    let sent = 0;
    const calls = all ? [["send_opportunity_message", { p_opp: all.id, p_title: title, p_body: body }]] : [...byListing].map(([opp, users]) => ["send_selected_message", { p_opp: String(opp), p_users: users, p_title: title, p_body: body }]);
    for (const [name, args] of calls) { const r = await sb.rpc(name, args); if (r.error) { $("go").disabled = false; return fail("fm", r.error.message + (sent ? ` (${sent} were already sent)` : "")); } sent += Number(r.data) || 0; }
    closeModal(); toast("Sent to " + sent + " applicant(s)."); if (hashParts()[0] === "messages") route();
  };
}
async function messagesView() {
  const [s, tpl] = await Promise.all([sb.from("opportunity_messages").select("id,title,body,opportunity_id,created_at,recipient_count").eq("sender_id", user.id).order("created_at", { ascending: false }), templates()]);
  if (s.error) throw s.error;
  const sent = s.data || [], title = (id) => listings.find((o) => o.id === id)?.title || "Removed listing", open = listings.filter((o) => appsFor(o).length);
  $("pane").innerHTML = `<div class="bar" style="justify-content:flex-end"><button class="btn btn-green" id="nm"><i data-lucide="plus" class="icon"></i> New message</button></div>
    <div class="cols"><div><h2 class="sh">Sent</h2><div class="rows">${sent.map((x) => `<div class="r" data-msg="${esc(x.id)}" role="button" tabindex="0" style="cursor:pointer"><div class="grow"><h3>${esc(x.title)}</h3><p>${esc(title(x.opportunity_id))} · ${dt(x.created_at)} · ${x.recipient_count} recipient(s)</p></div></div>`).join("") || `<div class="empty">No messages sent yet.</div>`}</div></div>
    <div>${DB.p3 ? `<h2 class="sh">Templates</h2><div class="rows">${tpl.map((t) => `<div class="r"><div class="grow"><h3>${esc(t.name)}</h3><p>${esc(t.title)}</p></div><button class="ib d" data-tdel="${esc(t.id)}" aria-label="Delete template" title="Delete template"><i data-lucide="trash-2" class="icon"></i></button></div>`).join("")}<button class="btn btn-ghost" id="nt">New template</button></div>` : ""}</div></div>
    <p class="none">To write to chosen people, tick them under Applicants and press Message.</p>`;
  $("nm").onclick = () => {
    if (!open.length) return toast("No listing has applicants yet.");
    openModal(`${closeBtn}<h2>New message</h2><p class="sub">Choose the listing. Everyone who applied to it gets the message.</p><div class="form-group"><label for="nl">Listing</label><select id="nl">${open.map((o) => `<option value="${esc(o.id)}">${esc(o.title)} (${appsFor(o).length})</option>`).join("")}</select></div><button class="btn btn-submit" id="go">Continue</button>`);
    $("x").onclick = closeModal; $("go").onclick = () => { const o = listings.find((x) => String(x.id) === $("nl").value); composeMessage([], o); };
  };
  if ($("nt")) $("nt").onclick = () => {
    openModal(`${closeBtn}<h2>New template</h2><div id="fm" class="message hidden"></div><div class="form-group"><label for="tn">Template name</label><input id="tn" maxlength="60" placeholder="e.g. Invite to interview"></div><div class="form-group"><label for="tt">Message title</label><input id="tt" maxlength="120"></div><div class="form-group"><label for="tb">Message</label><textarea id="tb" rows="4" maxlength="500"></textarea></div><button class="btn btn-submit" id="go">Save template</button>`);
    $("x").onclick = closeModal;
    $("go").onclick = async () => { const name = $("tn").value.trim(), t = $("tt").value.trim(); if (!name || !t) return fail("fm", "Add a name and a title."); const { error } = await sb.from("message_templates").insert([{ name, title: t, body: $("tb").value.trim() || null }]); if (error) return fail("fm", error.message); closeModal(); toast("Template saved."); route(); };
  };
  $("view").onclick = async (e) => {
    const del = e.target.closest("[data-tdel]");
    if (del) { if (await confirmBox("Delete template?", "Messages already sent are not affected.", "Delete")) { const { error } = await sb.from("message_templates").delete().eq("id", del.dataset.tdel); if (error) return toast(error.message); route(); } return; }
    const m = e.target.closest("[data-msg]"); if (!m) return;
    const x = sent.find((y) => String(y.id) === m.dataset.msg);
    openModal(`${closeBtn}<h2>${esc(x.title)}</h2><p class="sub">${esc(title(x.opportunity_id))} · ${dt(x.created_at)}</p><p style="white-space:pre-wrap">${esc(x.body || "(no message text)")}</p><h3 style="font-size:1rem;margin:1rem 0 .4rem">Sent to</h3><div id="rcps"></div>`);
    $("x").onclick = closeModal; NiaUI.recipients(sb, x.id, $("rcps"));
  };
}

/* ---------- Profile and account ---------- */
const profileTabs = (on) => `<div class="tabrow"><a href="#profile" class="${on === "profile" ? "on" : ""}">Organisation</a><a href="#account" class="${on === "account" ? "on" : ""}">Account</a></div>`;
function profileView() { showProfile(); }
function accountView() {
  $("pane").innerHTML = `${profileTabs("account")}<div class="acct">
    <form class="panel" id="pwf"><h2>Change password</h2><div id="am2" class="message hidden"></div><div class="form-group"><label for="p1">New password</label><input id="p1" type="password" autocomplete="new-password" minlength="8" required></div><div class="form-group"><label for="p2">New password again</label><input id="p2" type="password" autocomplete="new-password" minlength="8" required></div><button class="btn btn-primary">Change password</button></form>
    <div class="panel"><h2>Signed in as</h2><p class="none">${esc(user.email)}</p><button type="button" class="btn btn-ghost" data-out><i data-lucide="log-out" class="icon"></i> Sign out</button></div>
    <div class="panel"><h2>Help</h2><p class="none">Questions about approvals, applicants or your account? Email us.</p><a class="btn btn-ghost" href="mailto:${HELP_EMAIL}?subject=${encodeURIComponent("Employer help: " + ep.org_name)}"><i data-lucide="life-buoy" class="icon"></i> ${HELP_EMAIL}</a></div></div>`;
  $("pwf").onsubmit = async (e) => {
    e.preventDefault(); const a = $("p1").value, say = (t, ok) => { const m = $("am2"); m.className = "message " + (ok ? "success" : "error"); m.textContent = t; };
    if (a.length < 8) return say("Use at least 8 characters.");
    if (a !== $("p2").value) return say("The two passwords do not match.");
    const { error } = await sb.auth.updateUser({ password: a }); if (error) return say(error.message);
    $("pwf").reset(); say("Password changed.", true);
  };
}

function applyView() {
  const rej = ep && ep.status === "rejected";
  info("building-2", "Become an employer on Nia", `Tell us about your organisation. We review every employer before they can post.${rej ? `<br><br><b>Your last application was not approved.</b> ${esc(ep.admin_note || "")} You can update the details and apply again.` : ""}`,
    `<div id="am" class="message hidden"></div><form id="af">
      <div class="form-group"><label>Organisation name</label><input name="org_name" required maxlength="120" value="${esc(ep?.org_name)}"></div>
      <div class="two"><div class="form-group"><label>Contact person</label><input name="contact_name" maxlength="100" value="${esc(ep?.contact_name || profile.full_name)}"></div><div class="form-group"><label>Phone</label><input name="phone" type="tel" maxlength="30" value="${esc(ep?.phone)}"></div></div>
      <div class="form-group"><label>Website (optional)</label><input name="website" maxlength="200" placeholder="https://" value="${esc(ep?.website)}"></div>
      <div class="form-group"><label>About your organisation</label><textarea name="about" rows="4" maxlength="800" placeholder="What you do and what kind of roles you hire for" >${esc(ep?.about)}</textarea></div>
      <button class="btn btn-submit" id="as">Submit for approval</button></form>`);
  $("af").onsubmit = async (e) => {
    e.preventDefault(); const f = new FormData(e.target), v = (k) => String(f.get(k) || "").trim() || null; $("as").disabled = true;
    const { error } = await sb.from("employer_profiles").upsert({ user_id: user.id, org_name: v("org_name"), contact_name: v("contact_name"), phone: v("phone"), website: v("website"), about: v("about"), status: "pending" }, { onConflict: "user_id" });
    $("as").disabled = false; if (error) return fail("am", error.message);
    const r = await sb.from("employer_profiles").select("*").eq("user_id", user.id).maybeSingle(); ep = r.data; render();
  };
}

// Organisation profile. Its location and logo are filled into new listings.
function showProfile() {
  const field = (n, l, extra = "") => `<div class="form-group"><label>${l}</label><input name="${n}" value="${esc(ep[n])}" ${extra}></div>`;
  $("pane").innerHTML = `${profileTabs("profile")}<div id="pm" class="message hidden"></div><form id="pf" class="pf">
    <div class="pf-id">${ep.logo_url ? `<img class="pf-logo" src="${esc(ep.logo_url)}" alt="">` : `<span class="pf-logo">${esc((ep.org_name || "?")[0])}</span>`}<h2>${esc(ep.org_name)}</h2><p class="sub">Contact Nia to change the name.</p>
      <label for="pl">Change logo</label><input id="pl" type="file" name="logo" accept="image/png,image/jpeg,image/webp"><small>PNG, JPG or WebP, up to 1 MB</small></div>
    <div><div class="pf-grid">${field("location", "Location", 'maxlength="100"')}${field("website", "Website", 'type="url" maxlength="200" placeholder="https://"')}${field("contact_name", "Contact person", 'maxlength="100"')}${field("phone", "Phone", 'type="tel" maxlength="30"')}
      <div class="form-group wide"><label>About</label><textarea name="about" rows="5" maxlength="800">${esc(ep.about)}</textarea></div></div>
    <button class="btn btn-submit" id="ps">Save profile</button></div></form>`;
  $("pf").onsubmit = async (e) => {
    e.preventDefault(); const f = new FormData(e.target), v = (k) => String(f.get(k) || "").trim() || null, file = f.get("logo");
    const bad = (t) => { fail("pm", t); $("ps").disabled = false; }; $("ps").disabled = true;
    let logo = ep.logo_url || null;
    if (file && file.size) {
      const ext = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" }[file.type]; if (!ext || file.size > 1048576) return bad("Logo must be a PNG, JPG or WebP image up to 1 MB.");
      const path = `${user.id}/brand-${crypto.randomUUID()}.${ext}`, up = await sb.storage.from("listing-logos").upload(path, file, { contentType: file.type });
      if (up.error) return bad("Logo upload failed: " + up.error.message);
      logo = sb.storage.from("listing-logos").getPublicUrl(path).data.publicUrl;
    }
    const patch = { location: v("location"), contact_name: v("contact_name"), phone: v("phone"), website: v("website"), about: v("about"), logo_url: logo };
    const { error } = await sb.rpc("update_employer_profile", { p: patch });
    if (error) return bad(error.message);
    Object.assign(ep, patch); toast("Profile saved."); showProfile();
  };
}
