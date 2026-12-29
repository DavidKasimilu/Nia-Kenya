// Nia pilot mode: hides paused features. The database (database-10-pilot.sql) does the enforcing.
(() => {
  const P = (window.NiaPilot = { on: false });
  P.link = (o) => (/^(https?:\/\/|mailto:)/i.test(o?.source_url || "") ? o.source_url : null);
  const css = document.createElement("style");
  css.textContent = [
    'label[for="profileResume"]', "#cvCard small", "#cvCard:not(:has(#viewCv))", "#payModal", "#price", 'a[href$="#price"]', '[data-tab="applications"]', '[data-tab="subscription"]', '[data-tab="affiliate"]',
    "#tab-applications", "#tab-subscription", "#tab-affiliate", ".form-group:has(#profilePhone)", ".form-group:has(#profileWhatsapp)",
    ".form-group:has(#profileBio)", 'label[for="avFile"]',
    "#avGrid", "#bigAvatar:not(:has(img)) span", "#avatarModal small", 'a[href$="student-programs.html"]', 'a[href$="student-cv.html"]',
    ".applied-note a", ".job-asks", "h3:has(+ .job-asks)",
  ].map((s) => "html.pilot " + s).join(",") + "{display:none!important}html:not(.pilot) .pilot-only,html.pilot .pilot-hide{display:none!important}html.pilot #bigAvatar:not(:has(img)){pointer-events:none}";
  document.head.appendChild(css);
  function words() {
    if (!P.on) return;
    const set = (el, t) => el && (el.textContent = t);
    const step = document.querySelector(".from-price")?.closest("li");
    if (step) { set(step.querySelector("h3"), "Apply at the source"); set(step.querySelector("p"), "Follow the link and apply directly with the organisation."); }
    document.querySelectorAll("details").forEach((d) => /What does Nia cost/.test(d.textContent) && set(d.querySelector("p"), "Nia is free during the pilot."));
    set(document.getElementById("note"), "Nia is free during the pilot. You apply directly with the organisation.");
  }
  function apply(on) {
    P.on = on; document.documentElement.classList.toggle("pilot", on); words();
    if (on && /\/student\/student-(programs|cv)(\.html)?$/.test(location.pathname)) location.replace("/student/student-dashboard.html");
  }
  const realFetch = window.fetch.bind(window);
  window.fetch = (url, opts) => (P.on && String(url?.url || url).includes("/rpc/claim_referral")
    ? Promise.resolve(new Response("null", { headers: { "Content-Type": "application/json" } })) : realFetch(url, opts));
  try { apply(localStorage.getItem("nia_pilot") === "1"); } catch {}
  document.addEventListener("DOMContentLoaded", words);
  // Resolves once the live setting is known (or could not be fetched).
  P.ready = realFetch(GATEWAY_URL + "/rest/v1/rpc/pilot_on", { method: "POST", headers: { apikey: EDGE_KEY, "Content-Type": "application/json" }, body: "{}" })
    .then((r) => (r.ok ? r.json() : null))
    .then((v) => { if (typeof v !== "boolean") return; apply(v); try { localStorage.setItem("nia_pilot", v ? "1" : "0"); } catch {} })
    .catch(() => {});
})();
