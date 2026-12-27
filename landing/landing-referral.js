// Remembers an affiliate code from a link like  index.html?ref=ABC1234  for 30 days.
(() => {
  const c = new URLSearchParams(location.search).get("ref");
  if (c && /^[A-Za-z0-9]{4,12}$/.test(c)) { try { localStorage.setItem("nia_ref", JSON.stringify({ c: c.toUpperCase(), t: Date.now() })); } catch (e) {} }
})();
// Employers arrive from employers.html?next=employer ... we send them to the employer page after sign-in.
(() => { if (new URLSearchParams(location.search).get("next") === "employer") { try { localStorage.setItem("nia_next", "employer"); } catch (e) {} } })();
// A visitor who chose a job on the listing page gets it opened after signing in (kept for 7 days).
(() => { const j = new URLSearchParams(location.search).get("job"); if (j && /^[A-Za-z0-9-]{1,40}$/.test(j)) { try { localStorage.setItem("nia_job", JSON.stringify({ id: j, t: Date.now() })); } catch (e) {} } })();
