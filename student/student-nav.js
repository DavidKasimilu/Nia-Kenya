// Mobile bottom navigation (Instagram-style) for the student pages. Hidden on desktop by CSS.
// Each page sets <body data-page="home|programs|profile">. Pages call NiaNav.setAvatar(html) once they know the photo.
(() => {
  const page = document.body.dataset.page;
  const items = [
    ["home", "/student/student-dashboard.html", "briefcase", "Opportunities"],
    ["programs", "/student/student-programs.html", "sparkles", "Programs"],
    ["search", "/student/student-dashboard.html#search", "search", "Search"],
    ["messages", "/student/student-messages.html", "message-square", "Messages"],
    ["profile", "/student/student-profile.html", null, "Profile"],
  ];
  const nav = document.createElement("nav");
  nav.className = "bn"; nav.setAttribute("aria-label", "Main");
  nav.innerHTML = items.map(([k, href, icon, label]) => `<a href="${href}" data-k="${k}" aria-label="${label}" title="${label}">${icon ? `<i data-lucide="${icon}" class="icon"></i>` : `<span class="bn-av" id="bnAv"></span>`}<span class="bn-t">${label}</span></a>`).join("");
  document.body.appendChild(nav); document.body.classList.add("has-bn");
  const mark = () => { nav.querySelectorAll("a").forEach((a) => a.classList.toggle("on", a.dataset.k === page)); };
  mark(); window.addEventListener("hashchange", mark);
  nav.querySelector('[data-k="search"]').addEventListener("click", (e) => { if (page === "home" && window.NiaSearch) { e.preventDefault(); NiaSearch.toggle(); } });
  // Unread messages badge (bottom bar + desktop link)
  const targets = () => [nav.querySelector('[data-k="messages"]'), document.querySelector('.top-links a[href="/student/student-messages.html"]')].filter(Boolean);
  function setMsgBadge(c) {
    targets().forEach((t) => { let b = t.querySelector(".nbadge"); if (!b) { b = document.createElement("span"); b.className = "nbadge"; t.appendChild(b); } b.textContent = c > 99 ? "99+" : c; b.classList.toggle("hidden", !(c > 0)); });
  }
  async function refreshMessages() { try { if (typeof sb === "undefined" || !sb) return; const { data: { session } } = await sb.auth.getSession(); if (!session) return; const { data } = await sb.rpc("my_unread_messages"); if (typeof data === "number") setMsgBadge(data); } catch (e) {} }
  // Number of open opportunities, shown on the Opportunities icon (bottom bar and desktop link).
  async function refreshJobs() {
    try {
      if (typeof sb === "undefined" || !sb) return;
      const { data: { session } } = await sb.auth.getSession(); if (!session) return;
      const { count } = await sb.from("opportunities").select("id", { count: "exact", head: true }).eq("status", "published").or(`deadline.is.null,deadline.gt.${new Date().toISOString()}`);
      if (typeof count !== "number") return;
      [nav.querySelector('[data-k="home"]'), document.querySelector('.top-links a[href="/student/student-dashboard.html"]')].filter(Boolean).forEach((t) => {
        let b = t.querySelector(".jbadge"); if (!b) { b = document.createElement("span"); b.className = "nbadge jbadge"; t.appendChild(b); }
        b.textContent = count > 99 ? "99+" : count; b.classList.toggle("hidden", !(count > 0));
        t.setAttribute("aria-label", `Opportunities, ${count} open`);
      });
    } catch (e) {}
  }
  const refresh = () => { refreshMessages(); refreshJobs(); };
  window.NiaNav = { setAvatar(html) { const el = document.getElementById("bnAv"); if (el) el.innerHTML = html; }, refreshMessages };
  document.addEventListener("DOMContentLoaded", () => { refresh(); setInterval(refresh, 60000); document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); }); });
  if (document.readyState !== "loading") refresh();
  if (window.lucide) window.lucide.createIcons();
})();
