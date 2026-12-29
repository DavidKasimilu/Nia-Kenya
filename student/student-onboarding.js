// Three short steps for a new student: details, CV, what they are looking for. Skippable, and offered again from a bar.
(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const DETAILS = [["full_name", "Full name", "name", true], ["phone", "Phone", "tel", true], ["county", "County of residence", "address-level1"], ["institution", "Institution", "organization"], ["course", "Course", "off"]];
  let o, step = 1;
  const missing = () => window.NiaPilot?.on ? !o.profile.full_name || !o.profile.course : !o.profile.full_name || !o.profile.phone || !o.profile.course || !o.profile.resume_url;
  const skipKey = () => "nia_onboard_skip_" + o.user.id;
  const skipped = () => { try { return !!localStorage.getItem(skipKey()); } catch (e) { return false; } };

  function bar() {
    const b = $("finishBar");
    b.classList.toggle("hidden", !missing());
    if (!missing()) return;
    b.innerHTML = `<span>${window.NiaPilot?.on ? "Finish your profile." : o.profile.resume_url ? "Finish your profile so employers can reach you." : "Add your CV before you apply."}</span><button type="button" class="btn btn-primary btn-sm" id="finishBtn">Finish setup</button>`;
    $("finishBtn").onclick = () => show(!o.profile.full_name || !o.profile.phone || !o.profile.course ? 1 : 2);
  }
  function close() { $("onboardModal").classList.add("hidden"); try { localStorage.setItem(skipKey(), "1"); } catch (e) {} bar(); }
  const fail = (t) => { const m = $("obMsg"); m.className = "message error"; m.textContent = t; };
  const head = (title, text) => `<button type="button" class="close-btn" id="obX" aria-label="Close">×</button><p class="ob-step">Step ${step} of 3</p><div class="ob-bar"><i style="width:${(step / 3) * 100}%"></i></div><h2 id="obTitle">${title}</h2><p class="sub">${text}</p><div id="obMsg" class="message hidden"></div>`;

  function show(n) {
    if (window.NiaPilot?.on && n === 2) n = 3;
    step = n;
    const box = $("obBody");
    $("onboardModal").classList.remove("hidden");
    if (step === 1) {
      box.innerHTML = `${head("Your details", window.NiaPilot?.on ? "Only the basics. You apply directly with each organisation." : "Employers see these when you apply.")}<form id="obForm">${DETAILS.filter(([k]) => !(window.NiaPilot?.on && k === "phone")).map(([k, label, auto, req]) => `<div class="form-group"><label for="ob_${k}">${label}</label><input id="ob_${k}" name="${k}" autocomplete="${auto}" ${k === "phone" ? 'type="tel"' : ""} ${req ? "required" : ""} maxlength="120" value="${esc(o.profile[k])}"></div>`).join("")}<button class="btn btn-submit" id="obNext">Continue</button></form>`;
      $("obForm").onsubmit = async (e) => {
        e.preventDefault(); const f = new FormData(e.target), row = {};
        DETAILS.filter(([k]) => !(window.NiaPilot?.on && k === "phone")).forEach(([k]) => (row[k] = String(f.get(k) || "").trim() || null));
        $("obNext").disabled = true;
        const { error } = await o.sb.from("profiles").update({ ...row, updated_at: new Date().toISOString() }).eq("id", o.user.id);
        if (error) { $("obNext").disabled = false; return fail(error.message); }
        Object.assign(o.profile, row); o.onSaved(row); show(2);
      };
    } else if (step === 2) {
      const has = !!o.profile.resume_url;
      box.innerHTML = `${head("Your CV", "You need one to apply. PDF, DOC or DOCX, up to 30 MB.")}${has ? `<p class="ob-ok">✓ Your CV is uploaded.</p>` : ""}<label class="btn ${has ? "btn-ghost" : "btn-primary"} ob-wide" for="obCv" id="obCvLbl">${has ? "Replace CV" : "Choose a file"}</label><input type="file" id="obCv" accept=".pdf,.doc,.docx" class="hidden"><p class="fine">No CV yet? <a href="/student/student-cv.html" style="text-decoration:underline">Build one on Nia</a>.</p><button type="button" class="btn ${has ? "btn-submit" : "btn-ghost"} ob-wide" id="obNext">${has ? "Continue" : "Skip for now"}</button>`;
      $("obNext").onclick = () => show(3);
      $("obCv").onchange = async () => {
        const file = $("obCv").files[0]; if (!file) return;
        if (!/\.(pdf|docx?)$/i.test(file.name)) return fail("Choose a PDF, DOC or DOCX file.");
        if (file.size > 30 * 1024 * 1024) return fail("File is larger than 30 MB.");
        $("obCvLbl").textContent = "Uploading…";
        const path = `${o.user.id}/${Date.now()}_${file.name.replace(/[^\w.\-]/g, "_")}`;
        const up = await o.sb.storage.from("resumes").upload(path, file, { upsert: false });
        if (up.error) { show(2); return fail("Upload failed: " + up.error.message); }
        const { error } = await o.sb.from("profiles").update({ resume_url: path, updated_at: new Date().toISOString() }).eq("id", o.user.id);
        if (error) { show(2); return fail("Could not save CV: " + error.message); }
        o.profile.resume_url = path; o.onSaved({ resume_url: path }); show(2);
      };
    } else {
      box.innerHTML = `${head("What are you looking for?", "We show your matches and can email you new ones.")}${NiaAlerts.formHtml({})}<button type="button" class="btn btn-submit ob-wide" id="obNext">Show my matches</button>`;
      $("obNext").onclick = async () => {
        const prefs = NiaAlerts.read(box);
        $("obNext").disabled = true;
        const { error } = await NiaAlerts.save(o.sb, o.user.id, prefs);
        if (error) { $("obNext").disabled = false; return fail(error.message); }
        close(); o.showMatches(prefs);
      };
    }
    $("obX").onclick = close;
    box.scrollTop = 0;
  }

  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && o && !$("onboardModal").classList.contains("hidden")) close(); });

  window.NiaOnboard = {
    start(options) {
      o = options;
      if (o.staff || !missing()) return;
      bar();
      // Offered once by itself to someone who has not filled anything in yet.
      if (!skipped() && !o.profile.phone && !o.profile.resume_url && !(window.NiaPilot?.on && !missing())) show(1);
    },
  };
})();
