// Admin control: badges, overview, review queue, user profiles, search, settings, two-step sign-in, audit log.
// Loaded after admin.js and shares its helpers.
let DB = { archive: false, reviews: false, notes: false, extra: false }, MODULES = { programs: true, affiliates: true }, preset = {};
const ago = (days) => new Date(Date.now() - days * 864e5).toISOString();
const kes = (n) => "KES " + Number(n || 0).toLocaleString("en-KE");
const statTile = (icon, label, value, note) => `<div class="stat"><div class="l"><i data-lucide="${icon}" class="icon"></i>${label}</div><div class="v">${value}</div><div class="n">${note || "&nbsp;"}</div></div>`;

// database/database-05-admin-control.sql adds these. Without it the related buttons stay hidden instead of failing.
async function probeDb() {
  const [a, r, n, x] = await Promise.all([sb.from("opportunities").select("archived_at").limit(1), sb.from("listing_reviews").select("id").limit(1), sb.from("staff_notes").select("ref_id").limit(1), sb.from("opportunities").select("work_mode").limit(1)]);
  DB = { archive: !a.error, reviews: !r.error, notes: !n.error, extra: !x.error };
}

// Team notes. After database/database-07-student-experience.sql they live in a table only staff can read.
async function readNote(kind, row) {
  if (!DB.notes) return row.admin_notes || "";
  const { data, error } = await sb.from("staff_notes").select("note").eq("kind", kind).eq("ref_id", String(row.id)).maybeSingle();
  if (error) throw error;
  return data?.note || "";
}
async function writeNote(kind, id, text) {
  if (!text) return sb.from("staff_notes").delete().eq("kind", kind).eq("ref_id", String(id));
  return sb.from("staff_notes").upsert({ kind, ref_id: String(id), note: text, updated_at: new Date().toISOString() }, { onConflict: "kind,ref_id" });
}
// Fills a notes box. The box stays locked until the saved note is in it, so Save cannot wipe it.
async function fillNote(box, kind, row) {
  box.disabled = true;
  try { box.value = await readNote(kind, row); box.disabled = false; } catch (e) { box.placeholder = "Could not load the note."; }
}

// Programs and Affiliates stay out of the menu until they are used or switched on in Settings.
async function loadModules() {
  if (!isAdmin) return;
  const [set, pg, af] = await Promise.all([
    sb.from("app_settings").select("key,value").in("key", ["module_programs", "module_affiliates"]),
    sb.from("programs").select("id", { count: "exact", head: true }),
    sb.from("affiliates").select("user_id", { count: "exact", head: true }),
  ]);
  const chosen = Object.fromEntries((set.data || []).map((x) => [x.key, x.value]));
  MODULES = {
    programs: chosen.module_programs ?? (pg.error || pg.count > 0),
    affiliates: chosen.module_affiliates ?? (af.error || af.count > 0),
  };
}

/* ---------- Undo ---------- */
function undoToast(text, undo) {
  document.querySelectorAll(".toast").forEach((t) => t.remove());
  const d = document.createElement("div"); d.className = "toast undo"; d.setAttribute("role", "status");
  d.innerHTML = `<span>${esc(text)}</span><button type="button">Undo</button>`; document.body.appendChild(d);
  const timer = setTimeout(() => d.remove(), 8000);
  d.querySelector("button").onclick = async () => { clearTimeout(timer); d.remove(); await undo(); toast("Undone."); };
}

/* ---------- Count badges ---------- */
let COUNTS = {};
async function fetchCounts() {
  const head = { count: "exact", head: true };
  const [p, r, e] = await Promise.all([
    sb.from("opportunities").select("id", head).eq("status", "pending"),
    sb.from("listing_reports").select("id", head).eq("status", "open"),
    isAdmin ? sb.from("employer_profiles").select("user_id", head).eq("status", "pending") : Promise.resolve({ count: 0 }),
  ]);
  COUNTS = { opportunities: p.count || 0, reports: r.count || 0, employers: e.count || 0 };
}
function paintBadges() {
  document.querySelectorAll("#nav a[data-v]").forEach((a) => { if (!a.querySelector(".nbadge")) a.insertAdjacentHTML("beforeend", `<b class="nbadge" data-badge="${a.dataset.v}" hidden></b>`); });
  const more = $("moreNav"); if (more && !more.querySelector(".nbadge")) more.insertAdjacentHTML("beforeend", `<b class="nbadge" data-badge="more" hidden></b>`);
  const all = { ...COUNTS, more: (COUNTS.reports || 0) + (COUNTS.employers || 0) };
  document.querySelectorAll("[data-badge]").forEach((b) => { const n = all[b.dataset.badge] || 0; b.textContent = n > 99 ? "99+" : n; b.hidden = !n; });
}
async function refreshBadges() { await fetchCounts(); paintBadges(); }

/* ---------- Overview ---------- */
async function overview() {
  const head1 = { count: "exact", head: true };
  const [s, r, oldest, waiting, members, paid] = await Promise.all([
    sb.rpc("admin_dashboard_stats"),
    sb.from("applications").select("id,user_id,user_email,created_at,opportunities(title)").order("created_at", { ascending: false }).limit(6),
    sb.from("opportunities").select("created_at").eq("status", "pending").order("created_at").limit(1),
    sb.from("applications").select("id", head1).eq("status", "new").lt("created_at", ago(7)),
    isAdmin ? sb.from("subscriptions").select("user_id", head1).gt("paid_until", new Date().toISOString()) : Promise.resolve({}),
    isAdmin ? sb.from("payments").select("amount_kes").eq("source", "paystack").gte("created_at", ago(30)).limit(5000) : Promise.resolve({}),
    fetchCounts(),
  ]);
  if (s.error) throw s.error; const d = s.data;
  const age = oldest.data?.[0] ? Math.floor((Date.now() - new Date(oldest.data[0].created_at)) / 864e5) : 0;
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const todo = [
    [COUNTS.opportunities, "clipboard-check", plural(COUNTS.opportunities, "listing", "listings") + " waiting for approval", age ? `Oldest has waited ${plural(age, "day", "days")}` : "Submitted today", "review", "Review now"],
    [COUNTS.employers, "building-2", plural(COUNTS.employers, "employer", "employers") + " waiting for approval", "They cannot post until approved", "employers", "Open"],
    [COUNTS.reports, "flag", plural(COUNTS.reports, "open report", "open reports"), "Students flagged these listings", "reports", "Open"],
    [waiting.count, "clock", plural(waiting.count || 0, "application", "applications") + " untouched for over 7 days", "Still marked new", "late", "View"],
  ].filter((x) => x[0]);
  const attention = `<div class="panel attn"><h2>Needs attention</h2>${todo.map(([, icon, title, note, key, label]) => `<div class="attn-row"><i data-lucide="${icon}" class="icon"></i><div><b>${title}</b><span>${note}</span></div><button class="btn btn-ghost btn-sm" data-do="${key}">${label}</button></div>`).join("") || `<p class="attn-ok">Nothing needs you right now.</p>`}</div>`;
  const revenue = (paid.data || []).reduce((n, p) => n + Number(p.amount_kes), 0);
  const tiles = [statTile("briefcase", "Open listings", d.opportunities_open, d.opportunities_total + " total"), statTile("inbox", "Applications", d.applications_total, d.applications_7d + " this week"), statTile("users", "Students", d.students_total, "+" + d.students_7d + " this week")];
  if (isAdmin) tiles.push(statTile("badge-check", "Active members", members.count ?? "–", "paid or granted"), statTile("banknote", "Revenue", paid.error ? "–" : kes(revenue), "last 30 days"));
  $("view").innerHTML = (isAdmin && !(DB.archive && DB.reviews) ? `<div class="message error">Run <b>database/database-05-admin-control.sql</b> in Supabase to turn on archiving, decline reasons and enforced two-step sign-in.</div>` : "") + (isAdmin && !(DB.notes && DB.extra) ? `<div class="message error">Run <b>database/database-07-student-experience.sql</b> in Supabase. Until then, team notes can be read by people who should not see them.</div>` : "") + attention +
    `<div class="stats">${tiles.join("")}</div>
    <div class="cols"><div class="panel"><h2>Applications</h2><div id="chBar"></div><p id="chSum" class="ch-sum"></p><div id="ch"></div></div>
    <div class="panel"><h2>Latest applications</h2>${(r.data || []).map((a) => `<p class="latest"><b>${esc(a.opportunities?.title || "Removed listing")}</b><br>${a.user_id ? `<a class="lnk" href="#person/${esc(a.user_id)}">${esc(a.user_email)}</a>` : esc(a.user_email)} · ${dt(a.created_at)}</p>`).join("") || "<p class='latest'>Nothing yet.</p>"}</div></div>`;
  $("view").onclick = async (e) => {
    const b = e.target.closest("[data-do]"); if (!b) return; const k = b.dataset.do;
    if (k === "review") {
      const [o, ep] = await Promise.all([sb.from("opportunities").select("*").eq("status", "pending").order("created_at"), sb.from("employer_profiles").select("user_id,org_name")]);
      if (o.error) return toast(o.error.message);
      return reviewQueue(o.data || [], Object.fromEntries((ep.data || []).map((x) => [x.user_id, x.org_name])));
    }
    if (k === "late") { preset = { st: "new" }; location.hash = "applications"; } else location.hash = k;
  };
  NiaCal.button($("chBar"), (x) => drawChart(x || NiaCal.last(30)), NiaCal.last(30)); drawChart(NiaCal.last(30));
  const t = await sb.rpc("traction_stats"); if (t.error || !$("view").querySelector(".stats")) return;
  const m = t.data;
  $("view").insertAdjacentHTML("beforeend", `<h2 style="margin:1.5rem 0 .6rem">Traction</h2><div class="stats">${statTile("activity", "Active students", m.active_7d, "last 7 days, " + m.active_30d + " in 30")}${statTile("inbox", "Applications per listing", m.per_listing ?? "–", "published and closed listings")}${statTile("clock", "Median response", m.response_hours == null ? "–" : m.response_hours + " h", m.responded + " responses tracked")}${statTile("award", "Placements", m.placements, "marked by your team")}</div>`);
  icons();
  await funnelPanel();
}

/* ---------- Sign-up to placement funnel ---------- */
async function funnelPanel(days = 0) {
  const { data: f, error } = await sb.rpc("funnel_stats", { p_days: days || null });
  if (!$("view").querySelector(".stats")) return;
  let box = $("funnel");
  if (!box) { $("view").insertAdjacentHTML("beforeend", `<div class="panel funnel" id="funnel"></div>`); box = $("funnel"); }
  if (error || !f) return (box.innerHTML = `<h2>Sign-up to placement</h2><p class="latest">Run <b>database/database-09-pitch.sql</b> in Supabase to see this funnel.</p>`);
  const steps = [["Signed up", f.signed_up], ["Completed profile and CV", f.completed], ["Applied", f.applied], ["Shortlisted", f.shortlisted], ["Placed", f.placed]];
  const pct = (n, of) => (of ? Math.round((n / of) * 100) + "%" : "–");
  box.innerHTML = `<div class="fn-head"><h2>Sign-up to placement</h2><div class="fn-range" role="group" aria-label="Students who signed up">${[[0, "All time"], [90, "90 days"], [30, "30 days"]].map(([d, l]) => `<button type="button" class="btn btn-ghost btn-sm" data-days="${d}" aria-pressed="${d === days}">${l}</button>`).join("")}</div></div>
    <ol>${steps.map(([label, n], i) => `<li><span class="fn-l">${label}</span><span class="fn-t"><i style="width:${f.signed_up ? (n / f.signed_up) * 100 : 0}%"></i></span><b>${n}</b><small>${i ? pct(n, steps[i - 1][1]) + " of the step before" : "students"}</small></li>`).join("")}</ol>
    <p class="latest">Each step counts only students who passed the ones before it.${f.applied_incomplete ? ` ${f.applied_incomplete} more applied without a complete profile.` : ""} "Placed" is what your team has marked on applications.</p>`;
  box.onclick = (e) => { const b = e.target.closest("[data-days]"); if (b) { e.stopPropagation(); funnelPanel(Number(b.dataset.days)); } };
}

// Bars by day, or by week for long ranges, with a labelled scale and a table of the same numbers.
let chartRun = 0;
async function drawChart(r) {
  const run = ++chartRun, counts = {}, end = Date.parse(r.to + "T00:00:00Z");
  let day = Math.max(Date.parse(r.from + "T00:00:00Z"), end - 365 * 864e5), total = 0;
  const from = new Date(day).toISOString().slice(0, 10);
  for (let i = 0; ; i += 1000) {
    const { data, error } = await sb.from("applications").select("created_at").gte("created_at", from + "T00:00:00+03:00").lte("created_at", r.to + "T23:59:59.999+03:00").order("created_at").range(i, i + 999);
    if (run !== chartRun || !$("ch")) return;
    if (error) return toast(error.message);
    data.forEach((a) => { const k = NiaCal.key(a.created_at); counts[k] = (counts[k] || 0) + 1; total++; });
    if (data.length < 1000) break;
  }
  const weekly = (end - day) / 864e5 > 45, buckets = new Map();
  const short = (k) => new Date(k + "T12:00:00Z").toLocaleDateString("en-KE", { day: "numeric", month: "short", timeZone: "UTC" });
  for (; day <= end; day += 864e5) {
    const k = new Date(day).toISOString().slice(0, 10);
    const key = weekly ? new Date(day - ((new Date(day).getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10) : k;
    buckets.set(key, (buckets.get(key) || 0) + (counts[k] || 0));
  }
  const list = [...buckets], peak = Math.max(...list.map((x) => x[1]), 0);
  let top = 2; for (let m = 1; top < peak; m *= 10) for (const s of [2, 4, 10]) { if (top < peak) top = s * m; }
  const name = (k) => (weekly ? "Week of " + short(k) : short(k));
  const marks = [...new Set([0, Math.floor((list.length - 1) / 2), list.length - 1])];
  $("chSum").textContent = `${total} application${total === 1 ? "" : "s"}, ${short(from)} to ${short(r.to)}, by ${weekly ? "week" : "day"}`;
  $("ch").innerHTML = `<div class="gr"><div class="gr-y"><span>${top}</span><span>${top / 2}</span><span>0</span></div><div class="gr-plot">${list.map(([k, n]) => `<div class="gr-col" tabindex="0" data-tip="${name(k)}: ${n}" aria-label="${name(k)}: ${n}"><i style="height:${(n / top) * 100}%"></i></div>`).join("")}</div><div></div><div class="gr-x">${marks.map((i) => `<span>${short(list[i][0])}</span>`).join("")}</div></div>
    <details class="gr-t"><summary>Show as table</summary><table><tr><th>${weekly ? "Week starting" : "Day"}</th><th>Applications</th></tr>${list.filter((x) => x[1]).map(([k, n]) => `<tr><td>${short(k)}</td><td>${n}</td></tr>`).join("") || "<tr><td colspan='2'>None in this period</td></tr>"}</table></details>`;
}

/* ---------- Listing preview and approval queue ---------- */
async function loadReviews() {
  if (!DB.reviews) return {};
  const { data } = await sb.from("listing_reviews").select("opportunity_id,reason,created_at").order("created_at");
  return Object.fromEntries((data || []).map((x) => [x.opportunity_id, x.reason]));
}
async function clearReviews(ids) { if (DB.reviews) await sb.from("listing_reviews").delete().in("opportunity_id", ids.map(String)); }

function listingCard(o) {
  const logo = /^https?:\/\//i.test(o.logo_url || "") ? `<img src="${esc(o.logo_url)}" alt="">` : `<span>${esc((o.company || "?")[0])}</span>`;
  const src = /^https?:\/\//i.test(o.source_url || "") ? o.source_url : "";
  return `<div class="preview"><div class="pv-top">${logo}<div><h3>${esc(o.title)}</h3><p>${esc(o.company)}</p></div></div><p class="pv-meta">${esc(o.location)} · ${esc(o.type)} · ${o.deadline ? "closes " + dt(o.deadline) : "no closing date"}</p><p class="pv-body">${esc(o.description)}</p>${NiaMedia.show(o.media)}</div>
  <dl class="dl">${DB.extra ? `<dt>Work mode</dt><dd>${esc(o.work_mode || "Not stated")}</dd><dt>Pay or stipend</dt><dd>${esc(o.pay || "Not stated")}</dd><dt>Duration</dt><dd>${esc(o.duration || "Not stated")}</dd>` : ""}<dt>Asks applicants for</dt><dd>${esc((o.required_fields || []).map((k) => fields.find((f) => f.key === k)?.label || k).join(", ") || "Nothing extra")}</dd><dt>Source</dt><dd>${src ? `<a class="lnk" href="${esc(src)}" target="_blank" rel="noopener noreferrer">Open source link</a>` : "None given"}</dd></dl>`;
}
function previewListing(o, E) {
  openModal(`<button class="close-btn" id="x"><i data-lucide="x" class="icon"></i></button><h2>Listing preview</h2><p class="sub">As students see it.${o.employer_id ? ` Posted by <a class="lnk" href="#person/${esc(o.employer_id)}">${esc(E[o.employer_id] || "employer")}</a>.` : ""}</p>${listingCard(o)}${o.status === "pending" ? `<button class="btn btn-green" id="rv" style="width:100%">Review this listing</button>` : ""}`);
  $("x").onclick = closeModal; if ($("rv")) $("rv").onclick = () => reviewQueue([o], E);
}
const DECLINE_REASONS = ["The description is too short or unclear.", "Listings may not ask applicants to pay.", "We could not verify this organisation or role.", "The closing date or location is missing or wrong."];
function reviewQueue(queue, E, startId) {
  const list = [...queue]; let at = Math.max(0, list.findIndex((o) => String(o.id) === String(startId))), changed = 0;
  if (!list.length) return toast("Nothing is waiting for approval.");
  const done = () => { closeModal(); if (changed) route(); };
  const show = () => {
    const o = list[at], money = /\b(fee|fees|pay a|payment|deposit|m-?pesa|send money|registration charge)\b/i.test(o.title + " " + o.description);
    openModal(`<button class="close-btn" id="x" aria-label="Close"><i data-lucide="x" class="icon"></i></button><h2>Review ${at + 1} of ${list.length}</h2><p class="sub">Posted by ${o.employer_id ? `<a class="lnk" href="#person/${esc(o.employer_id)}">${esc(E[o.employer_id] || "employer")}</a>` : "your team"} on ${dt(o.created_at)}</p>
      ${money ? `<div class="warn">This listing mentions money. Read it carefully before approving.</div>` : ""}${listingCard(o)}
      <button class="btn btn-green" id="ok" style="width:100%">Approve and publish</button><div class="two-btn"><button class="btn btn-ghost" id="no">Decline…</button><button class="btn btn-ghost" id="skip" ${list.length < 2 ? "disabled" : ""}>Next</button></div>`);
    $("x").onclick = done; $("skip").onclick = () => { at = (at + 1) % list.length; show(); };
    $("ok").onclick = async () => { $("ok").disabled = true; const { error } = await sb.from("opportunities").update({ status: "published" }).eq("id", o.id); if (error) { $("ok").disabled = false; return toast(error.message); } await clearReviews([o.id]); await log("opportunity.approve", "opportunity", o.id, { title: o.title }); next("Approved."); };
    $("no").onclick = () => decline(o);
  };
  const next = (msg) => { changed++; list.splice(at, 1); toast(msg); refreshBadges(); if (!list.length) return done(); if (at >= list.length) at = 0; show(); };
  const decline = (o) => {
    openModal(`<button class="close-btn" id="x" aria-label="Close"><i data-lucide="x" class="icon"></i></button><h2>Decline listing</h2><p class="sub">${esc(o.title)}</p><div id="fm" class="message hidden"></div>
      ${DB.reviews ? `<div class="chips">${DECLINE_REASONS.map((r) => `<button type="button" class="chip" data-r="${esc(r)}">${esc(r)}</button>`).join("")}</div><div class="form-group"><label for="why">Reason shown to the employer</label><textarea id="why" rows="3" maxlength="500"></textarea></div>` : `<div class="warn">Run database/database-05-admin-control.sql to save a reason the employer can read. For now the listing is only closed.</div>`}
      <button class="btn btn-danger" id="go" style="width:100%">Decline listing</button><button class="btn btn-ghost" id="back" style="width:100%;margin-top:.5rem">Back</button>`);
    $("x").onclick = done; $("back").onclick = show;
    document.querySelectorAll("[data-r]").forEach((c) => (c.onclick = () => ($("why").value = c.dataset.r)));
    $("go").onclick = async () => {
      const reason = DB.reviews ? $("why").value.trim() : "";
      if (DB.reviews && !reason) { const m = $("fm"); m.className = "message error"; m.textContent = "Add a short reason so the employer knows what to fix."; return; }
      $("go").disabled = true;
      if (DB.reviews) { const rv = await sb.from("listing_reviews").insert([{ opportunity_id: String(o.id), reason }]); if (rv.error) { $("go").disabled = false; return toast(rv.error.message); } }
      const { error } = await sb.from("opportunities").update({ status: "closed" }).eq("id", o.id); if (error) { $("go").disabled = false; return toast(error.message); }
      await log("opportunity.decline", "opportunity", o.id, { title: o.title, reason }); next("Declined.");
    };
  };
  show();
}

/* ---------- Profile page for one student or employer ---------- */
function openCv(cv, name, userId) {
  NiaCV.open({ sb, path: resumePath(cv), name });
  log("cv.view", "user", userId, { name });
}
async function person(id) {
  if (!id) return (location.hash = "users");
  const none = Promise.resolve({ data: [] });
  const [pf, em, ap, sub, pay, hist, rep, ls, stats] = await Promise.all([
    sb.from("profiles").select("*").eq("id", id).maybeSingle(),
    sb.from("employer_profiles").select("*").eq("user_id", id).maybeSingle(),
    sb.from("applications").select("*,opportunities(title,company)").eq("user_id", id).order("created_at", { ascending: false }),
    isAdmin ? sb.from("subscriptions").select("*").eq("user_id", id) : none,
    isAdmin ? sb.from("payments").select("*").eq("user_id", id).order("created_at", { ascending: false }).limit(10) : none,
    isAdmin ? sb.from("audit_log").select("*").eq("target_id", id).order("created_at", { ascending: false }).limit(10) : none,
    sb.from("listing_reports").select("id,reason,status,created_at,opportunities(title)").eq("reporter_id", id).order("created_at", { ascending: false }),
    sb.from("opportunities").select("*").eq("employer_id", id).order("created_at", { ascending: false }),
    sb.rpc("admin_listing_stats"),
  ]);
  if (pf.error) throw pf.error;
  const u = pf.data, e = em.data || null;
  if (!u) { $("view").innerHTML = `<a class="back" href="#users">← All users</a>` + empty("This account no longer exists."); return; }
  const apps = ap.data || [], listings = ls.data || [], S = Object.fromEntries((stats.data || []).map((x) => [x.opportunity_id, x]));
  const name = u.full_name || u.email, staff = ["admin", "moderator"].includes(u.role);
  const photo = /^https?:\/\//i.test(u.avatar_url || "") ? `<img src="${esc(u.avatar_url)}" alt="">` : `<span>${esc((name || "?")[0].toUpperCase())}</span>`;
  const line = (rows) => `<dl class="dl">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v ? esc(v) : "<span class='none'>Not given</span>"}</dd>`).join("")}</dl>`;
  const manage = isAdmin && u.role !== "admin" && u.id !== me.id;
  const until = sub.data?.[0]?.paid_until, member = until && new Date(until) > new Date();
  const panel = (title, body) => `<div class="panel"><h2>${title}</h2>${body}</div>`;
  const item = (title, note, right = "", attrs = "") => `<div class="li" ${attrs}><div><b>${title}</b><span>${note}</span></div>${right}</div>`;
  const nothing = (t) => `<p class="none">${t}</p>`;

  const details = panel("Details", line([["Email", u.email], ["Phone", u.phone], ["WhatsApp", u.whatsapp], ["County", u.county], ["Institution", u.institution], ["Course", u.course], ["Joined", dt(u.created_at)]]));
  const cvPanel = panel("CV", u.resume_url ? `<p class="none">The CV saved on this profile.</p><button class="btn btn-primary" id="pCv"><i data-lucide="file-text" class="icon"></i> View CV</button>` : nothing("No CV on this profile." + (apps.some((a) => a.resume_url) ? " Open an application below to see the CV sent with it." : "")));
  const appsPanel = panel(`Applications (${apps.length})`, apps.map((a) => item(esc(a.opportunities?.title || "Removed listing"), esc(a.opportunities?.company || "") + " · " + dt(a.created_at), badge(a.status), `data-app="${esc(a.id)}" tabindex="0" role="button"`)).join("") || nothing("No applications yet."));
  const money = isAdmin && !staff && u.role !== "employer" ? panel("Membership", `<p class="latest"><b>${member ? "Active until " + dt(until) : "No active membership"}</b></p>${(pay.data || []).map((p) => item(p.source === "admin_grant" ? "Free membership" : kes(p.amount_kes), dt(p.created_at) + " · " + p.days_added + " days")).join("")}`) : "";
  const org = e ? panel("Organisation", `<p class="latest"><b>${esc(e.org_name)}</b> ${badge(e.status, e.status === "rejected" ? "Declined" : "")}</p>${line([["Contact", e.contact_name], ["Phone", e.phone], ["Website", e.website], ["Location", e.location], ["About", e.about]])}<a class="btn btn-ghost btn-sm" href="#employers">Manage in Employers</a>`) : "";
  const posted = e || listings.length ? panel(`Listings posted (${listings.length})`, listings.map((o) => item(esc(o.title), `${S[o.id]?.applicants ?? 0} applicants · ${dt(o.created_at)}`, badge(o.archived_at ? "archived" : o.status), `data-opp="${esc(o.id)}" tabindex="0" role="button"`)).join("") || nothing("Nothing posted yet.")) : "";
  const reports = (rep.data || []).length ? panel("Reports they filed", rep.data.map((x) => item(esc(REASONS[x.reason] || x.reason), esc(x.opportunities?.title || "Removed listing") + " · " + dt(x.created_at), badge(x.status))).join("")) : "";
  const history = (hist.data || []).length ? panel("Admin history", hist.data.map((l) => item(esc(actionText(l.action)), esc(l.actor_email || "system") + " · " + new Date(l.created_at).toLocaleString("en-KE"))).join("")) : "";

  $("view").innerHTML = `<a class="back" href="#users">← All users</a>
    <div class="panel who">${photo}<div class="who-t"><h2>${esc(name)}</h2><p>${esc(u.email)}</p><p>${badge(u.role === "student" ? "student" : u.role)} ${badge(statusWord(u))}</p></div>
      <div class="who-a">${u.resume_url ? `<button class="btn btn-green" id="pCv2"><i data-lucide="file-text" class="icon"></i> View CV</button>` : ""}<a class="btn btn-ghost" href="mailto:${esc(u.email)}"><i data-lucide="mail" class="icon"></i> Email</a>
      ${manage ? `${u.role !== "employer" ? `<button class="btn btn-ghost" id="pRole">${u.role === "moderator" ? "Remove moderator" : "Make moderator"}</button>` : ""}<button class="btn btn-ghost" id="pSus">${u.status === "banned" ? "Reactivate" : "Suspend"}</button>${u.status === "banned" ? `<button class="btn btn-ghost danger" id="pDel">Delete account…</button>` : ""}` : ""}</div></div>
    <div class="cols2"><div>${org}${details}${u.role === "employer" ? "" : cvPanel}${money}</div><div>${posted}${u.role === "employer" && !apps.length ? "" : appsPanel}${reports}${history}</div></div>`;
  ["pCv", "pCv2"].forEach((b) => $(b) && ($(b).onclick = () => openCv(u.resume_url, name, u.id)));
  if ($("pRole")) $("pRole").onclick = () => setRole(u, u.role === "moderator" ? "student" : "moderator");
  if ($("pSus")) $("pSus").onclick = () => setSuspended(u, u.status !== "banned");
  if ($("pDel")) $("pDel").onclick = () => deleteUser(u);
  const open = (el) => {
    const a = el.closest("[data-app]"), o = el.closest("[data-opp]");
    if (a) appDetail(apps.find((x) => String(x.id) === a.dataset.app), u);
    if (o) previewListing(listings.find((x) => String(x.id) === o.dataset.opp), { [u.id]: e?.org_name || name });
  };
  $("view").onclick = (ev) => open(ev.target);
}

/* ---------- Search everything ---------- */
function openSearch() {
  openModal(`<button class="close-btn" id="x" aria-label="Close"><i data-lucide="x" class="icon"></i></button><h2>Search</h2><p class="sub">Students, employers and listings.</p><div class="form-group"><input id="gq" type="search" placeholder="Name, email, organisation or listing" autocomplete="off" aria-label="Search"></div><div id="gr" class="found"></div>`);
  $("x").onclick = closeModal;
  let timer, run = 0;
  const go = (hash) => { closeModal(); if (location.hash === "#" + hash) route(); else location.hash = hash; };
  $("gq").oninput = () => {
    clearTimeout(timer); const mine = ++run;
    timer = setTimeout(async () => {
      // Commas, brackets and quotes would change the meaning of the filter, so they are dropped.
      const q = $("gq")?.value.replace(/[,()"\\%*]/g, " ").trim() || "";
      if (q.length < 2) { if ($("gr")) $("gr").innerHTML = ""; return; }
      const [p, e, o] = await Promise.all([
        sb.from("profiles").select("id,full_name,email,role").or(`full_name.ilike.*${q}*,email.ilike.*${q}*`).limit(8),
        sb.from("employer_profiles").select("user_id,org_name,status").ilike("org_name", `%${q}%`).limit(5),
        sb.from("opportunities").select("id,title,company,status").or(`title.ilike.*${q}*,company.ilike.*${q}*`).limit(6),
      ]);
      if (mine !== run || !$("gr")) return;
      const hit = (go, title, note) => `<button type="button" data-go="${esc(go)}"><b>${esc(title)}</b><span>${esc(note)}</span></button>`;
      const group = (name, rows) => (rows.length ? `<h3>${name}</h3>${rows.join("")}` : "");
      $("gr").innerHTML = group("People", (p.data || []).map((x) => hit("person/" + x.id, x.full_name || x.email, x.email + " · " + x.role))) +
        group("Employers", (e.data || []).map((x) => hit("person/" + x.user_id, x.org_name, x.status))) +
        group("Listings", (o.data || []).map((x) => hit("list:" + x.title, x.title, x.company + " · " + x.status))) || `<p class="none">${p.error ? esc(p.error.message) : "No matches."}</p>`;
    }, 250);
  };
  $("gr").onclick = (ev) => { const b = ev.target.closest("[data-go]"); if (!b) return; const g = b.dataset.go; if (g.startsWith("list:")) { preset = { q: g.slice(5) }; go("opportunities"); } else go(g); };
  $("gq").onkeydown = (ev) => { if (ev.key === "Enter") $("gr").querySelector("[data-go]")?.click(); };
  setTimeout(() => $("gq")?.focus(), 30);
}

/* ---------- Settings ---------- */
async function settings(tab) {
  const tabs = isAdmin ? [["security", "Security"], ["avatars", "Avatars"], ["fields", "Applicant details"], ["modules", "Modules"], ["pilot", "Pilot"]] : [["security", "Security"]];
  if (!tabs.some((t) => t[0] === tab)) tab = "security";
  $("view").innerHTML = `<div class="tabrow">${tabs.map(([k, l]) => `<a href="#settings/${k}" class="${k === tab ? "on" : ""}">${l}</a>`).join("")}</div><div id="setPane"></div>`;
  await { security: securityPane, avatars, fields: fieldsView, modules: modulesPane, pilot: pilotPane }[tab]();
}
async function pilotPane() {
  const { data, error } = await sb.from("app_settings").select("value").eq("key", "pilot_mode").maybeSingle();
  if (error) { $("setPane").innerHTML = empty("Could not load pilot mode: " + error.message); return; }
  const on = data?.value === true;
  $("setPane").onchange = null;
  $("setPane").innerHTML = `<div class="panel"><h2>Pilot mode is ${on ? "ON" : "OFF"}</h2>
    <p class="sub">While on: the paywall is off, and new applications, program sign-ups, commissions, CV and photo uploads, phone, WhatsApp and bio are paused. Existing data is not deleted.</p>
    <button class="btn ${on ? "btn-ghost" : "btn-green"}" id="pilotBtn">${on ? "End pilot" : "Switch to pilot"}</button></div>`;
  $("pilotBtn").onclick = async () => {
    if (!(await confirmBox(on ? "End the pilot?" : "Switch to pilot?", on ? "Paused features start again and the paywall returns to its earlier setting." : "Students will not be able to apply, pay or upload while the pilot is on.", on ? "End pilot" : "Switch"))) return;
    const r = await sb.rpc("set_pilot_mode", { p_on: !on }); if (r.error) return toast(r.error.message);
    await log("pilot." + (on ? "off" : "on"), "settings", "pilot_mode"); toast("Pilot mode " + (on ? "off" : "on") + "."); pilotPane();
  };
}
async function modulesPane() {
  const rows = [["programs", "Programs", "Ambassador and other programs students can sign up for."], ["affiliates", "Affiliates", "Referral commissions and payouts."]];
  $("setPane").innerHTML = `<p class="sub">Choose what appears in the admin menu. This does not change what students see.</p><div class="panel">${rows.map(([k, n, note]) => `<label class="mod"><input type="checkbox" data-mod="${k}" ${MODULES[k] ? "checked" : ""}><span><b>${n}</b>${note}</span></label>`).join("")}</div>`;
  $("setPane").onchange = async (e) => {
    const c = e.target.closest("[data-mod]"); if (!c) return; const k = c.dataset.mod;
    const { error } = await sb.from("app_settings").upsert({ key: "module_" + k, value: c.checked, updated_at: new Date().toISOString() });
    if (error) { c.checked = !c.checked; return toast(error.message); }
    MODULES[k] = c.checked; await log("module." + (c.checked ? "show" : "hide"), "settings", k); buildNav(); paintBadges(); document.querySelector('#nav a[data-v="settings"]')?.classList.add("on"); toast("Saved.");
  };
}

/* ---------- Two-step sign-in (authenticator app) ---------- */
const codeInput = (id) => `<input id="${id}" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="6-digit code" aria-label="6-digit code" class="code">`;
async function verifyCode(factorId, id) {
  const code = $(id).value.replace(/\D/g, "");
  if (code.length !== 6) return "Enter the 6-digit code from your authenticator app.";
  const { error } = await sb.auth.mfa.challengeAndVerify({ factorId, code });
  return error ? error.message : null;
}
// Stops an admin who has two-step turned on until the code is entered.
async function mfaGate() {
  if (!sb.auth.mfa) return;
  const level = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  if (!level.data || level.data.nextLevel !== "aal2" || level.data.currentLevel === "aal2") return;
  const factors = await sb.auth.mfa.listFactors(), factor = factors.data?.totp?.[0];
  const gate = document.createElement("div"); gate.className = "gate";
  gate.innerHTML = `<form class="panel"><h2>Two-step sign-in</h2><p class="sub">Enter the code from your authenticator app.</p><div id="gm" class="message hidden"></div>${codeInput("gCode")}<button class="btn btn-submit">Continue</button><button type="button" class="btn btn-ghost" id="gOut" style="width:100%;margin-top:.5rem">Sign out</button></form>`;
  document.body.appendChild(gate); $("gCode").focus();
  $("gOut").onclick = async () => { await sb.auth.signOut(); location.href = "/index.html"; };
  await new Promise((done) => {
    gate.querySelector("form").onsubmit = async (e) => {
      e.preventDefault();
      const problem = factor ? await verifyCode(factor.id, "gCode") : "Could not load your authenticator. Sign out and try again.";
      if (problem) { $("gm").className = "message error"; $("gm").textContent = problem; return; }
      gate.remove(); done();
    };
  });
}
async function securityPane() {
  const pane = $("setPane");
  if (!sb.auth.mfa) { pane.innerHTML = empty("Two-step sign-in is not available."); return; }
  const { data, error } = await sb.auth.mfa.listFactors();
  if (error) { pane.innerHTML = empty("Could not load security settings: " + error.message); return; }
  const factor = data.totp?.[0];
  pane.innerHTML = `<div class="panel sec-p"><h2>Two-step sign-in</h2><p class="none">${factor ? "On. You need a code from your authenticator app each time you sign in." : "Off. Add a second step so a stolen password is not enough to get into the admin area."}</p><div id="sm" class="message hidden"></div><div id="sb">${factor ? `<button class="btn btn-ghost danger" id="mOff">Turn off…</button>` : `<button class="btn btn-green" id="mOn">Turn on</button>`}</div></div>`;
  const problem = (t) => { $("sm").className = "message error"; $("sm").textContent = t; };
  if ($("mOn")) $("mOn").onclick = async () => {
    $("mOn").disabled = true;
    for (const f of (data.all || []).filter((x) => x.status !== "verified")) await sb.auth.mfa.unenroll({ factorId: f.id });
    const en = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: "Nia " + Date.now() });
    if (en.error) { $("mOn").disabled = false; return problem(en.error.message); }
    $("sb").innerHTML = `<ol class="steps"><li>Open Google Authenticator, Microsoft Authenticator or a similar app.</li><li>Scan this code, or type the key below it.</li><li>Enter the 6-digit code the app shows.</li></ol><img class="qr" alt="QR code for your authenticator app" src="${esc(en.data.totp.qr_code)}"><p class="key">${esc(en.data.totp.secret)}</p><form id="mf">${codeInput("mCode")}<button class="btn btn-submit">Confirm</button></form>`;
    $("mf").onsubmit = async (e) => { e.preventDefault(); const bad = await verifyCode(en.data.id, "mCode"); if (bad) return problem(bad); await log("security.mfa_on", "user", me.id); toast("Two-step sign-in is on."); route(); };
  };
  if ($("mOff")) $("mOff").onclick = () => {
    $("sb").innerHTML = `<p class="none">Enter a current code to turn it off.</p><form id="mf">${codeInput("mCode")}<button class="btn btn-danger" style="width:100%;margin-top:.5rem">Turn off two-step sign-in</button></form>`;
    $("mf").onsubmit = async (e) => {
      e.preventDefault(); const bad = await verifyCode(factor.id, "mCode"); if (bad) return problem(bad);
      const r = await sb.auth.mfa.unenroll({ factorId: factor.id }); if (r.error) return problem(r.error.message);
      await log("security.mfa_off", "user", me.id); toast("Two-step sign-in is off."); route();
    };
  };
}

/* ---------- Audit log ---------- */
const ACTIONS = {
  "opportunity.create": "Created a listing", "opportunity.update": "Edited a listing", "opportunity.published": "Published a listing", "opportunity.closed": "Closed a listing", "opportunity.approve": "Approved a listing", "opportunity.decline": "Declined a listing", "opportunity.feature": "Featured a listing", "opportunity.unfeature": "Removed a feature", "opportunity.archive": "Archived a listing", "opportunity.restore": "Restored a listing", "opportunity.delete": "Deleted a listing", "opportunity.bulk_published": "Published several listings", "opportunity.bulk_closed": "Closed several listings", "opportunity.bulk_archive": "Archived several listings", "opportunity.bulk_restore": "Restored several listings", "opportunity.bulk_delete": "Deleted several listings",
  "application.update": "Updated an application", "application.bulk_status": "Updated several applications", "export.applicants": "Exported applicant data", "cv.view": "Opened a CV", "message.send": "Sent a message to applicants",
  "user.role": "Changed a user's role", "user.ban": "Suspended an account", "user.unban": "Reactivated an account", "user.delete": "Deleted an account",
  "employer.approve": "Approved an employer", "employer.reject": "Rejected an employer", "employer.revoke": "Revoked an employer",
  "membership.grant": "Gave a free membership", "paywall.on": "Turned the paywall on", "paywall.off": "Turned the paywall off", "plan.price": "Changed a plan price",
  "affiliate.settings": "Changed affiliate settings", "affiliate.suspend": "Suspended an affiliate", "affiliate.activate": "Activated an affiliate", "affiliate.rate": "Changed a commission rate", "affiliate.paid": "Marked commission as paid",
  "announcement.create": "Sent an announcement", "announcement.toggle": "Showed or hid an announcement", "announcement.delete": "Deleted an announcement",
  "program.create": "Created a program", "program.update": "Edited a program", "program.delete": "Deleted a program",
  "avatar.add": "Added avatars", "avatar.toggle": "Enabled or disabled an avatar", "avatar.delete": "Deleted an avatar", "field.create": "Added an applicant detail", "field.update": "Edited an applicant detail", "field.enable": "Enabled an applicant detail", "field.disable": "Disabled an applicant detail",
  "report.open": "Reopened a report", "report.reviewing": "Started reviewing a report", "report.resolved": "Resolved a report", "report.dismissed": "Dismissed a report",
  "module.show": "Added a module to the menu", "module.hide": "Removed a module from the menu", "security.mfa_on": "Turned on two-step sign-in", "security.mfa_off": "Turned off two-step sign-in",
};
const actionText = (a) => (a.startsWith("undo.") ? "Undid: " + actionText(a.slice(5)).toLowerCase() : ACTIONS[a] || a.replace(/[._]/g, " "));
const AREAS = { opportunity: "Listings", application: "Applications", export: "Data exports", cv: "CV views", message: "Messages", user: "Accounts", employer: "Employers", membership: "Money", paywall: "Money", plan: "Money", affiliate: "Money", announcement: "Platform", program: "Platform", avatar: "Settings", field: "Settings", module: "Settings", security: "Security", report: "Reports" };
const area = (a) => AREAS[a.replace(/^undo\./, "").split(".")[0]] || "Other";
const detailText = (d) => Object.entries(d || {}).filter(([, v]) => v !== null && v !== "").map(([k, v]) => k.replace(/_/g, " ") + ": " + v).join(", ");
async function audit() {
  const data = [];
  for (let i = 0; i < 5000; i += 1000) {
    const r = await sb.from("audit_log").select("*").order("created_at", { ascending: false }).range(i, i + 999); if (r.error) throw r.error;
    data.push(...r.data); if (r.data.length < 1000) break;
  }
  let lim = 50, rg = null, list = data;
  const options = (all, values) => `<option value="">${all}</option>${[...new Set(values)].sort().map((x) => `<option>${esc(x)}</option>`).join("")}`;
  $("view").innerHTML = `<div class="toolbar" id="lBar"><input id="lQ" type="search" placeholder="Search action, person or detail"><select id="lP" aria-label="Person">${options("Everyone", data.map((l) => l.actor_email || "system"))}</select><select id="lA" aria-label="Area">${options("All areas", data.map((l) => area(l.action)))}</select><button class="btn btn-ghost" id="lCsv"><i data-lucide="download" class="icon"></i> Export CSV</button></div><p id="lN" class="ch-sum"></p><div id="lRows"></div>`;
  const draw = () => {
    const q = $("lQ").value.trim().toLowerCase(), who = $("lP").value, ar = $("lA").value;
    list = data.filter((l) => (!who || (l.actor_email || "system") === who) && (!ar || area(l.action) === ar) && NiaCal.has(rg, l.created_at) && (!q || [actionText(l.action), l.actor_email, detailText(l.details)].join(" ").toLowerCase().includes(q)));
    $("lN").textContent = list.length + " of " + data.length + " entries";
    $("lRows").innerHTML = (list.length ? `<div class="tbl t-log"><div class="th"><span>What happened</span><span>Who</span><span>When</span></div>${list.slice(0, lim).map((l) => `<div class="tr"><div class="c-main"><h3>${esc(actionText(l.action))}</h3><p>${esc(detailText(l.details))}</p></div><div data-l="Who">${esc(l.actor_email || "system")}</div><div data-l="When">${new Date(l.created_at).toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" })}</div></div>`).join("")}</div>` : empty("No activity matches.")) + (list.length > lim ? `<button class="btn btn-ghost" id="lMore">Show more (${list.length - lim} left)</button>` : "");
    if ($("lMore")) $("lMore").onclick = () => { lim += 50; draw(); };
  };
  ["lQ", "lP", "lA"].forEach((i) => ($(i).oninput = () => { lim = 50; draw(); })); NiaCal.button($("lBar"), (r) => { rg = r; lim = 50; draw(); }); draw();
  $("lCsv").onclick = () => {
    const cell = (v) => { let t = String(v ?? ""); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; };
    const rows = [["When", "Who", "What happened", "Details", "Code"], ...list.map((l) => [new Date(l.created_at).toISOString(), l.actor_email || "system", actionText(l.action), detailText(l.details), l.action])];
    const url = URL.createObjectURL(new Blob(["\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv" }));
    Object.assign(document.createElement("a"), { href: url, download: "nia-audit-log.csv" }).click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
}

Object.assign(views, { overview, audit, settings, person });
document.getElementById("sideSearch").onclick = openSearch;
