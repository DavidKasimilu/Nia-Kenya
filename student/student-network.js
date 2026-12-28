// Student dashboard: reconnect after network loss, and pull down to refresh on phones.
(() => {
  const css = document.createElement("style");
  css.textContent = `html,body{overscroll-behavior-y:contain}
#netBar{position:fixed;left:50%;bottom:90px;transform:translateX(-50%);z-index:900;background:#111;color:#fff;padding:.55rem 1rem;border-radius:99px;font-size:.85rem;white-space:nowrap}
#ptr{position:fixed;left:50%;top:0;z-index:900;width:42px;height:42px;margin-left:-21px;border-radius:50%;background:#fff;box-shadow:0 4px 14px #0003;display:grid;place-items:center;transform:translateY(-60px)}
#ptr i{width:22px;height:22px;border-radius:50%;border:3px solid #dcf2e3;border-top-color:#0a7d32}
#ptr.spin i{animation:ptr .7s linear infinite}@keyframes ptr{to{transform:rotate(360deg)}}`;
  document.head.appendChild(css);
  const bar = document.createElement("div"); bar.id = "netBar"; bar.setAttribute("role", "status"); bar.hidden = true;
  const ptr = document.createElement("div"); ptr.id = "ptr"; ptr.setAttribute("aria-hidden", "true"); ptr.innerHTML = "<i></i>";
  document.body.append(bar, ptr);
  let busy = false, timer;
  async function refresh() {
    if (busy || !state.user) return;
    busy = true; ptr.classList.add("spin"); ptr.style.transform = "translateY(80px)";
    try { await Promise.all([loadFeed(true), new Promise((r) => setTimeout(r, 600))]); }
    finally { busy = false; ptr.classList.remove("spin"); ptr.style.transform = ""; }
  }
  const say = (t, ms) => { clearTimeout(timer); bar.textContent = t; bar.hidden = false; if (ms) timer = setTimeout(() => (bar.hidden = true), ms); };
  const offline = () => say("You are offline. Waiting for the network…");
  addEventListener("offline", offline);
  addEventListener("online", () => { say("Back online.", 2500); state.user ? refresh() : location.reload(); });
  if (!navigator.onLine) offline();

  let y0 = null, pull = 0;
  addEventListener("touchstart", (e) => {
    const blocked = busy || (state.view || "home") !== "home" || scrollY > 0 || e.touches.length > 1 || e.target.closest(".modal-overlay,.np,.menu");
    y0 = blocked ? null : e.touches[0].clientY; pull = 0;
  }, { passive: true });
  addEventListener("touchmove", (e) => {
    if (y0 === null) return;
    pull = Math.max(0, Math.min(130, (e.touches[0].clientY - y0) * 0.6));
    if (!pull) return;
    ptr.style.transform = `translateY(${pull - 50}px)`; ptr.firstChild.style.transform = `rotate(${pull * 4}deg)`;
  }, { passive: true });
  const end = () => {
    if (y0 === null) return; y0 = null; ptr.firstChild.style.transform = "";
    if (pull > 75 && navigator.onLine) refresh(); else ptr.style.transform = "";
  };
  addEventListener("touchend", end); addEventListener("touchcancel", end);
})();
