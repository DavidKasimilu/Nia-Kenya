// The Messages view inside the student dashboard.
window.NiaMessages = (() => {
  let items = null, open = null;
  const when = (iso) => { const m = Math.floor((Date.now() - new Date(iso)) / 6e4); return m < 1 ? "Just now" : m < 60 ? m + " min ago" : m < 1440 ? Math.floor(m / 60) + " h ago" : Math.floor(m / 1440) + " d ago"; };
  const box = () => document.getElementById("msgList"), all = () => document.getElementById("readAll");

  function render() {
    all().classList.toggle("hidden", !items.some((r) => !r.read_at));
    box().innerHTML = items.length ? items.map((r) => { const m = r.opportunity_messages;
      return `<article class="msg ${r.read_at ? "" : "new"} ${open === String(m.id) ? "open" : ""}" data-m="${esc(m.id)}"><div class="mi2"><i data-lucide="${m.sender_role === "employer" ? "building-2" : "megaphone"}" class="icon"></i></div>
        <div class="mb"><div class="mh"><b>${esc(m.sender_name)}</b><small>${when(m.created_at)}</small></div><div class="mo">About: ${esc(m.opp_title)}${m.opp_company ? ", " + esc(m.opp_company) : ""}</div><h4>${esc(m.title)}</h4>${m.body ? `<p class="mt">${esc(m.body)}</p>` : ""}</div>${r.read_at ? "" : `<span class="udot" aria-label="Unread"></span>`}</article>`; }).join("")
      : `<div class="empty"><i data-lucide="message-square" class="icon"></i><p>No messages yet</p></div>`;
    icons();
  }
  async function load() {
    const { data, error } = await sb.from("message_recipients").select("read_at, created_at, opportunity_messages(id,title,body,opp_title,opp_company,sender_name,sender_role,created_at)").eq("user_id", state.user.id).order("created_at", { ascending: false }).limit(100);
    if (error) { if (!items) box().innerHTML = `<div class="empty">Could not load messages. Please refresh.</div>`; return; }
    items = (data || []).filter((r) => r.opportunity_messages); render();
  }
  box().onclick = (e) => {
    const id = e.target.closest("[data-m]")?.dataset.m; if (!id) return;
    open = open === id ? null : id;
    const r = items.find((x) => String(x.opportunity_messages.id) === id);
    if (r && !r.read_at) { r.read_at = new Date().toISOString(); sb.rpc("mark_messages_read", { p_ids: [r.opportunity_messages.id] }).then(() => window.NiaNav?.refreshMessages()); }
    render();
  };
  all().onclick = async () => { await sb.rpc("mark_all_messages_read"); items.forEach((r) => (r.read_at ||= new Date().toISOString())); render(); window.NiaNav?.refreshMessages(); };
  return { load };
})();
