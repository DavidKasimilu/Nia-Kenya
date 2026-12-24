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

  // Magnetic sign in and sign up buttons, mouse only.
  if (matchMedia("(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)").matches) {
    const all = () => document.querySelectorAll("#openModalBtn,[data-open-auth],#loginForm [type=submit],#signupForm [type=submit]");
    addEventListener("pointermove", (e) => all().forEach((b) => {
      const r = b.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      const near = r.width && Math.abs(dx) < r.width / 2 + 40 && Math.abs(dy) < r.height / 2 + 40;
      b.classList.add("magnet"); b.style.translate = near ? `${dx * 0.22}px ${dy * 0.3}px` : "";
    }), { passive: true });
  }

  window.NiaUI = {
    progress(btn, ms = 1300) {
      btn.style.setProperty("--ms", ms + "ms"); btn.textContent = "Applying…"; btn.classList.add("progress");
      return new Promise((r) => setTimeout(r, ms));
    },
  };
})();
