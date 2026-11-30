// Final results podium, shared by the guest page and the admin preview.
import { CRAWL_NAME } from "./config.js";
import { esc, medal } from "./common.js";

// Plays the podium in `el` for `rows` ([{ id, name, total, rank }], best first).
// meId highlights that player; onClose runs when Close is tapped. Options: { label } shows a banner (e.g. "Preview").
export function playFinale(el, rows, meId, onClose, opts = {}) {
  // Places go by score: everyone on the top score shares gold, the next score is silver, then bronze.
  const levels = [...new Set(rows.map((r) => r.total))].sort((a, b) => b - a);
  const group = (lvl) => (lvl === undefined ? [] : rows.filter((r) => r.total === lvl));
  const [g1, g2, g3] = [group(levels[0]), group(levels[1]), group(levels[2])];
  const spoon = levels.length > 3 ? group(levels[levels.length - 1]) : [];
  const names = (g) => g.map((r) => `<span class="${r.id === meId ? "me" : ""}">${esc(r.name)}</span>`).join(" &amp; ");
  const step = (g, place, md, metal) => `<div class="step s${place} ${g.length ? "" : "empty"}">
      <div class="who"><div class="medal ${metal}">${md}</div><div class="nm">${g.length ? names(g) : "—"}</div>
        ${g.length ? `<div class="sc">${g[0].total.toLocaleString()}</div>` : ""}</div>
      <div class="block"><span>${place}</span></div></div>`;
  const mine = rows.find((r) => r.id === meId);
  const ord = (n) => n + (["th", "st", "nd", "rd"][(n % 100 > 10 && n % 100 < 14) ? 0 : (n % 10 < 4 ? n % 10 : 0)] || "th");
  const colors = ["#e6b94c", "#5fd08a", "#ef6b5b", "#3f7fd6", "#f4ecd8", "#d9a521"];
  const confetti = Array.from({ length: 70 }, (_, k) =>
    `<i style="left:${Math.random() * 100}%;background:${colors[k % colors.length]};animation-delay:${(6.3 + Math.random() * 1.2).toFixed(2)}s;animation-duration:${(2.4 + Math.random() * 1.6).toFixed(2)}s"></i>`).join("");
  el.innerHTML = `<div class="confetti">${confetti}</div>
    <div class="fin-inner">
      ${opts.label ? `<div class="fin-preview">${esc(opts.label)}</div>` : ""}
      <div class="fin-title"><div class="sub">🎄 ${esc(CRAWL_NAME)} 🍺</div><h1>And the winners are…</h1></div>
      <div class="podium">${step(g2, 2, "🥈", "silver")}${step(g1, 1, "🥇", "gold")}${step(g3, 3, "🥉", "bronze")}</div>
      ${spoon.length ? `<div class="spoon"><div class="sp">🥄</div><div><div class="lbl">Wooden spoon</div><div class="nm">${names(spoon)}</div><div class="sc">${spoon[0].total.toLocaleString()} points</div></div></div>` : ""}
      ${mine ? `<div class="fin-me">You finished <b>${ord(mine.rank)}</b> with <b>${mine.total.toLocaleString()}</b> points</div>` : ""}
      <div class="fin-list card">${rows.map((r) => `<div class="score ${r.id === meId ? "me" : ""}"><div class="rank">${medal(r.rank)}</div><div class="name">${esc(r.name)}</div><div class="pts">${r.total.toLocaleString()}</div></div>`).join("")}</div>
      <div class="row wrapr fin-close">
        ${opts.replay ? `<button class="btn ghost" id="finReplay" style="flex:1">↺ Play again</button>` : ""}
        <button class="btn" id="finClose" style="flex:1">Close</button></div>
    </div>`;
  el.classList.remove("hidden");
  el.scrollTop = 0;
  document.getElementById("finClose").onclick = () => { el.classList.add("hidden"); el.innerHTML = ""; onClose?.(); };
  document.getElementById("finReplay")?.addEventListener("click", () => playFinale(el, rows, meId, onClose, opts));
}
