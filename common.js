import { STARTING_POINTS, WITNESS_MAX_PER_PUB } from "./config.js";

export const LETTERS = ["A", "B", "C", "D"];

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const slug = (name) => name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);

export const toList = (obj) => (Array.isArray(obj) ? obj : Object.values(obj || {}));

// Fastest-finger points: a correct answer scores QUIZ_MAX_POINTS if instant, sliding to half that at the buzzer.
export const QUIZ_MAX_POINTS = 250;
export function pointsFor(ms, durationMs) {
  const frac = Math.min(Math.max(ms / durationMs, 0), 1);
  return Math.round(QUIZ_MAX_POINTS * (1 - 0.5 * frac));
}

// Builds the ranked scoreboard: [{id, name, total, rank}]
export function scoreboard(players, points) {
  const rows = Object.entries(players || {}).map(([id, p]) => {
    const pts = points?.[id] || {};
    const total = STARTING_POINTS + Object.values(pts).reduce((a, b) => a + (Number(b) || 0), 0);
    return { id, name: p.name, total };
  });
  rows.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  let rank = 0, prev = null;
  rows.forEach((r, i) => { if (r.total !== prev) { rank = i + 1; prev = r.total; } r.rank = rank; });
  return rows;
}

export const medal = (rank) => ({ 1: "🥇", 2: "🥈", 3: "🥉" }[rank] || rank);

export const WITNESS_POINTS = 500;

// Is player `me` allowed to judge `target`'s challenge at pub `pub`?
// witness = { [pubIndex]: { [targetId]: { by, r } } }
export function witnessCheck(me, target, pub, players, witness) {
  if (me === target) return { ok: false, why: "That's you" };
  const mp = players?.[me]?.partner, tp = players?.[target]?.partner;
  if (mp === target || tp === me) return { ok: false, why: "Your partner — someone else must judge" };
  const done = witness?.[pub]?.[target];
  if (done) return { ok: false, done };
  if (witness?.[pub - 1]?.[target]?.by === me) return { ok: false, why: "You judged them at the last pub" };
  const mine = Object.values(witness?.[pub] || {}).filter((v) => v?.by === me).length;
  if (mine >= WITNESS_MAX_PER_PUB) return { ok: false, why: `You've already judged ${WITNESS_MAX_PER_PUB} people here` };
  return { ok: true };
}

// Each challenge pub is judged one way only: "complete" (+500 when witnessed) or "fail" (−500 when witnessed).
export const witnessMode = (pub) => (pub?.witness === "fail" ? "fail" : pub?.witness === "none" ? "none" : "complete");

// ---------- umpire calls (all-night rules) ----------
// The admin awards or deducts points; each call is stored as
// players/{person}/calls/{id} = { pts, pub, at }  (pub = index of the rule's pub, or -1 for "other")
// and counted in points/{person}/call_{id} = pts.
export function umpireCalls(players) {
  const out = [];
  Object.entries(players || {}).forEach(([who, p]) => Object.entries(p?.calls || {}).forEach(([id, v]) => {
    if (v) out.push({ id, who, pts: Number(v.pts) || 0, pub: typeof v.pub === "number" ? v.pub : -1, at: typeof v.at === "number" ? v.at : Date.now() });
  }));
  return out.sort((a, b) => b.at - a.at); // newest first
}
export const ruleName = (pubs, i) => {
  if (i < 0 || !pubs?.[i]) return "Other";
  const t = String(pubs[i].challenge || "").split(/[:.!\n🎄🎅🍺✈️🇮🇪]/)[0].trim();
  return `Pub ${i + 1}${t ? `: ${t.slice(0, 36)}` : ""}`;
};

// Pub-names quiz: points for every pub in exactly the right spot, plus a bonus for a perfect order.
export const ORDER_POINTS_EACH = 500;
export const ORDER_PERFECT_BONUS = 1000;
export function scoreOrder(order, items, answer) {
  let right = 0;
  answer.forEach((a, k) => { const c = order?.[k]; if (c != null && c >= 0 && items[c] === items[a]) right++; });
  const pts = right * ORDER_POINTS_EACH + (right === answer.length && right > 0 ? ORDER_PERFECT_BONUS : 0);
  return { right, pts };
}
