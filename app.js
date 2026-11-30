import * as store from "./store.js";
import { CRAWL_NAME, WITNESS_MAX_PER_PUB, PENALTY_POINTS, PENALTY_IN_A_ROW, PENALTY_COOLDOWN_MIN } from "./config.js";
import { esc, toList, scoreboard, medal, LETTERS, witnessCheck, witnessMode, WITNESS_POINTS, ORDER_POINTS_EACH, ORDER_PERFECT_BONUS, allPenalties, penaltyStatus, penaltyCheck, lastUnlockAt } from "./common.js";

document.title = CRAWL_NAME;
const $app = document.getElementById("app");
const $quiz = document.getElementById("quiz");
const $fin = document.getElementById("finale");

const S = { pubs: null, players: null, points: null, current: null, quiz: null, witness: {}, myAnswer: null, tab: "pubs", open: {}, penRule: null, finale: null, loaded: false };
let me = JSON.parse(localStorage.getItem("crawl_me") || "null");
let answerUnsub = null, answerKey = null, tick = null;

// ---------- subscriptions ----------
store.on("pubs", (v) => { S.pubs = v; S.loaded = true; render(); });
store.on("players", (v) => { S.players = v || {}; render(); });
store.on("points", (v) => { S.points = v || {}; render(); if (S.quiz?.status === "revealed") renderQuiz(); });
store.on("current", (v) => { const moved = S.current !== null && v !== S.current; S.current = v; S.open = {}; render(); if (moved && S.tab === "pubs") document.getElementById("here")?.scrollIntoView({ behavior: "smooth", block: "start" }); });
store.on("witness", (v) => { S.witness = v || {}; render(); });
store.on("quiz", (v) => { S.quiz = v; watchAnswer(); renderQuiz(); });
store.on("quizLog/finale", (v) => { S.finale = v; renderFinale(); render(); });

function watchAnswer() {
  const key = S.quiz?.key && me ? `${S.quiz.key}/${me.id}` : null;
  if (key === answerKey) return;
  answerUnsub?.(); answerUnsub = null; answerKey = key; S.myAnswer = null;
  if (key) answerUnsub = store.on(`answers/${key}`, (v) => { S.myAnswer = v; renderQuiz(); });
}

// ---------- pick your name ----------
function renderJoin() {
  const players = Object.entries(S.players || {}).sort((a, b) => a[1].name.localeCompare(b[1].name));
  $app.innerHTML = `
    <div class="join">
      <div class="pint">🎄🍺</div>
      <h1>${esc(CRAWL_NAME)}</h1>
      ${players.length ? `<p class="muted">Who are you? Tap your name.</p>
        <div class="namegrid">${players.map(([id, p]) => `<button class="namebtn" data-id="${esc(id)}">${esc(p.name)}</button>`).join("")}</div>
        <p class="muted" style="font-size:14px">Name missing? Ask the organiser to add you.</p>`
      : `<div class="card muted">Waiting for the organiser to add everyone's names…</div>`}
    </div>`;
  $app.querySelectorAll(".namebtn").forEach((b) => (b.onclick = () => {
    const id = b.dataset.id;
    if (!confirm(`You're ${S.players[id].name}?`)) return;
    me = { id }; localStorage.setItem("crawl_me", JSON.stringify(me));
    watchAnswer(); render(); renderQuiz();
  }));
}

// ---------- pick your partner ----------
function renderPartner() {
  const mine = S.players[me.id];
  const options = Object.entries(S.players)
    .filter(([id, p]) => id !== me.id && (!p.partner || p.partner === me.id))
    .sort((a, b) => a[1].name.localeCompare(b[1].name));
  $app.innerHTML = `
    <div class="join">
      <div class="pint">💑</div>
      <h1>Hi ${esc(mine.name)}!</h1>
      <p class="muted">Is your partner on the crawl with you? You can't judge each other's challenges.</p>
      <div class="namegrid">
        ${options.map(([id, p]) => `<button class="namebtn" data-id="${esc(id)}">${esc(p.name)}</button>`).join("")}
        <button class="namebtn none" data-id="none">No partner :-(</button>
      </div>
      <button class="linkbtn" id="back">← That's not me</button>
    </div>`;
  $app.querySelectorAll(".namebtn").forEach((b) => (b.onclick = async () => {
    const pid = b.dataset.id;
    if (pid !== "none" && !confirm(`Your partner is ${S.players[pid].name}?`)) return;
    await setPartner(me.id, pid);
  }));
  document.getElementById("back").onclick = () => { me = null; localStorage.removeItem("crawl_me"); render(); };
}

async function setPartner(id, pid) {
  const upd = {};
  const old = S.players[id]?.partner;
  if (old && old !== "none" && S.players[old]?.partner === id) upd[`players/${old}/partner`] = null;
  upd[`players/${id}/partner`] = pid;
  if (pid !== "none") upd[`players/${pid}/partner`] = id;
  await store.update("/", upd);
}

// ---------- main ----------
function render() {
  if (!S.loaded || S.players === null) return;
  if (me && !S.players[me.id]) { me = null; localStorage.removeItem("crawl_me"); } // removed by admin
  if (!me) { renderJoin(); renderQuiz(); return; }
  const mine = S.players[me.id];
  if (!mine.partner) { renderPartner(); return; }

  const pubs = toList(S.pubs);
  const rules = activeRules(pubs);
  if (S.tab === "pens" && !rules.length) S.tab = "pubs";
  const body = S.tab === "pubs" ? pubsHtml(pubs) : S.tab === "pens" ? pensHtml(rules) : scoresHtml();
  const partner = mine.partner !== "none" ? S.players[mine.partner]?.name : null;
  $app.innerHTML = `
    <header class="top">
      <h1>${esc(CRAWL_NAME)}</h1>
      <div class="who">🍺 ${esc(mine.name)}${partner ? `<br><span style="font-size:13px">💑 ${esc(partner)}</span>` : ""}<br>
        <button id="partnerBtn">change partner</button> · <button id="leave">not you?</button></div>
    </header>
    ${body}
    <nav class="tabs">
      <button data-tab="pubs" class="${S.tab === "pubs" ? "on" : ""}">Pubs</button>
      ${rules.length ? `<button data-tab="pens" class="${S.tab === "pens" ? "on" : ""}">🚨 Penalties</button>` : ""}
      <button data-tab="scores" class="${S.tab === "scores" ? "on" : ""}">Scoreboard</button>
    </nav>`;
  $app.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => { S.tab = b.dataset.tab; render(); window.scrollTo(0, 0); }));
  $app.querySelectorAll("[data-toggle]").forEach((b) => (b.onclick = () => {
    const i = Number(b.dataset.toggle); S.open[i] = !isOpen(i); render();
  }));
  $app.querySelectorAll("[data-judge]").forEach((b) => (b.onclick = () => judge(Number(b.dataset.pub), b.dataset.judge)));
  $app.querySelectorAll("[data-undo]").forEach((b) => (b.onclick = () => undo(Number(b.dataset.pub), b.dataset.undo)));
  $app.querySelectorAll("[data-rule]").forEach((b) => (b.onclick = () => { S.penRule = Number(b.dataset.rule); render(); }));
  $app.querySelectorAll("[data-pen]").forEach((b) => (b.onclick = () => penalise(S.penRule, b.dataset.pen)));
  $app.querySelectorAll("[data-unpen]").forEach((b) => (b.onclick = () => unpenalise(b.dataset.unpen)));
  document.getElementById("replayFinale")?.addEventListener("click", () => { localStorage.removeItem("crawl_finale_seen"); renderFinale(true); });
  document.getElementById("leave").onclick = () => {
    if (!confirm("Switch to a different name on this phone?")) return;
    me = null; localStorage.removeItem("crawl_me"); render(); renderQuiz();
  };
  document.getElementById("partnerBtn").onclick = async () => {
    if (!confirm("Pick your partner again?")) return;
    const upd = { [`players/${me.id}/partner`]: null };
    const old = mine.partner;
    if (old && old !== "none" && S.players[old]?.partner === me.id) upd[`players/${old}/partner`] = null;
    await store.update("/", upd);
  };
}

// Current pub's witness list starts open; others start collapsed.
const isOpen = (i) => (S.open[i] ?? S.current === i);

function pubsHtml(pubs) {
  if (!pubs.length) return `<div class="card muted">The pubs haven't been set up yet. Hang tight!</div>`;
  return pubs.map((p, i) => {
    const unlocked = !!p.unlocked, here = S.current === i, quiz = p.type === "quiz";
    const judged = Object.keys(S.witness?.[i] || {}).length, total = Object.keys(S.players).length;
    return `
      <div class="card pub ${here ? "current" : ""} ${unlocked ? "" : "locked"}" ${here ? 'id="here"' : ""}>
        <div class="num">${i + 1}</div>
        <div style="flex:1;min-width:0">
          <h3>${esc(p.name)}${here ? '<span class="tag here">You are here</span>' : ""}${quiz && unlocked ? '<span class="tag quiz">Quiz</span>' : ""}</h3>
          ${unlocked
            ? `<div class="challenge">${esc(p.challenge)}</div>
               ${quiz ? "" : witnessMode(p) === "none" ? `<div class="allnight">🌙 All-night rule. Catch someone breaking it? Go to <button class="linkbtn" data-tab="pens">🚨 Penalties</button> (−${PENALTY_POINTS}).</div>` : `<button class="witness-toggle" data-toggle="${i}">
                  ${isOpen(i) ? "▾" : "▸"} ${witnessMode(p) === "fail" ? "Witness failures" : "Witness completions"} <span class="muted">(${judged}/${total} judged)</span></button>
                  ${isOpen(i) ? witnessHtml(i) : ""}`}`
            : `<div class="muted">🔒 Challenge unlocks when you get there</div>`}
        </div>
      </div>`;
  }).join("");
}

function witnessHtml(pub) {
  const mode = witnessMode(toList(S.pubs)[pub]);
  const rows = Object.entries(S.players).sort((a, b) => a[1].name.localeCompare(b[1].name)).map(([id, p]) => {
    const chk = witnessCheck(me.id, id, pub, S.players, S.witness);
    let right;
    if (chk.done) {
      const by = S.players[chk.done.by]?.name || "someone";
      right = `<span class="verdict ${chk.done.r}">${chk.done.r === "done" ? "✅ +500" : "❌ −500"}</span>`;
      const mineTick = chk.done.by === me.id;
      return `<div class="wrow"><div class="wname">${esc(p.name)}<div class="wsub">witnessed by ${mineTick ? "you" : esc(by)}${mineTick ? ` · <button class="linkbtn" data-undo="${esc(id)}" data-pub="${pub}">undo</button>` : ""}</div></div>${right}</div>`;
    }
    if (!chk.ok) return `<div class="wrow off"><div class="wname">${esc(p.name)}<div class="wsub">${esc(chk.why)}</div></div></div>`;
    return `<div class="wrow"><div class="wname">${esc(p.name)}</div>
      ${mode === "fail"
        ? `<button class="jbtn fail" data-judge="${esc(id)}" data-pub="${pub}">❌ Failed −500</button>`
        : `<button class="jbtn done" data-judge="${esc(id)}" data-pub="${pub}">✅ Completed +500</button>`}</div>`;
  });
  const used = Object.values(S.witness?.[pub] || {}).filter((v) => v?.by === me.id).length;
  const hint = (mode === "fail"
    ? "Catch someone failing this challenge? Tap their name: −500 to them."
    : "Seen someone complete this challenge? Tap their name: +500 to them.")
    + ` You can judge ${WITNESS_MAX_PER_PUB} people per pub (${Math.max(0, WITNESS_MAX_PER_PUB - used)} left).`;
  return `<p class="muted" style="font-size:13px;margin:8px 0 0">${hint}</p><div class="wlist">${rows.join("")}</div>`;
}

async function judge(pub, target) {
  const r = witnessMode(toList(S.pubs)[pub]) === "fail" ? "fail" : "done";
  const chk = witnessCheck(me.id, target, pub, S.players, S.witness);
  if (!chk.ok) return;
  const name = S.players[target].name;
  if (!confirm(r === "done" ? `${name} COMPLETED the challenge?\n\n+${WITNESS_POINTS} points to ${name}` : `${name} FAILED the challenge?\n\n−${WITNESS_POINTS} points to ${name}`)) return;
  try {
    await store.update("/", {
      [`witness/${pub}/${target}`]: { by: me.id, r, at: store.TS },
      [`points/${target}/w${pub}`]: r === "done" ? WITNESS_POINTS : -WITNESS_POINTS,
    });
  } catch (e) { alert("Someone else just judged them."); }
}

async function undo(pub, target) {
  const w = S.witness?.[pub]?.[target];
  if (!w || w.by !== me.id) return;
  if (!confirm(`Undo your verdict for ${S.players[target]?.name}?`)) return;
  await store.update("/", { [`witness/${pub}/${target}`]: null, [`points/${target}/w${pub}`]: null });
}

function scoresHtml() {
  const rows = scoreboard(S.players, S.points);
  if (!rows.length) return `<div class="card muted">No one has joined yet.</div>`;
  return `${S.finale ? `<button class="btn block" id="replayFinale" style="margin-bottom:12px">🏆 Watch the results again</button>` : ""}
    <h2 style="margin:0 0 10px">Scoreboard</h2>
    <div class="card" style="padding:0;overflow:hidden">
      ${rows.map((r) => `
        <div class="score ${r.id === me.id ? "me" : ""}">
          <div class="rank">${medal(r.rank)}</div>
          <div class="name">${esc(r.name)}</div>
          <div class="pts">${r.total.toLocaleString()}</div>
        </div>`).join("")}
    </div>`;
}

// ---------- all-night penalties ----------
const activeRules = (pubs) => pubs.map((p, i) => ({ p, i })).filter(({ p }) => p && p.unlocked && p.type !== "quiz" && witnessMode(p) === "none");
const ago = (ms) => (ms < 60000 ? "just now" : ms < 3600000 ? `${Math.round(ms / 60000)} min ago` : `${Math.floor(ms / 3600000)} h ${Math.round((ms % 3600000) / 60000)} min ago`);
const shortRule = (p, i) => `Pub ${i + 1}: ${String(p?.challenge || "").split(/[:.!\n]/)[0].slice(0, 40)}`;

function pensHtml(rules) {
  const now = store.serverNow();
  if (S.penRule === null || !rules.some((r) => r.i === S.penRule)) S.penRule = rules.length === 1 ? rules[0].i : null;
  const st = penaltyStatus(me.id, S.players, now, lastUnlockAt(toList(S.pubs)));
  const status = st.left > 0
    ? `<div class="penstat">You can give <b>${st.left}</b> more penalt${st.left === 1 ? "y" : "ies"} in a row, then it's a ${PENALTY_COOLDOWN_MIN}-minute break. Your count resets when the next pub is unlocked.</div>`
    : `<div class="penstat cool">⏳ You've given ${PENALTY_IN_A_ROW} in a row. Next penalty in <b id="cooldown">${fmtLeft(st.until - now)}</b>, or as soon as the next pub is unlocked.</div>`;
  const ruleBtns = rules.map(({ p, i }) => `<button class="rulebtn ${S.penRule === i ? "on" : ""}" data-rule="${i}">
      <b>Pub ${i + 1}</b><span>${esc(p.challenge)}</span></button>`).join("");
  let people = "";
  if (S.penRule !== null) {
    people = Object.entries(S.players).sort((a, b) => a[1].name.localeCompare(b[1].name)).map(([id, p]) => {
      const chk = penaltyCheck(me.id, id, S.penRule, S.players, now);
      if (!chk.ok) return `<div class="wrow off"><div class="wname">${esc(p.name)}<div class="wsub">${esc(chk.why)}</div></div></div>`;
      return `<div class="wrow"><div class="wname">${esc(p.name)}</div>
        <button class="jbtn fail" data-pen="${esc(id)}" ${st.left > 0 ? "" : "disabled"}>🚨 −${PENALTY_POINTS}</button></div>`;
    }).join("");
    people = `<h3 style="margin:16px 0 8px">Who broke it?</h3><div class="wlist">${people}</div>`;
  }
  const pubs = toList(S.pubs);
  const log = allPenalties(S.players).reverse().slice(0, 25).map((x) => {
    const mine = x.by === me.id;
    return `<div class="wrow"><div class="wname">${esc(S.players[x.t]?.name || "?")} <span class="muted" style="font-weight:400">−${PENALTY_POINTS}</span>
      <div class="wsub">${esc(shortRule(pubs[x.pub], x.pub))} · by ${mine ? "you" : esc(S.players[x.by]?.name || "?")} · ${ago(now - x.at)}${mine ? ` · <button class="linkbtn" data-unpen="${esc(x.id)}">undo</button>` : ""}</div></div></div>`;
  }).join("");
  return `<h2 style="margin:0 0 6px">🚨 Penalties</h2>
    <p class="muted" style="margin:0 0 10px;font-size:14px">Catch someone breaking an all-night rule? Pick the rule, then the person: −${PENALTY_POINTS} to them. You can't penalise yourself, your partner, or the same person twice in a row.</p>
    ${status}
    <h3 style="margin:16px 0 8px">Which rule?</h3><div class="rules">${ruleBtns}</div>
    ${people}
    ${log ? `<h3 style="margin:18px 0 8px">Recent penalties</h3><div class="wlist">${log}</div>` : ""}`;
}

function fmtLeft(ms) { const t = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`; }

// Keep the cooldown countdown ticking, and redraw when it ends.
setInterval(() => {
  if (S.tab !== "pens" || !me || !S.players) return;
  const el = document.getElementById("cooldown"); if (!el) return;
  const st = penaltyStatus(me.id, S.players, store.serverNow(), lastUnlockAt(toList(S.pubs)));
  if (st.left > 0) render(); else el.textContent = fmtLeft(st.until - store.serverNow());
}, 1000);

let penalising = false;
async function penalise(pub, target) {
  if (penalising || pub === null) return;
  const now = store.serverNow();
  const st = penaltyStatus(me.id, S.players, now, lastUnlockAt(toList(S.pubs))), chk = penaltyCheck(me.id, target, pub, S.players, now);
  if (st.left <= 0 || !chk.ok) { render(); return; }
  const name = S.players[target]?.name;
  if (!confirm(`Penalise ${name} −${PENALTY_POINTS} for breaking the Pub ${pub + 1} rule?`)) return;
  penalising = true;
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  try {
    await store.update("/", {
      [`players/${me.id}/pens/${id}`]: { t: target, pub, at: store.TS },
      [`points/${target}/pen_${id}`]: -PENALTY_POINTS,
    });
  } catch (e) { alert(`That didn't save: ${e?.message || e}`); }
  penalising = false;
}

async function unpenalise(id) {
  const x = S.players?.[me.id]?.pens?.[id];
  if (!x) return;
  if (!confirm(`Undo your penalty on ${S.players[x.t]?.name || "them"}? They get the ${PENALTY_POINTS} points back.`)) return;
  await store.update("/", { [`players/${me.id}/pens/${id}`]: null, [`points/${x.t}/pen_${id}`]: null });
}

// ---------- leaderboard after each quiz reveal ----------
// Compares everyone's place now with their place before this question's points.
function ladderHtml(qid) {
  const points = S.points || {};
  const without = {};
  Object.entries(points).forEach(([pid, pts]) => { const { [qid]: _, ...rest } = pts || {}; without[pid] = rest; });
  const before = Object.fromEntries(scoreboard(S.players, without).map((r) => [r.id, r.rank]));
  const rows = scoreboard(S.players, points);
  if (!rows.length) return "";
  return `<div class="ladder"><h3>Leaderboard</h3>
    <div class="card" style="padding:0;overflow:hidden">${rows.map((r) => {
      const gained = Number(points[r.id]?.[qid]) || 0;
      const move = (before[r.id] ?? r.rank) - r.rank;
      const arrow = move > 0 ? `<span class="move up">▲${move}</span>` : move < 0 ? `<span class="move down">▼${-move}</span>` : `<span class="move same">–</span>`;
      return `<div class="score ${r.id === me.id ? "me" : ""}">
        <div class="rank">${medal(r.rank)}</div>${arrow}
        <div class="name">${esc(r.name)}${gained ? ` <span class="gain">+${gained.toLocaleString()}</span>` : ""}</div>
        <div class="pts">${r.total.toLocaleString()}</div></div>`;
    }).join("")}</div></div>`;
}

// ---------- final results: podium presentation ----------
let finaleShown = null;
function renderFinale(force = false) {
  const f = S.finale;
  const seen = localStorage.getItem("crawl_finale_seen");
  if (!f || !f.rows || (!force && String(f.at) === seen)) { $fin.classList.add("hidden"); $fin.innerHTML = ""; finaleShown = null; return; }
  if (!force && finaleShown === f.at) return; // already playing this one
  finaleShown = f.at;
  const rows = toList(f.rows).filter(Boolean);
  // Places go by score: everyone on the top score shares gold, the next score is silver, then bronze.
  const levels = [...new Set(rows.map((r) => r.total))].sort((a, b) => b - a);
  const group = (lvl) => (lvl === undefined ? [] : rows.filter((r) => r.total === lvl));
  const [g1, g2, g3] = [group(levels[0]), group(levels[1]), group(levels[2])];
  const spoon = levels.length > 3 ? group(levels[levels.length - 1]) : [];
  const meId = me?.id;
  const names = (g) => g.map((r) => `<span class="${r.id === meId ? "me" : ""}">${esc(r.name)}</span>`).join(" &amp; ");
  const step = (g, place, medal, metal) => `<div class="step s${place} ${g.length ? "" : "empty"}">
      <div class="who"><div class="medal ${metal}">${medal}</div><div class="nm">${g.length ? names(g) : "—"}</div>
        ${g.length ? `<div class="sc">${g[0].total.toLocaleString()}</div>` : ""}</div>
      <div class="block"><span>${place}</span></div></div>`;
  const mine = rows.find((r) => r.id === meId);
  const ord = (n) => n + (["th", "st", "nd", "rd"][(n % 100 > 10 && n % 100 < 14) ? 0 : (n % 10 < 4 ? n % 10 : 0)] || "th");
  const confetti = Array.from({ length: 70 }, (_, k) => {
    const colors = ["#e6b94c", "#5fd08a", "#ef6b5b", "#3f7fd6", "#f4ecd8", "#d9a521"];
    return `<i style="left:${Math.random() * 100}%;background:${colors[k % colors.length]};animation-delay:${(6.3 + Math.random() * 1.2).toFixed(2)}s;animation-duration:${(2.4 + Math.random() * 1.6).toFixed(2)}s;transform:rotate(${Math.round(Math.random() * 360)}deg)"></i>`;
  }).join("");
  $fin.innerHTML = `<div class="confetti">${confetti}</div>
    <div class="fin-inner">
      <div class="fin-title"><div class="sub">🎄 ${esc(CRAWL_NAME)} 🍺</div><h1>And the winners are…</h1></div>
      <div class="podium">${step(g2, 2, "🥈", "silver")}${step(g1, 1, "🥇", "gold")}${step(g3, 3, "🥉", "bronze")}</div>
      ${spoon.length ? `<div class="spoon"><div class="sp">🥄</div><div><div class="lbl">Wooden spoon</div><div class="nm">${names(spoon)}</div><div class="sc">${spoon[0].total.toLocaleString()} points</div></div></div>` : ""}
      ${mine ? `<div class="fin-me">You finished <b>${ord(mine.rank)}</b> with <b>${mine.total.toLocaleString()}</b> points</div>` : ""}
      <div class="fin-list card">${rows.map((r) => `<div class="score ${r.id === meId ? "me" : ""}"><div class="rank">${medal(r.rank)}</div><div class="name">${esc(r.name)}</div><div class="pts">${r.total.toLocaleString()}</div></div>`).join("")}</div>
      <button class="btn block fin-close" id="finClose">Close</button>
    </div>`;
  $fin.classList.remove("hidden");
  // restart the animations from the top
  $fin.querySelectorAll(".fin-inner, .confetti").forEach((el) => { el.style.animation = "none"; void el.offsetHeight; el.style.animation = ""; });
  $fin.scrollTop = 0;
  document.getElementById("finClose").onclick = () => { localStorage.setItem("crawl_finale_seen", String(f.at)); $fin.classList.add("hidden"); $fin.innerHTML = ""; finaleShown = null; };
}

// ---------- quiz overlay ----------
function renderQuiz() {
  clearInterval(tick); tick = null;
  const z = S.quiz;
  if (!me || !S.players?.[me.id]?.partner || !z || !z.status) { $quiz.classList.add("hidden"); $quiz.innerHTML = ""; document.body.style.overflow = ""; return; }
  $quiz.classList.remove("hidden"); document.body.style.overflow = "hidden";
  if (z.type === "order") { renderOrder(z); return; }
  const head = `<div class="meta"><span>${esc(z.title || "Quiz")}</span><span>${z.status === "lobby" ? "" : `Q${(z.q ?? 0) + 1}${z.total ? ` of ${z.total}` : ""}`}</span></div>`;

  if (z.status === "lobby") {
    $quiz.innerHTML = `<div class="inner">${head}
      <div class="big-msg"><div class="emoji">🧠</div><h2>Quiz time</h2>
      <p class="muted">Questions will pop up here. Answer fast — correct answers score up to 250 points, and the quicker you are the more you get.</p>
      <p class="muted">Waiting for the first question…</p></div></div>`;
    return;
  }

  const ans = S.myAnswer;
  const deadline = (z.openedAt || 0) + (z.duration || 10) * 1000;
  const remaining = () => deadline - store.serverNow();
  const isOpen = z.status === "open" && remaining() > 0;
  const revealed = z.status === "revealed";
  const res = revealed ? z.results?.[me.id] : null;

  const opts = toList(z.options).map((o, i) => {
    let cls = `opt o${i}`;
    if (ans && ans.c === i) cls += " picked";
    if (revealed && z.answer === i) cls += " correct";
    if ((ans && ans.c !== i && !revealed) || (revealed && z.answer !== i && ans?.c !== i)) cls += " dim";
    return `<button class="${cls}" data-i="${i}" ${isOpen && !ans ? "" : "disabled"}><b>${LETTERS[i]}</b><span>${esc(o)}</span></button>`;
  }).join("");

  let status = "";
  if (revealed) {
    if (res?.pts) status = `<div class="result good">✅ Correct! +${res.pts} points (${(res.ms / 1000).toFixed(1)}s)</div>`;
    else if (ans) status = `<div class="result bad">❌ Not this time. It was ${LETTERS[z.answer]}.</div>`;
    else status = `<div class="result bad">⏰ No answer. It was ${LETTERS[z.answer]}.</div>`;
    if (z.fastest) status += `<p class="muted" style="text-align:center;margin:0">⚡ Fastest correct: <b>${esc(z.fastest.name)}</b> in ${(z.fastest.ms / 1000).toFixed(1)}s</p>`;
  } else if (ans) {
    status = `<div class="result good" style="color:var(--text);background:var(--card)">🔒 Locked in: ${LETTERS[ans.c]}. The answer shows when the timer runs out.</div>`;
  } else if (!isOpen) {
    status = `<div class="result bad">⏰ Time's up!</div>`;
  }

  $quiz.innerHTML = `<div class="inner">${head}
    ${isOpen && !ans ? `<div class="secs" id="secs"></div><div class="timer" id="bar"><i></i></div>` : ""}
    <div class="q display">${esc(z.question)}</div>
    <div class="opts">${opts}</div>
    ${status}
    ${revealed ? ladderHtml(z.qid) : ""}
  </div>`;

  $quiz.querySelectorAll(".opt:not(:disabled)").forEach((b) => (b.onclick = () => answer(Number(b.dataset.i))));

  if (isOpen && !ans) {
    const total = (z.duration || 10) * 1000;
    const upd = () => {
      const r = remaining();
      const secs = document.getElementById("secs"), bar = document.getElementById("bar");
      if (!secs) return;
      secs.textContent = Math.max(0, Math.ceil(r / 1000));
      bar.firstElementChild.style.width = `${Math.max(0, Math.min(100, (r / total) * 100))}%`;
      bar.classList.toggle("low", r < 5000);
      if (r <= 0) renderQuiz();
    };
    upd(); tick = setInterval(upd, 100);
  }
}

let answering = false;
async function answer(i) {
  const z = S.quiz;
  if (answering || S.myAnswer || !z || z.status !== "open") return;
  answering = true;
  S.myAnswer = { c: i, pending: true }; renderQuiz(); // instant feedback
  try { await store.set(`answers/${z.key}/${me.id}`, { c: i, at: store.TS }); }
  catch (e) { console.warn("answer rejected", e); }
  answering = false;
}

// ---------- final quiz: put the pubs in order ----------
// Local draft of the player's order: slot k holds an item index, or -1 if empty. Kept in localStorage so a reload doesn't lose it.
let orderKey = null, order = [], drag = null;
function loadOrder(z) {
  if (orderKey === z.key) return;
  orderKey = z.key;
  const n = toList(z.slots).length;
  try { order = JSON.parse(localStorage.getItem(`order_${z.key}`)) || []; } catch { order = []; }
  if (order.length !== n) order = Array(n).fill(-1);
}
const saveOrder = () => { try { localStorage.setItem(`order_${orderKey}`, JSON.stringify(order)); } catch {} };

function renderOrder(z) {
  const items = toList(z.items), slots = toList(z.slots), n = slots.length;
  const head = `<div class="meta"><span>${esc(z.title || "Final quiz")}</span><span>${n ? `${n} pubs` : ""}</span></div>`;
  if (z.status === "lobby") {
    $quiz.innerHTML = `<div class="inner">${head}
      <div class="big-msg"><div class="emoji">🗺️</div><h2>Name the Pubs</h2>
      <p class="muted">Can you remember every pub from today, in order? You'll get the real names, shuffled, and put each one next to its pub number.</p>
      <p class="muted">${ORDER_POINTS_EACH} points for each pub in exactly the right spot, plus a ${ORDER_PERFECT_BONUS.toLocaleString()} bonus for a perfect order.</p>
      <p class="muted">Waiting for the organiser to start…</p></div></div>`;
    return;
  }
  loadOrder(z);
  const ans = S.myAnswer;
  const deadline = (z.openedAt || 0) + (z.duration || 180) * 1000;
  const remaining = () => deadline - store.serverNow();
  const isOpen = z.status === "open" && remaining() > 0;
  const revealed = z.status === "revealed";
  const answer = toList(z.answer);
  const mine = ans ? toList(ans.c) : order;
  const editing = isOpen && !ans;

  const rows = slots.map((num, k) => {
    const it = mine[k];
    const name = it != null && it >= 0 ? items[it] : null;
    let cls = "oslot", extra = "";
    if (revealed) {
      const ok = name != null && name === items[answer[k]];
      cls += ok ? " right" : " wrong";
      extra = ok ? `<span class="omark">✓</span>` : `<span class="ofix">✗ ${esc(items[answer[k]])}</span>`;
    }
    return `<div class="${cls}" data-slot="${k}">
      <span class="onum">Pub ${num}</span>
      ${name != null ? `<span class="oname">${esc(name)}</span>` : `<span class="oname empty">${editing ? "tap a pub above" : "—"}</span>`}
      ${editing && name != null ? `<span class="ohandle" data-drag="${k}" aria-label="Drag to move">⠿</span><button class="ox" data-unplace="${k}" aria-label="Remove">✕</button>` : ""}
      ${extra}
    </div>`;
  }).join("");

  const placed = new Set(order.filter((x) => x >= 0));
  const pool = editing ? items.map((name, j) => (placed.has(j) ? "" : `<button class="ochip" data-place="${j}">${esc(name)}</button>`)).join("") : "";
  const full = order.every((x) => x >= 0);

  let status = "";
  if (revealed) {
    const r = z.results?.[me.id];
    status = r ? `<div class="result ${r.pts ? "good" : "bad"}">${r.right === n ? "🏆 Perfect! " : ""}${r.right}/${n} in the right spot: +${r.pts.toLocaleString()} points</div>`
               : `<div class="result bad">You didn't submit an order.</div>`;
  } else if (ans) status = `<div class="result" style="background:var(--card)">🔒 Locked in. Wait for the reveal…</div>`;
  else if (!isOpen) status = `<div class="result bad">⏰ Time's up!</div>`;

  $quiz.innerHTML = `<div class="inner">${head}
    ${editing ? `<div class="secs" id="secs" style="font-size:32px"></div><div class="timer" id="bar"><i></i></div>
      <p class="muted" style="margin:0;font-size:14px">Tap the pubs in the order you visited them. Drag ⠿ to swap two, or ✕ to take one out.</p>` : ""}
    ${editing && !full ? `<div class="opool">${pool}</div>` : ""}
    <div class="olist">${rows}</div>
    ${editing ? `<button class="btn block" id="submitOrder" ${full ? "" : "disabled"}>${full ? "Lock in my order" : `Place ${order.filter((x) => x < 0).length} more`}</button>` : ""}
    ${status}
    ${revealed ? ladderHtml(z.qid || "names") : ""}
  </div>`;

  if (!editing) return;
  $quiz.querySelectorAll("[data-place]").forEach((b) => (b.onclick = () => {
    const k = order.indexOf(-1); if (k < 0) return;
    order[k] = Number(b.dataset.place); saveOrder(); renderQuiz();
  }));
  $quiz.querySelectorAll("[data-unplace]").forEach((b) => (b.onclick = () => { order[Number(b.dataset.unplace)] = -1; saveOrder(); renderQuiz(); }));
  document.getElementById("submitOrder").onclick = () => { if (confirm("Lock in this order? You can't change it after.")) submitOrder(); };
  $quiz.querySelectorAll("[data-drag]").forEach((h) => (h.onpointerdown = (e) => startDrag(e, Number(h.dataset.drag))));

  const total = (z.duration || 180) * 1000;
  const upd = () => {
    const r = remaining(), secs = document.getElementById("secs"), bar = document.getElementById("bar");
    if (!secs) return;
    const left = Math.max(0, Math.ceil(r / 1000));
    secs.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
    bar.firstElementChild.style.width = `${Math.max(0, Math.min(100, (r / total) * 100))}%`;
    bar.classList.toggle("low", r < 15000);
    if (r <= 0 && !drag) { clearInterval(tick); tick = null; if (order.some((x) => x >= 0)) submitOrder(true); else renderQuiz(); }
  };
  upd(); tick = setInterval(upd, 250);
}

let submitting = false;
async function submitOrder(auto) {
  const z = S.quiz;
  if (submitting || S.myAnswer || !z) return;
  submitting = true;
  S.myAnswer = { c: order.slice(), pending: true }; renderQuiz();
  try { await store.set(`answers/${z.key}/${me.id}`, { c: order.slice(), at: store.TS }); }
  catch (e) { console.warn("order rejected", e); }
  submitting = false;
  if (auto) console.log("auto-submitted at time-up");
}

// Drag a placed pub onto another slot to swap them.
function startDrag(e, from) {
  e.preventDefault();
  const row = $quiz.querySelector(`[data-slot="${from}"]`);
  const ghost = row.cloneNode(true); ghost.classList.add("oghost");
  const r0 = row.getBoundingClientRect();
  ghost.style.width = r0.width + "px"; document.body.appendChild(ghost);
  row.classList.add("dragging");
  drag = { from, to: from, dy: e.clientY - r0.top, x: r0.left };
  const move = (ev) => {
    ghost.style.transform = `translate(${drag.x}px, ${ev.clientY - drag.dy}px)`;
    $quiz.querySelectorAll(".oslot").forEach((el) => el.classList.remove("over"));
    const under = document.elementsFromPoint(r0.left + 20, ev.clientY).find((el) => el.dataset?.slot !== undefined && !el.classList.contains("oghost"));
    if (under) { drag.to = Number(under.dataset.slot); under.classList.add("over"); }
    // auto-scroll near edges
    if (ev.clientY < 80) $quiz.scrollBy(0, -12); else if (ev.clientY > innerHeight - 80) $quiz.scrollBy(0, 12);
  };
  const up = () => {
    removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up);
    ghost.remove();
    const { from: a, to: b } = drag; drag = null;
    if (a !== b) { [order[a], order[b]] = [order[b], order[a]]; saveOrder(); }
    renderQuiz();
  };
  move(e);
  addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", up);
}
