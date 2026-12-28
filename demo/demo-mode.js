// Nia demo mode: sample data held in this browser tab only. It does nothing unless
// /demo/demo.html switched it on. While on, the database client is replaced, so no
// real account, student or payment can be read or changed.
(() => {
  const store = window.sessionStorage;
  let role;
  try { role = store.getItem("niaDemo"); } catch (e) { return; }
  if (!["student", "employer", "admin"].includes(role)) return;

  const lock = (name, value) => Object.defineProperty(window, name, { value, writable: false }); // later scripts cannot swap it back
  const HOME = { student: "/student/student-dashboard.html", employer: "/employer/employer.html", admin: "/admin/admin.html" };

  /* ---------- sample data ---------- */
  const ago = (d) => new Date(Date.now() - d * 864e5).toISOString(), ahead = (d) => ago(-d);
  const about = "Support the team with day-to-day work, prepare weekly reports and learn from experienced staff. Applicants should be organised, curious and able to communicate clearly in English and Kiswahili.";
  const build = () => {
    const opportunities = [
      ["Marketing Intern", "Demo Foods Ltd", "Nairobi", "Internship", "published"], ["ICT Attachment", "Example Water Co.", "Mombasa", "Attachment", "published"],
      ["Junior Accountant", "Sample Traders", "Nakuru", "Job", "published"], ["Quality Assurance Trainee", "Demo Foods Ltd", "Nairobi", "Job", "published"],
      ["Graphic Design Intern", "Example Studio", "Remote", "Internship", "published"], ["Field Data Officer", "Demo Farmers Co-op", "Voi", "Job", "pending"],
      ["Sales Attachment", "Demo Foods Ltd", "Thika", "Attachment", "published"], ["Electrical Engineering Attachment", "Sample Power Services", "Kisumu", "Attachment", "closed"],
    ].map(([title, company, location, type, status], i) => ({
      id: "o" + i, title, company, location, type, status, description: about, created_at: ago(i * 3 + 1), deadline: ahead(i === 0 ? 3 : 10 + i * 2),
      featured: i === 0, verified_at: status === "published" ? ago(1) : null, archived_at: null, required_fields: [],
      employer_id: company === "Demo Foods Ltd" || i === 5 ? "demo-employer" : null,
      work_mode: ["On site", "Hybrid", "Remote"][i % 3], pay: i % 2 ? null : "KES 15,000 a month", duration: "3 months",
    }));
    const first = ["Achieng", "Brian", "Faith", "Kevin", "Mercy", "Hassan", "Joy", "Peter", "Amina", "Dennis", "Lucy", "Victor"];
    const last = ["Otieno", "Mwangi", "Chebet", "Mutua", "Wanjiru", "Ali", "Nekesa", "Kiprono"];
    const uni = ["Taita Taveta University", "University of Nairobi", "Kenyatta University", "Moi University"];
    const students = Array.from({ length: 48 }, (_, i) => {
      const name = first[i % first.length] + " " + last[(i + Math.floor(i / 8)) % last.length], done = i % 5 !== 4;
      return {
        id: i ? "s" + i : "demo-student", email: `student${i + 1}@example.com`, full_name: name, role: "student", status: "active", created_at: ago(i * 2),
        institution: done ? uni[i % uni.length] : null, course: done ? "BSc Information Technology" : null, resume_url: done ? "sample-cv.pdf" : null,
        county: "Nairobi", phone: "+254 700 000 000",
      };
    });
    const staff = [
      { id: "demo-employer", email: "employer@example.com", full_name: "Demo Contact", role: "employer", status: "active", created_at: ago(60) },
      { id: "demo-admin", email: "admin@example.com", full_name: "Demo Admin", role: "admin", status: "active", created_at: ago(90) },
    ];
    // 29 students with a CV apply; some reach the shortlist and a few are placed.
    const applications = [];
    students.filter((s) => s.resume_url).slice(0, 29).forEach((s, i) => {
      for (let k = 0; k < (i % 3 === 0 ? 2 : 1); k++) {
        const status = k ? "new" : i < 5 ? "contacted" : i < 13 ? "shortlisted" : ["new", "reviewing", "new", "rejected"][i % 4];
        applications.push({
          id: "a" + applications.length, user_id: s.id, user_email: s.email, opportunity_id: ["o0", "o3", "o6", "o1", "o2", "o4"][(i + k * 2) % 6],
          status, created_at: ago((i % 20) + k + 1), answers: {}, resume_url: "sample-cv.pdf",
          shortlisted_at: ["shortlisted", "contacted"].includes(status) ? ago(2) : null, placed_at: i < 3 && !k ? ago(1) : null,
        });
      }
    });
    return {
      opportunities, applications, profiles: [...students, ...staff],
      employer_profiles: [
        { user_id: "demo-employer", org_name: "Demo Foods Ltd", status: "approved", contact_name: "Demo Contact", location: "Nairobi", phone: "+254 700 000 000", about: "A sample food company hiring early-career talent.", created_at: ago(60) },
        { user_id: "s40", org_name: "Example Studio", status: "pending", contact_name: "Sample Person", created_at: ago(2) },
      ],
      plans: [{ code: "ten", name: "10 days", amount_kes: 130, active: true }, { code: "monthly", name: "1 month", amount_kes: 250, active: true }, { code: "quarter", name: "3 months", amount_kes: 390, active: true }],
      app_settings: [{ key: "subscriptions_required", value: false }],
      application_fields: [{ key: "phone", label: "Phone", input_type: "tel", active: true }],
      payments: Array.from({ length: 9 }, (_, i) => ({ id: i + 1, user_id: "s" + (i + 1), amount_kes: [130, 250, 390][i % 3], source: "paystack", days_added: 30, created_at: ago(i * 3 + 1) })),
      subscriptions: Array.from({ length: 9 }, (_, i) => ({ user_id: "s" + (i + 1), paid_until: ahead(20 - i) })),
      listing_reports: [{ id: "r1", reason: "expired", status: "open", reporter_id: "s3", created_at: ago(1), opportunities: opportunities[2], opportunity_id: "o2" }],
      saved_listings: [{ user_id: "demo-student", opportunity_id: "o1", created_at: ago(1) }],
      audit_log: [{ action: "opportunity.create", actor_email: "admin@example.com", created_at: ago(1), details: { title: "Marketing Intern" } }],
      announcements: [{ id: 1, message: "Demo: new attachment listings are live", active: true, created_at: ago(2) }],
      programs: [{ id: "p1", title: "Campus ambassador", kind: "ambassador", status: "published", summary: "Represent Nia on your campus.", reward: "20% commission", created_at: ago(9), description: "Share Nia with classmates." }],
    };
  };
  let T = null;
  try { T = JSON.parse(store.getItem("niaDemoData")); } catch (e) {}
  T ||= build();
  const save = () => { try { store.setItem("niaDemoData", JSON.stringify(T)); } catch (e) {} };

  /* ---------- a small stand-in for the database client ---------- */
  const me = () => T.profiles.find((p) => p.id === "demo-" + role);
  const user = () => ({ id: "demo-" + role, email: me().email, user_metadata: {} });
  function from(table) {
    const filters = []; let one = false, head = false, op = null, payload = null, limit = null, range = null, order = null, columns = "";
    const like = (col, pattern) => { const q = String(pattern).replace(/[%*]/g, "").toLowerCase(); return (r) => String(r[col] || "").toLowerCase().includes(q); };
    const run = () => {
      T[table] ||= [];
      let rows = T[table].filter((r) => filters.every((f) => f(r)));
      if (op === "insert") {
        rows = [].concat(payload).map((r, i) => ({ id: "n" + Date.now() + i, created_at: new Date().toISOString(), ...(table === "applications" ? { status: "new" } : {}), ...r }));
        T[table].push(...rows);
      } else if (op === "update") rows.forEach((r) => Object.assign(r, payload));
      else if (op === "delete") T[table] = T[table].filter((r) => !rows.includes(r));
      else if (op === "upsert") {
        rows = [].concat(payload);
        const key = { applicant_notes: "application_id", staff_notes: "ref_id", app_settings: "key", alert_prefs: "user_id" }[table] || "id";
        rows.forEach((row) => { const old = T[table].find((r) => r[key] === row[key]); old ? Object.assign(old, row) : T[table].push({ ...row }); });
      }
      if (op) save();
      if (order) rows = [...rows].sort((a, b) => (a[order[0]] > b[order[0]] ? 1 : -1) * (order[1] ? 1 : -1));
      const count = rows.length;
      if (range) rows = rows.slice(range[0], range[1] + 1);
      if (limit != null) rows = rows.slice(0, limit);
      const out = rows.map((r) => (columns.includes("opportunities") && r.opportunity_id ? { ...r, opportunities: T.opportunities.find((o) => o.id === r.opportunity_id) || null } : { ...r }));
      return { data: head ? null : one ? out[0] || null : out, count, error: null };
    };
    const query = new Proxy({}, {
      get(_, method) {
        if (method === "then") return (ok, no) => Promise.resolve().then(run).then(ok, no);
        return (a, b) => {
          const has = (r) => a in r;
          if (method === "select") { columns = String(a || ""); if (b?.head) head = true; }
          else if (["insert", "update", "delete", "upsert"].includes(method)) { op = method; payload = a; }
          else if (method === "eq") filters.push((r) => !has(r) || String(r[a]) === String(b));
          else if (method === "neq") filters.push((r) => !has(r) || String(r[a]) !== String(b));
          else if (method === "in") filters.push((r) => !has(r) || b.map(String).includes(String(r[a])));
          else if (method === "is") filters.push((r) => (r[a] ?? null) === b);
          else if (method === "lt") filters.push((r) => r[a] < b);
          else if (method === "gt") filters.push((r) => !has(r) || r[a] > b);
          else if (method === "gte") filters.push((r) => !has(r) || r[a] >= b);
          else if (method === "lte") filters.push((r) => !has(r) || r[a] <= b);
          else if (method === "ilike") filters.push(like(a, b));
          else if (method === "or" && !/deadline/.test(a)) { const parts = a.split(",").map((p) => { const [col, , ...rest] = p.split("."); return like(col, rest.join(".")); }); filters.push((r) => parts.some((p) => p(r))); }
          else if (method === "order") order = [a, b?.ascending !== false];
          else if (method === "maybeSingle" || method === "single") one = true;
          else if (method === "limit") limit = a;
          else if (method === "range") range = [a, b];
          return query;
        };
      },
    });
    return query;
  }

  const students = () => T.profiles.filter((p) => p.role === "student");
  const funnel = (days) => {
    const since = days ? ago(days) : "";
    const s = students().filter((p) => p.created_at >= since).map((p) => {
      const a = T.applications.filter((x) => x.user_id === p.id && x.status !== "withdrawn");
      return { complete: !!(p.full_name && p.institution && p.course && p.resume_url), applied: a.length > 0, short: a.some((x) => x.shortlisted_at || x.placed_at || ["shortlisted", "contacted"].includes(x.status)), placed: a.some((x) => x.placed_at) };
    });
    const n = (f) => s.filter(f).length;
    return { signed_up: s.length, completed: n((x) => x.complete), applied: n((x) => x.complete && x.applied), shortlisted: n((x) => x.complete && x.applied && x.short), placed: n((x) => x.complete && x.applied && x.short && x.placed), applied_incomplete: n((x) => x.applied && !x.complete) };
  };
  const forListing = (id) => T.applications.filter((a) => a.opportunity_id === id);
  const RPC = {
    funnel_stats: (p) => funnel(p?.p_days),
    admin_dashboard_stats: () => ({ opportunities_open: T.opportunities.filter((o) => o.status === "published").length, opportunities_total: T.opportunities.length, applications_total: T.applications.length, applications_new: T.applications.filter((a) => a.status === "new").length, applications_7d: T.applications.filter((a) => a.created_at >= ago(7)).length, students_total: students().length, students_7d: students().filter((s) => s.created_at >= ago(7)).length, users_banned: 0 }),
    traction_stats: () => ({ active_7d: 21, active_30d: 34, per_listing: Math.round((T.applications.length / T.opportunities.length) * 10) / 10, response_hours: 26, responded: 19, placements: T.applications.filter((a) => a.placed_at).length }),
    admin_listing_stats: () => T.opportunities.map((o) => ({ opportunity_id: o.id, applicants: forListing(o.id).length, saves: 2, open_reports: o.id === "o2" ? 1 : 0 })),
    employer_listing_stats: () => T.opportunities.map((o, i) => ({ opportunity_id: o.id, views: 140 - i * 14, saves: 12 - i })),
    employer_set_application_status: (p) => { const a = T.applications.find((x) => x.id === p.p_id); if (a) { a.status = p.p_status; if (["shortlisted", "contacted"].includes(p.p_status)) a.shortlisted_at ||= new Date().toISOString(); save(); } return null; },
    withdraw_application: (p) => { const a = T.applications.find((x) => x.id === (p?.p_id ?? p?.p_application)); if (a) { a.status = "withdrawn"; save(); } return null; },
    public_employer: () => [{ org_name: "Demo Foods Ltd", about: "A sample food company hiring early-career talent.", location: "Nairobi", website: "https://example.com", logo_url: null, since: ago(60), live_listings: 3 }],
    public_listing: (p) => { const o = T.opportunities.find((x) => x.id === p?.p_id); return o && o.status === "published" ? o : null; },
    my_affiliate_stats: () => ({ joined: false }),
    my_unread_messages: () => 0,
    my_unread_notifications: () => 0,
    message_recipient_list: () => [],
  };

  // A one-page sample CV, so the CV viewer has something to show.
  const samplePdf = () => {
    const text = "BT /F1 22 Tf 60 760 Td (Sample CV - demo only) Tj 0 -34 Td /F1 13 Tf (Education: BSc Information Technology) Tj 0 -22 Td (Skills: Excel, research, HTML) Tj 0 -22 Td (This is not a real person.) Tj ET";
    const parts = ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>", "<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>", `<</Length ${text.length}>>stream\n${text}\nendstream`, "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>"];
    let pdf = "%PDF-1.4\n"; const at = [];
    parts.forEach((p, i) => { at.push(pdf.length); pdf += `${i + 1} 0 obj\n${p}\nendobj\n`; });
    const x = pdf.length;
    pdf += `xref\n0 6\n0000000000 65535 f \n${at.map((o) => String(o).padStart(10, "0") + " 00000 n ").join("\n")}\ntrailer<</Size 6/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`;
    return new Blob([pdf], { type: "application/pdf" });
  };

  const off = () => { try { store.removeItem("niaDemo"); store.removeItem("niaDemoData"); } catch (e) {} };
  const ok = (data = null) => Promise.resolve({ data, error: null });
  const no = () => Promise.resolve({ data: null, error: { message: "This is switched off in the demo." } });
  const client = {
    from,
    rpc: (name, args) => Promise.resolve().then(() => ({ data: RPC[name] ? RPC[name](args) : null, error: null })),
    auth: {
      getSession: () => ok({ session: { user: user(), access_token: "demo" } }),
      getUser: () => ok({ user: user() }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signOut: () => { off(); return ok(); },
      updateUser: no, resetPasswordForEmail: no, signInWithPassword: no, signUp: no,
      mfa: { getAuthenticatorAssuranceLevel: () => ok({ currentLevel: "aal1", nextLevel: "aal1" }), listFactors: () => ok({ all: [], totp: [] }), enroll: no, challengeAndVerify: no, unenroll: no },
    },
    storage: { from: () => ({ upload: () => ok({}), remove: () => ok(), list: () => ok([]), download: () => ok(samplePdf()), createSignedUrl: () => ok({ signedUrl: URL.createObjectURL(samplePdf()) }), getPublicUrl: () => ({ data: { publicUrl: "" } }) }) },
  };
  lock("supabase", { createClient: () => client });
  // No money and no live server calls while the demo is on.
  lock("PaystackPop", { setup: () => ({ openIframe: () => alert("Payments are switched off in the demo.") }) });
  const realFetch = window.fetch.bind(window);
  window.fetch = (input, init) => (String(input?.url || input).startsWith(typeof GATEWAY_URL === "string" ? GATEWAY_URL : "https://nia-gateway.") ? Promise.reject(new Error("Demo mode")) : realFetch(input, init));

  /* ---------- the label that stays on every screen ---------- */
  const label = () => {
    const bar = document.createElement("div");
    bar.id = "demoBar";
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", "Demo mode");
    bar.innerHTML = `<style>
      #demoBar{position:fixed;left:50%;transform:translateX(-50%);bottom:12px;z-index:9999;display:flex;align-items:center;gap:.25rem;padding:.3rem .35rem .3rem .9rem;border-radius:99px;background:#111;color:#fff;font:600 12.5px/1.2 Inter,system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.3);white-space:nowrap}
      #demoBar b{color:#ffd166;margin-right:.35rem}
      #demoBar button{font:inherit;color:#fff;background:none;border:0;border-radius:99px;padding:.45rem .6rem;cursor:pointer}
      #demoBar button[aria-pressed=true]{background:#fff;color:#111}
      @media (max-width:860px){#demoBar{bottom:calc(74px + env(safe-area-inset-bottom));font-size:11.5px}#demoBar .long{display:none}}
    </style><b>DEMO<span class="long"> · sample data</span></b>${Object.keys(HOME).map((r) => `<button type="button" data-r="${r}" aria-pressed="${r === role}">${r[0].toUpperCase() + r.slice(1)}</button>`).join("")}<button type="button" data-r="exit">Exit</button>`;
    bar.addEventListener("click", (e) => {
      const r = e.target.closest("button")?.dataset.r; if (!r) return;
      if (r === "exit") { off(); location.href = "/"; return; }
      store.setItem("niaDemo", r); location.href = HOME[r];
    });
    document.body.appendChild(bar);
  };
  if (document.body) label(); else addEventListener("DOMContentLoaded", label);
})();
