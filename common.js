import { STARTING_POINTS, PENALTY_IN_A_ROW, PENALTY_COOLDOWN_MIN, PENALTY_SAME_RULE_MIN, WITNESS_MAX_PER_PUB } from "./config.js";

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

// ---------- all-night penalties ----------
// Each penalty is stored with the person who gave it: players/{giver}/pens/{id} = { t: target, pub, at }
// and deducted from the target: points/{target}/pen_{id} = -PENALTY_POINTS.
export function allPenalties(players) {
  const out = [];
  Object.entries(players || {}).forEach(([by, p]) => Object.entries(p?.pens || {}).forEach(([id, v]) => {
    if (v) out.push({ id, by, t: v.t, pub: v.pub, at: typeof v.at === "number" ? v.at : Date.now() });
  }));
  return out.sort((a, b) => a.at - b.at);
}

// When the most recent pub was unlocked (server ms). Unlocking a new pub resets everyone's penalty run and cooldown.
export const lastUnlockAt = (pubs) => Math.max(0, ...(pubs || []).map((p) => (p?.unlocked && typeof p.unlockedAt === "number" ? p.unlockedAt : 0)));

// How many penalties `me` can give right now. { left, until } — until is a server time (ms) when blocked by the cooldown.
// Only penalties given since the latest pub unlock (resetAt) count.
export function penaltyStatus(me, players, now, resetAt = 0) {
  const cool = PENALTY_COOLDOWN_MIN * 60000;
  const mine = allPenalties(players).filter((x) => x.by === me && x.at >= resetAt);
  if (!mine.length) return { left: PENALTY_IN_A_ROW, until: 0 };
  const last = mine[mine.length - 1];
  if (now - last.at >= cool) return { left: PENALTY_IN_A_ROW, until: 0 };
  let streak = 1; // penalties in a row: a gap of a full cooldown or more starts a new run
  for (let k = mine.length - 1; k > 0 && mine[k].at - mine[k - 1].at < cool; k--) streak++;
  if (streak >= PENALTY_IN_A_ROW) return { left: 0, until: last.at + cool };
  return { left: PENALTY_IN_A_ROW - streak, until: 0 };
}

// Can `me` penalise `target` for the all-night rule at pub index `pub`?
export function penaltyCheck(me, target, pub, players, now) {
  if (me === target) return { ok: false, why: "That's you" };
  const mp = players?.[me]?.partner, tp = players?.[target]?.partner;
  if (mp === target || tp === me) return { ok: false, why: "Your partner — someone else must catch them" };
  const all = allPenalties(players);
  const mine = all.filter((x) => x.by === me);
  if (mine.length && mine[mine.length - 1].t === target) return { ok: false, why: "You penalised them last — pick someone else first" };
  const recent = all.filter((x) => x.t === target && x.pub === pub && now - x.at < PENALTY_SAME_RULE_MIN * 60000).pop();
  if (recent) {
    const mins = Math.max(1, Math.round((now - recent.at) / 60000));
    return { ok: false, why: `Already penalised for this ${now - recent.at < 60000 ? "just now" : `${mins} min ago`} by ${players?.[recent.by]?.name || "someone"}` };
  }
  return { ok: true };
}

// Pub-names quiz: points for every pub in exactly the right spot, plus a bonus for a perfect order.
export const ORDER_POINTS_EACH = 500;
export const ORDER_PERFECT_BONUS = 1000;
export function scoreOrder(order, items, answer) {
  let right = 0;
  answer.forEach((a, k) => { const c = order?.[k]; if (c != null && c >= 0 && items[c] === items[a]) right++; });
  const pts = right * ORDER_POINTS_EACH + (right === answer.length && right > 0 ? ORDER_PERFECT_BONUS : 0);
  return { right, pts };
}
