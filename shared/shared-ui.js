// Shared interactions: hold to delete, origin-aware menus, magnetic buttons, button progress.
(() => {
  // Hold to delete. Runs in the capture phase so the page's own click handler only sees a completed hold.
  const HOLD = 1100, isDel = (b) => b && !b.disabled && ("hold" in b.dataset || (/^delete( permanently)?$/i.test((b.textContent || "").trim()) && !b.classList.contains("ib") && !b.dataset.bulk));
  let held = null, timer = null, armed = null;
  const stop = () => { clearTimeout(timer); held?.classList.remove("holding"); held = null; };
  const start = (b) => { stop(); held = b; b.classList.add("hold", "holding"); timer = setTimeout(() => { stop(); armed = b; b.click(); armed = null; }, HOLD); };
  const btnOf = (e) => e.target.closest?.("button");
  addEventListener("pointerdown", (e) => { const b = btnOf(e); if (e.button === 0 && isDel(b)) { b.title = "Press and hold to delete"; start(b); } });
  ["pointerup", "pointercancel", "keyup", "blur"].forEach((t) => addEventListener(t, stop, true));
  addEventListener("pointermove", (e) => { if (held && !held.contains(document.elementFromPoint(e.clientX, e.clientY))) stop(); });
  addEventListener("keydown", (e) => { const b = btnOf(e); if ((e.key === "Enter" || e.key === " ") && isDel(b)) { e.preventDefault(); if (!e.repeat) start(b); } });
  addEventListener("contextmenu", (e) => { if (isDel(btnOf(e))) e.preventDefault(); });
  addEventListener("click", (e) => { const b = btnOf(e); if (isDel(b) && b !== armed) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);

  // Menus grow out of whatever opened them.
  addEventListener("click", (e) => {
    const t = e.target.closest?.("button,a"); if (!t) return;
    const r = t.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    requestAnimationFrame(() => document.querySelectorAll(".menu,.navpop,.np,.searchpanel,.nav-links.open").forEach((m) => {
      if (!m.offsetParent && getComputedStyle(m).position !== "fixed") return;
      const b = m.getBoundingClientRect(); m.style.transformOrigin = `${x - b.left}px ${y - b.top}px`;
    }));
  }, true);

  addEventListener("click", (e) => {
    const t = e.target.closest?.("button,a"), m = document.querySelector("#authModal .modal"); if (!t || !m || m.closest(".hidden") === null && m.contains(t)) return;
    const r = t.getBoundingClientRect();
    requestAnimationFrame(() => (m.style.transformOrigin = `${r.left + r.width / 2 - (innerWidth - m.offsetWidth) / 2}px ${r.top + r.height / 2 - (innerHeight - m.offsetHeight) / 2}px`));
  }, true);

  // Magnetic sign in and sign up buttons, mouse only.
  if (matchMedia("(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)").matches) {
    const all = () => document.querySelectorAll("#openModalBtn,[data-open-auth],#loginForm [type=submit],#signupForm [type=submit]");
    addEventListener("pointermove", (e) => all().forEach((b) => {
      const r = b.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      const near = r.width && Math.abs(dx) < r.width / 2 + 40 && Math.abs(dy) < r.height / 2 + 40;
      b.classList.add("magnet"); b.style.translate = near ? `${dx * 0.22}px ${dy * 0.3}px` : "";
    }), { passive: true });
  }

  // Sign in loader: a dot bounces in, becomes the logo, a ring spins until done() draws the tick.
  const N = "M103 133H163V158C177 140 193 131 216 131C253 131 272 157 272 193V268C281 270 296 274 296 281V300H216V279C216 273 225 271 232 269V190C232 172 223 163 208 163C193 163 179 172 170 184V269C181 271 197 273 197 281V300H101V280C101 273 117 270 126 268V161C112 159 103 158 103 150Z";
  function loader(host) {
    const el = document.createElement("div"); el.className = "nl"; el.setAttribute("role", "status");
    el.innerHTML = `<svg viewBox="-40 -40 480 480" width="170" height="170" aria-hidden="true"><circle class="nl-d" cx="200" cy="200" r="197"/><g class="nl-l"><path pathLength="1" d="${N}"/><circle class="nl-i" cx="135" cy="101" r="21"/></g><circle class="nl-r" pathLength="1" cx="200" cy="200" r="222"/><path class="nl-t" pathLength="1" d="M125 205l52 52 100-108"/><circle class="nl-b" cx="200" cy="200" r="24"/></svg><p>Just a moment…</p>`;
    host.classList.add("nl-host"); host.scrollTop = 0; host.appendChild(el);
    const born = Date.now(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
    let finished = null;
    return {
      stop() { if (!finished) { el.remove(); host.classList.remove("nl-host"); } },
      done() { return (finished ||= (async () => { if (!el.isConnected) return; await wait(Math.max(0, 2000 - (Date.now() - born))); el.classList.add("ok"); el.querySelector("p").textContent = "Welcome"; await wait(800); })()); },
    };
  }

  // One plain word for every stored status.
  const WORDS = { new: "New", open: "Open", reviewing: "In review", shortlisted: "Shortlisted", contacted: "Contacted", rejected: "Not selected", withdrawn: "Withdrawn",
    pending: "Awaiting approval", approved: "Approved", declined: "Declined", published: "Live", closed: "Closed", draft: "Draft", archived: "Archived",
    active: "Active", off: "Off", paid: "Paid", gift: "Gift", banned: "Banned", suspended: "Suspended", student: "Student", employer: "Employer", moderator: "Moderator", admin: "Admin",
    resolved: "Resolved", dismissed: "Dismissed" };
  const word = (s) => WORDS[s] || String(s ?? "").replace(/^./, (c) => c.toUpperCase());
  const skeleton = () => `<div class="sk-list" role="status" aria-label="Loading"><i></i><i></i><i></i></div>`;

  // Connects every label to its field, including forms drawn later by scripts.
  let uid = 0;
  const FIELD = "input:not([type=hidden]),select,textarea";
  function linkLabels() {
    document.querySelectorAll("label:not([for])").forEach((l) => {
      if (l.control) return;
      let n = l.nextElementSibling, f = null;
      while (n && !f && n.tagName !== "LABEL") { f = n.matches(FIELD) ? n : n.querySelector(FIELD); n = n.nextElementSibling; }
      if (!f || f.labels.length) return;
      f.id ||= "nia-f" + ++uid; l.htmlFor = f.id;
    });
    document.querySelectorAll(FIELD).forEach((f) => {
      if (f.labels.length || f.hasAttribute("aria-label") || f.hasAttribute("aria-labelledby")) return;
      const name = f.placeholder || f.title || (f.tagName === "SELECT" && f.options[0]?.text) || (f.type === "checkbox" ? "Select" : f.type === "file" ? "Choose a file" : "");
      if (name) f.setAttribute("aria-label", name);
    });
  }
  let queued = false;
  new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; linkLabels(); }); } }).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener("DOMContentLoaded", linkLabels);

  window.NiaUI = {
    loader,
    word,
    skeleton,
    async recipients(sb, id, box) {
      box.textContent = "Loading…";
      const { data, error } = await sb.rpc("message_recipient_list", { p_id: String(id) });
      box.textContent = error ? "Could not load recipients: " + error.message : data.length ? "" : "No recipients recorded.";
      (data || []).forEach((r) => { const p = document.createElement("p"); p.className = "rcp"; p.textContent = `${r.name || "Unnamed"} · ${r.email || "no email"} · ${r.read_at ? "Read" : "Not read"}`; box.appendChild(p); });
    },
    progress(btn, ms = 1300) {
      btn.style.setProperty("--ms", ms + "ms"); btn.textContent = "Applying…"; btn.classList.add("progress");
      return new Promise((r) => setTimeout(r, ms));
    },
  };
})();
