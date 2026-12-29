// Light or dark. Follows the phone until the student picks one with the switch in Profile.
(() => {
  const KEY = "nia_theme", phone = matchMedia("(prefers-color-scheme: dark)");
  const saved = () => { try { return localStorage.getItem(KEY); } catch (e) { return null; } };
  let choice = saved();
  const isDark = () => (choice ? choice === "dark" : phone.matches);
  function apply() {
    const dark = isDark();
    // student-theme.css keeps its dark rules in one @media block, which is switched on or off here.
    for (const sheet of document.styleSheets) {
      if (!sheet.href?.endsWith("/student/student-theme.css")) continue;
      for (const rule of sheet.cssRules) if (rule.media && (rule.niaDark ||= rule.media.mediaText.includes("prefers-color-scheme"))) rule.media.mediaText = dark ? "screen" : "not all";
    }
    document.documentElement.style.colorScheme = dark ? "dark" : "light";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#161618" : "#ffffff");
    document.getElementById("themeSwitch")?.setAttribute("aria-checked", String(dark));
  }
  apply();
  phone.addEventListener("change", apply);
  addEventListener("storage", (e) => { if (e.key === KEY) { choice = e.newValue; apply(); } });
  document.addEventListener("DOMContentLoaded", () => {
    apply();
    const button = document.getElementById("themeSwitch");
    if (button) button.onclick = () => {
      const dark = !isDark();
      // Choosing what the phone already uses goes back to following the phone.
      choice = dark === phone.matches ? null : dark ? "dark" : "light";
      try { choice ? localStorage.setItem(KEY, choice) : localStorage.removeItem(KEY); } catch (e) {}
      document.documentElement.classList.add("theme-fade"); apply();
      setTimeout(() => document.documentElement.classList.remove("theme-fade"), 350);
    };
  });
})();
