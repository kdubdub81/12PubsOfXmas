import * as store from "./store.js";
import { CRAWL_NAME } from "./config.js";
import { esc, toList, scoreboard, medal, LETTERS, witnessCheck, witnessMode, WITNESS_POINTS } from "./common.js";

document.title = CRAWL_NAME;
const $app = document.getElementById("app");
const $quiz = document.getElementById("quiz");

const S = { pubs: null, players: null, points: null, current: null, quiz: null, witness: {}, myAnswer: null, tab: "pubs", open: {}, loaded: false };
let me = JSON.parse(localStorage.getItem("crawl_me") || "null");
let answerUnsub = null, answerKey = null, tick = null;

// ---------- subscriptions ----------
store.on("pubs", (v) => { S.pubs = v; S.loaded = true; render(); });
store.on("players", (v) => { S.players = v || {}; render(); });
store.on("points", (v) => { S.points = v || {}; render(); });
store.on("current", (v) => { const moved = S.current !== null && v !== S.current; S.current = v; S.open = {}; render(); if (moved && S.tab === "pubs") document.getElementById("here")?.scrollIntoView({ behavior: "smooth", block: "start" }); });
store.on("witness", (v) => { S.witness = v || {}; render(); });
store.on("quiz", (v) => { S.quiz = v; watchAnswer(); renderQuiz(); });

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
  const body = S.tab === "pubs" ? pubsHtml(pubs) : scoresHtml();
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
      <button data-tab="scores" class="${S.tab === "scores" ? "on" : ""}">Scoreboard</button>
    </nav>`;
  $app.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => { S.tab = b.dataset.tab; render(); window.scrollTo(0, 0); }));
  $app.querySelectorAll("[data-toggle]").forEach((b) => (b.onclick = () => {
    const i = Number(b.dataset.toggle); S.open[i] = !isOpen(i); render();
  }));
  $app.querySelectorAll("[data-judge]").forEach((b) => (b.onclick = () => judge(Number(b.dataset.pub), b.dataset.judge)));
  $app.querySelectorAll("[data-undo]").forEach((b) => (b.onclick = () => undo(Number(b.dataset.pub), b.dataset.undo)));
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
               ${quiz ? "" : `<button class="witness-toggle" data-toggle="${i}">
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
  const hint = mode === "fail"
    ? "Catch someone failing this challenge? Tap their name: −500 to them."
    : "Seen someone complete this challenge? Tap their name: +500 to them.";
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
  return `<h2 style="margin:0 0 10px">Scoreboard</h2>
    <div class="card" style="padding:0;overflow:hidden">
      ${rows.map((r) => `
        <div class="score ${r.id === me.id ? "me" : ""}">
          <div class="rank">${medal(r.rank)}</div>
          <div class="name">${esc(r.name)}</div>
          <div class="pts">${r.total.toLocaleString()}</div>
        </div>`).join("")}
    </div>`;
}

// ---------- quiz overlay ----------
function renderQuiz() {
  clearInterval(tick); tick = null;
  const z = S.quiz;
  if (!me || !S.players?.[me.id]?.partner || !z || !z.status) { $quiz.classList.add("hidden"); $quiz.innerHTML = ""; document.body.style.overflow = ""; return; }
  $quiz.classList.remove("hidden"); document.body.style.overflow = "hidden";
  const head = `<div class="meta"><span>${esc(z.title || "Quiz")}</span><span>${z.status === "lobby" ? "" : `Q${(z.q ?? 0) + 1}${z.total ? ` of ${z.total}` : ""}`}</span></div>`;

  if (z.status === "lobby") {
    $quiz.innerHTML = `<div class="inner">${head}
      <div class="big-msg"><div class="emoji">🧠</div><h2>Quiz time</h2>
      <p class="muted">Questions will pop up here. Answer fast — correct answers score up to 1,000 points, and the quicker you are the more you get.</p>
      <p class="muted">Waiting for the first question…</p></div></div>`;
    return;
  }

  const ans = S.myAnswer;
  const deadline = (z.openedAt || 0) + (z.duration || 20) * 1000;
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
    status = `<div class="result good" style="color:var(--text);background:var(--card)">🔒 Locked in: ${LETTERS[ans.c]} — wait for the reveal…</div>`;
  } else if (!isOpen) {
    status = `<div class="result bad">⏰ Time's up!</div>`;
  }

  $quiz.innerHTML = `<div class="inner">${head}
    ${isOpen && !ans ? `<div class="secs" id="secs"></div><div class="timer" id="bar"><i></i></div>` : ""}
    <div class="q display">${esc(z.question)}</div>
    <div class="opts">${opts}</div>
    ${status}
  </div>`;

  $quiz.querySelectorAll(".opt:not(:disabled)").forEach((b) => (b.onclick = () => answer(Number(b.dataset.i))));

  if (isOpen && !ans) {
    const total = (z.duration || 20) * 1000;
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
