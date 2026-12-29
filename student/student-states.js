// Placeholders shaped like the content, and empty states with an icon and a few words.
const skeleton = (kind = "card", n = 3) => `<div class="sk sk-${kind}" aria-hidden="true"><i></i><b></b><b></b></div>`.repeat(n);
const emptyBox = (icon, text, extra = "") => `<div class="empty"><i data-lucide="${icon}" class="icon"></i><p>${text}</p>${extra}</div>`;
