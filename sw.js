// Nia service worker: lets the site be installed and opens the app shell when offline.
// Network first, so a new deploy shows up straight away. Only same-origin GET requests are handled;
// Supabase, Paystack, Cloudflare and CDN requests are never touched.
const V = "nia-v17";
const SHELL = ["/shared/shared-theme.js", "/student/student-theme.css", "/shared/shared-pilot.js", "/student/student-states.js", "/student/student-polish.css", "/student/student-declutter.css", "/student/student-tabs.js", "/shared/shared-font.css", "/assets/fonts/inter.woff2", "/assets/vendor/lucide.min.js", "/student/student-cv.html", "/landing/landing.js", "/landing/landing-proof.js", "/shared/shared-config.js", "/shared/shared-pwa.js", "/student/student-dashboard.js", "/student/student-profile.js", "/student/student-messages.js", "/student/student-programs.js", "/index.html", "/student/student-dashboard.html", "/student/student-programs.html", "/student/student-messages.html", "/student/student-profile.html", "/shared/shared-base.css", "/shared/shared-dashboard.css", "/student/student-profile.css", "/landing/landing.css", "/student/student-nav.js", "/student/student-network.js", "/shared/shared-ui.js", "/shared/shared-ui.css", "/student/student-notify.js", "/student/student-alerts.js", "/student/student-plans.js", "/student/student-pay.js", "/assets/images/logo1-tight.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(V).then((c) => Promise.allSettled(SHELL.map((u) => c.add(u)))).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin) return;
  // The font and icon files never change, so the saved copy is used first.
  if (/^\/assets\/(fonts|vendor)\//.test(u.pathname)) return e.respondWith(caches.match(r).then((m) => m || fetch(r).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(V).then((c) => c.put(r, copy)); } return res; })));
  e.respondWith(
    fetch(r).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(V).then((c) => c.put(r, copy)); } return res; })
      .catch(() => caches.match(r).then((m) => m || (r.mode === "navigate" ? caches.match("/index.html") : Response.error())))
  );
});
