// Nia date-range calendar, shared by the admin views.
(() => {
  const ICON = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" style="vertical-align:-3px;margin-right:.35rem"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/></svg>`;
  const key = (d) => new Date(d).toLocaleDateString("en-CA", { timeZone: "Africa/Nairobi" });
  const iso = (y, m, d) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
  const nice = (k) => new Date(k + "T12:00:00Z").toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const last = (n) => ({ from: key(Date.now() - (n - 1) * 864e5), to: key(Date.now()) });
  const css = document.createElement("style");
  css.textContent = `.ncal-bg{position:fixed;inset:0;z-index:1000;background:#0006;display:grid;place-items:center;padding:1rem}
.ncal{background:#fff;color:#111;border-radius:16px;padding:1rem;width:min(340px,100%);box-shadow:0 20px 50px #0004}
.ncal header,.ncal footer{display:flex;justify-content:space-between;align-items:center;gap:.4rem;flex-wrap:wrap}
.ncal .g{display:grid;grid-template-columns:repeat(7,1fr);gap:2px;margin:.7rem 0;text-align:center}
.ncal button{border:0;background:none;color:inherit;border-radius:8px;padding:.45rem;cursor:pointer;font:inherit}
.ncal button:hover{background:#eee}.ncal .in{background:#dcf2e3}.ncal .end{background:#0a7d32;color:#fff}.ncal small{color:#666}`;
  document.head.appendChild(css);
  function open(range, done, single = false) {
    let from = range?.from || null, to = range?.to || null;
    let [y, m] = (to || key(Date.now())).split("-").map(Number); m -= 1;
    const bg = document.createElement("div"); bg.className = "ncal-bg"; document.body.appendChild(bg);
    const close = () => bg.remove(), finish = (r) => { close(); done(r); };
    function draw() {
      const lead = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7, days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
      let cells = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => `<small>${d}</small>`).join("") + "<span></span>".repeat(lead);
      for (let d = 1; d <= days; d++) { const k = iso(y, m, d); cells += `<button type="button" data-k="${k}" class="${k === from || k === to ? "end" : from && to && k > from && k < to ? "in" : ""}">${d}</button>`; }
      bg.innerHTML = `<div class="ncal" role="dialog" aria-label="Choose dates"><header><button data-s="-1" aria-label="Previous month">‹</button><b>${new Date(Date.UTC(y, m, 15)).toLocaleDateString("en-KE", { month: "long", year: "numeric" })}</b><button data-s="1" aria-label="Next month">›</button></header>
        <div class="g">${cells}</div><p><small>${from ? nice(from) + (to ? " to " + nice(to) : ": now pick the end date") : single ? "Pick a date" : "Pick the start date"}</small></p>
        <footer><span>${single ? "" : `<button data-n="7">7 days</button><button data-n="30">30 days</button>`}</span><span><button data-a="clear">Clear</button><button data-a="ok" class="end">Apply</button></span></footer></div>`;
    }
    bg.onclick = (e) => {
      e.stopPropagation();
      if (e.target === bg) return close();
      const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
      if (d.n) return finish(last(+d.n));
      if (d.a === "clear") return finish(null);
      if (d.a === "ok") return finish(from ? { from, to: to || from } : null);
      if (d.s) { const x = new Date(Date.UTC(y, m + +d.s, 1)); y = x.getUTCFullYear(); m = x.getUTCMonth(); }
      if (d.k && single) return finish({ from: d.k, to: d.k });
      if (d.k) { if (!from || to) { from = d.k; to = null; } else if (d.k < from) { to = from; from = d.k; } else to = d.k; }
      draw();
    };
    draw();
  }
  // Every date field on the page opens this calendar instead of the browser's own.
  const enhance = () => document.querySelectorAll('input[type="date"]').forEach((i) => {
    i.type = "text"; i.readOnly = true; i.placeholder = "No date chosen";
    const b = document.createElement("button"); b.type = "button"; b.className = "btn btn-ghost"; b.innerHTML = ICON + "Choose date"; i.after(b);
    i.onclick = b.onclick = (e) => { e.stopPropagation(); open(i.value ? { from: i.value, to: i.value } : null, (r) => { i.value = r ? r.from : ""; i.dispatchEvent(new Event("input", { bubbles: true })); }, true); };
  });
  if (window.MutationObserver) new MutationObserver(enhance).observe(document.documentElement, { childList: true, subtree: true });

  window.NiaCal = {
    key, last,
    has: (r, at) => !r || (key(at) >= r.from && key(at) <= r.to),
    button(host, onChange, range = null) {
      const b = document.createElement("button"); b.type = "button"; b.className = "btn btn-ghost"; host.appendChild(b);
      const label = () => { b.innerHTML = ICON + (range ? nice(range.from) + " – " + nice(range.to) : "All dates"); };
      b.onclick = (e) => { e.stopPropagation(); open(range, (r) => { range = r; label(); onChange(r); }); };
      label();
    },
  };
})();
