import * as store from "./store.js";
import { CRAWL_NAME, ADMIN_PIN_HASH, DEFAULT_PUBS, PUB_LIST, UMPIRE_AMOUNTS, UMPIRE_DEFAULT } from "./config.js";
import { ROUNDS } from "./questions.js";
import { playFinale } from "./finale.js";
import { esc, slug, toList, scoreboard, medal, pointsFor, LETTERS, witnessMode, scoreOrder, ORDER_POINTS_EACH, ORDER_PERFECT_BONUS, umpireCalls, ruleName } from "./common.js";

const $app = document.getElementById("app");
const S = {
  pubs: null, players: {}, points: {}, current: null, quiz: null, answers: {}, quizLog: {},
  tab: "pubs", editing: null, addName: "", refocus: false, witness: {}, openPub: null, duration: 10, orderDuration: 180, round: Object.keys(ROUNDS)[0], umpRule: null, umpAmt: UMPIRE_DEFAULT, loaded: false,
};
// Quiz rounds: questions.js is the starting point; edits made on the Quiz tab are saved in the
// database at quizLog/rounds/{round} and take over. (quizLog is used because the database rules already allow it.)
function allRounds() {
  const edits = S.quizLog?.rounds || {};
  return Object.fromEntries(Object.entries(ROUNDS).map(([k, R]) => {
    const e = edits[k];
    if (R.type === "order" || !e) return [k, R];
    const questions = toList(e.questions).filter(Boolean).map((q) => ({ q: q.q, o: toList(q.o), a: Number(q.a) }));
    return [k, { ...R, title: e.title || R.title, questions, edited: true }];
  }));
}

let answersUnsub = null, answersKey = null, tick = null, closing = false;

// ---------- PIN gate ----------
async function hashPin(pin) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("12pubsofxmas:" + pin));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
if (localStorage.getItem("crawl_admin") !== ADMIN_PIN_HASH) {
  $app.innerHTML = `<div class="join"><div class="pint">🔑</div><h1>Admin</h1>
    <form id="pinForm" class="card" style="display:grid;gap:12px;text-align:left">
      <label for="pin" class="muted">Admin PIN</label>
      <input id="pin" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" required>
      <button class="btn block">Enter</button>
      <p id="pinErr" class="muted hidden" style="color:var(--bad);margin:0">Wrong PIN</p>
    </form></div>`;
  document.getElementById("pinForm").onsubmit = async (e) => {
    e.preventDefault();
    const h = await hashPin(document.getElementById("pin").value.trim());
    if (h === ADMIN_PIN_HASH) { localStorage.setItem("crawl_admin", h); location.reload(); }
    else document.getElementById("pinErr").classList.remove("hidden");
  };
} else start();

function start() {
  store.on("pubs", (v) => { S.pubs = v; S.loaded = true; render(); });
  store.on("players", (v) => { S.players = v || {}; render(); });
  store.on("points", (v) => { S.points = v || {}; render(); });
  store.on("current", (v) => { S.current = v; render(); });
  store.on("quizLog", (v) => { S.quizLog = v || {}; render(); });
  store.on("witness", (v) => { S.witness = v || {}; render(); });
  store.on("quiz", (v) => { S.quiz = v; watchAnswers(); render(); });
  setInterval(autoClose, 250);
}

function watchAnswers() {
  const key = S.quiz?.key || null;
  if (key === answersKey) return;
  answersUnsub?.(); answersUnsub = null; answersKey = key; S.answers = {};
  if (key) answersUnsub = store.on(`answers/${key}`, (v) => { S.answers = v || {}; render(); });
}

function toast(msg) {
  const t = document.createElement("div"); t.className = "toast"; t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), 1800);
}

// ---------- render ----------
function render(force = false) {
  if (!S.loaded) return;
  if (S.tab === "pubs" && S.editing !== null) return; // don't clobber the edit form
  if (S.tab === "quiz" && S.qedit && !force) return;   // nor the question editor
  clearInterval(tick); tick = null;
  if (document.activeElement?.id === "addName") S.refocus = true;
  const body = { pubs: pubsTab, quiz: quizTab, points: pointsTab, players: playersTab }[S.tab]();
  const z = S.quiz;
  $app.innerHTML = `
    <header class="top"><h1>${esc(CRAWL_NAME)} · Admin</h1>
      <div class="who"><a href="./" style="color:var(--muted)">Player view ↗</a></div></header>
    ${body}
    <nav class="tabs">
      <button data-tab="pubs" class="${S.tab === "pubs" ? "on" : ""}">Pubs</button>
      <button data-tab="quiz" class="${S.tab === "quiz" ? "on" : ""}">Quiz${z?.status === "open" ? " 🔴" : ""}</button>
      <button data-tab="points" class="${S.tab === "points" ? "on" : ""}">Points</button>
      <button data-tab="players" class="${S.tab === "players" ? "on" : ""}">Players</button>
    </nav>`;
  $app.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => {
    if (S.qedit && b.dataset.tab !== "quiz") { if (!confirm("Leave the question editor? Unsaved changes are lost.")) return; S.qedit = null; }
    S.tab = b.dataset.tab; S.editing = null; render(true); window.scrollTo(0, 0);
  }));
  bind();
}

// ---------- pubs ----------
function pubsTab() {
  const pubs = toList(S.pubs);
  if (!pubs.length) return `<div class="card"><p>No pubs set up yet.</p>
    <button class="btn" data-act="seed">Load the ${DEFAULT_PUBS.length} pubs from config.js</button></div>`;
  return `<p class="muted" style="margin-top:0">Tap <b>Edit</b> on a pub to set its challenge and whether people witness completions (+500) or failures (−500). Tap <b>Arrived</b> when the group gets there — it unlocks the challenge on everyone's phone.</p>` +
    pubs.map((p, i) => `
    <div class="card pub ${S.current === i ? "current" : ""}">
      <div class="num">${i + 1}</div>
      <div style="flex:1;min-width:0">
        <h3>${esc(p.name)}
          ${p.type === "quiz" ? `<span class="tag quiz">Quiz · round ${esc(p.round)}</span>`
            : witnessMode(p) === "fail" ? '<span class="tag wfail">Witness fails −500</span>'
            : witnessMode(p) === "none" ? `<span class="tag wnone">🌙 All-night rule · you umpire</span>` : '<span class="tag wdone">Witness completions +500</span>'}
          ${p.unlocked ? '<span class="tag">Unlocked</span>' : '<span class="tag">🔒 Locked</span>'}
          ${S.current === i ? '<span class="tag here">Here</span>' : ""}</h3>
        <div class="challenge muted">${esc(p.challenge)}</div>
        <div class="realname"><label for="real-${i}">🔒 Real pub <span class="muted">(only you see this)</span></label>${realSelect(pubs, i)}</div>
        <div class="row wrapr" style="margin-top:10px">
          ${S.current === i && p.unlocked ? "" : `<button class="btn small" data-act="arrive" data-i="${i}">Arrived — unlock</button>`}
          ${p.unlocked ? `<button class="btn small ghost" data-act="lock" data-i="${i}">Lock</button>` : `<button class="btn small ghost" data-act="unlock" data-i="${i}">Unlock only</button>`}
          <button class="btn small ghost" data-act="edit" data-i="${i}">Edit</button>
          ${p.unlocked ? "" : `<button class="btn small ghost" data-act="delpub" data-i="${i}" title="Remove this pub card">🗑 Remove</button>`}
          ${p.type === "quiz" ? `<button class="btn small ghost" data-act="goquiz" data-round="${esc(p.round)}">Run quiz →</button>` : ""}
        </div>
        ${p.type !== "quiz" && p.unlocked && witnessMode(p) !== "none" ? adminWitness(i) : ""}
        ${witnessMode(p) === "none" && p.type !== "quiz" ? `<div class="muted" style="font-size:13px;margin-top:8px">${p.unlocked ? `Active all night. Award or deduct points from the <b>Points</b> tab (${umpireCalls(S.players).filter((x) => x.pub === i).length} calls so far).` : "Becomes active when unlocked, and stays active for the rest of the night. You umpire it from the Points tab."}</div>` : ""}
      </div>
    </div>`).join("") +
    `<div class="row"><button class="btn ghost small" data-act="addpub">+ Add pub</button></div>` + finaleCard();
}

function adminWitness(i) {
  const w = S.witness?.[i] || {};
  const judged = Object.keys(w).length, total = Object.keys(S.players).length;
  const open = S.openPub === i;
  const list = open ? Object.entries(S.players).sort((a, b) => a[1].name.localeCompare(b[1].name)).map(([id, p]) => {
    const v = w[id];
    return `<div class="wrow"><div class="wname">${esc(p.name)}${v ? `<div class="wsub">by ${esc(S.players[v.by]?.name || v.by)}</div>` : ""}</div>
      ${v ? `<span class="verdict ${v.r}">${v.r === "done" ? "✅ +500" : "Caught! −500"}</span>
        <button class="btn small ghost" data-act="clearw" data-pub="${i}" data-id="${esc(id)}" title="Clear verdict">✕</button>` : `<span class="muted" style="font-size:13px">waiting</span>`}</div>`;
  }).join("") : "";
  return `<button class="witness-toggle" data-act="togglew" data-i="${i}">${open ? "▾" : "▸"} Verdicts: ${judged}/${total} judged</button>
    ${open ? `<div class="wlist">${list}</div>` : ""}`;
}

function editForm(i) {
  const p = toList(S.pubs)[i];
  const rounds = Object.keys(ROUNDS);
  $app.innerHTML = `<header class="top"><h1>Edit pub ${i + 1}</h1></header>
    <form id="ef" class="card pubedit">
      <label class="muted">Pub name</label><input id="ef-name" value="${esc(p.name)}" required>
      <label class="muted">Type</label>
      <div class="row">
        <select id="ef-type"><option value="challenge">Challenge</option><option value="quiz">Quiz</option></select>
        <select id="ef-round">${rounds.map((r) => `<option value="${r}">Round ${r}</option>`).join("")}</select>
      </div>
      <div id="ef-wbox">
        <label class="muted">What do people witness?</label>
        <select id="ef-w">
          <option value="complete">Completions: witness ticks it off as done, +500 points</option>
          <option value="fail">Failures: witness catches them failing, −500 points</option>
          <option value="none">No witness required: all-night rule, you umpire it and award or deduct points from the Points tab</option>
        </select>
      </div>
      <label class="muted">Challenge / instructions (shown when unlocked)</label>
      <textarea id="ef-ch" rows="5">${esc(p.challenge)}</textarea>
      <div class="row wrapr" style="margin-top:6px">
        <button class="btn" type="submit">Save</button>
        <button class="btn ghost" type="button" id="ef-cancel">Cancel</button>
        <span class="spacer"></span>
        <button class="btn danger small" type="button" id="ef-del">Delete pub</button>
      </div>
    </form>`;
  const type = document.getElementById("ef-type"), round = document.getElementById("ef-round");
  const wsel = document.getElementById("ef-w"), wbox = document.getElementById("ef-wbox");
  type.value = p.type || "challenge"; round.value = String(p.round || rounds[0]); wsel.value = witnessMode(p);
  const sync = () => { const q = type.value === "quiz"; round.style.display = q ? "" : "none"; wbox.style.display = q ? "none" : ""; };
  sync(); type.onchange = sync;
  document.getElementById("ef").onsubmit = async (e) => {
    e.preventDefault();
    const np = { ...p, name: document.getElementById("ef-name").value.trim(), type: type.value, challenge: document.getElementById("ef-ch").value };
    if (np.type === "quiz") { np.round = Number(round.value); delete np.witness; }
    else { delete np.round; np.witness = wsel.value; }
    await store.set(`pubs/${i}`, np);
    S.editing = null; toast("Saved"); render();
  };
  document.getElementById("ef-cancel").onclick = () => { S.editing = null; render(); };
  document.getElementById("ef-del").onclick = async () => {
    if (!confirm(`Delete "${p.name}"?`)) return;
    const list = toList(S.pubs).filter((_, j) => j !== i);
    await store.set("pubs", list);
    if (S.current === i) await store.remove("current");
    else if (S.current > i) await store.set("current", S.current - 1);
    S.editing = null; render();
  };
}

// ---------- quiz ----------
function quizTab() {
  const z = S.quiz;
  const roundOpts = Object.entries(allRounds()).map(([r, R]) => `<option value="${r}" ${String(S.round) === r ? "selected" : ""}>${esc(R.title)} (${R.type === "order" ? "put the pubs in order" : `${R.questions.length} Qs`})</option>`).join("");
  if (S.qedit && !z) return questionEditor();
  if (!z) {
    const editable = Object.entries(allRounds()).filter(([, R]) => R.type !== "order");
    const editCards = editable.map(([r, R]) => `<div class="card"><div class="row"><div style="flex:1"><b>${esc(R.title)}</b>
        <div class="muted" style="font-size:14px">${R.questions.length} questions${R.edited ? " · edited" : ""}</div></div>
        <button class="btn small" data-act="qedit" data-r="${r}">✏️ Edit questions</button></div></div>`).join("");
    return `<div class="card"><h2 style="margin-top:0">Start a quiz round</h2>
      <p class="muted">Starting a round puts a "Quiz time" screen on everyone's phone. Then ask the questions one by one.</p>
      <div class="row"><select id="roundSel">${roundOpts}</select><button class="btn" data-act="startround">Start</button></div>
      <div class="row" style="margin-top:10px"><label class="muted" style="font-size:14px">Seconds per question</label>
        <select id="durSel" style="width:auto">${[10, 15, 20, 30, 45].map((d) => `<option ${S.duration === d ? "selected" : ""}>${d}</option>`).join("")}</select></div></div>
      <h2>Questions</h2>${editCards}`;
  }
  const R = allRounds()[z.round];
  if (z.type === "order") return orderTab(z, R);
  const nPlayers = Object.keys(S.players).length;
  const nAns = Object.keys(S.answers).length;
  const pill = { lobby: "Waiting to start", open: "Answers open — reveals automatically", closed: "Closed — ready to reveal", revealed: "Revealed" }[z.status];
  const live = z.status !== "lobby" ? `
    <div class="card">
      <div class="row"><span class="pill ${z.status}">${pill}</span><span class="spacer"></span><span class="muted">Q${z.q + 1} of ${z.total}</span></div>
      <h3 style="margin:12px 0 6px">${esc(z.question)}</h3>
      <div class="muted" style="font-size:14px">Answer: <b style="color:var(--good)">${LETTERS[R.questions[z.q].a]} — ${esc(R.questions[z.q].o[R.questions[z.q].a])}</b></div>
      <div class="row" style="margin-top:12px;gap:24px">
        <div><div class="stat">${nAns}/${nPlayers}</div><div class="muted">answered</div></div>
        ${z.status === "open" ? `<div><div class="stat" id="adm-secs">–</div><div class="muted">seconds left</div></div>` : ""}
      </div>
      <div class="row wrapr" style="margin-top:12px">
        ${z.status === "open" ? `<button class="btn danger" data-act="close">Close answers now</button>` : ""}
        ${z.status === "closed" ? `<button class="btn" data-act="reveal">Reveal answer &amp; score</button>` : ""}
        ${z.status === "revealed" && z.q + 1 < z.total ? `<button class="btn" data-act="ask" data-q="${z.q + 1}">Next question →</button>` : ""}
      </div>
      ${z.status === "revealed" ? resultsTable(z) : ""}
    </div>` : `<div class="card"><span class="pill">Waiting to start</span><p class="muted">Everyone's phone shows "Quiz time". Ask question 1 when ready.</p>
      <button class="btn" data-act="ask" data-q="0">Ask question 1 →</button></div>`;

  return `<div class="row" style="margin-bottom:10px"><h2 style="margin:0">${esc(R.title)}</h2><span class="spacer"></span>
      <label class="muted" style="font-size:14px">Timer</label>
      <select id="durSel" style="width:auto">${[10, 15, 20, 30, 45].map((d) => `<option ${S.duration === d ? "selected" : ""}>${d}</option>`).join("")}</select></div>
    ${live}
    <h2>Questions</h2>
    <div class="qlist">${R.questions.map((q, i) => {
      const done = S.quizLog[`r${z.round}q${i}`], isLive = z.q === i && z.status !== "lobby";
      return `<div class="qitem ${done ? "done" : ""} ${isLive ? "live" : ""}">
        <div class="t"><b>${i + 1}.</b> ${esc(q.q)}</div>
        ${z.status === "open" ? "" : `<button class="btn small ${done ? "ghost" : ""}" data-act="ask" data-q="${i}">${done ? "Re-ask" : "Ask"}</button>`}
      </div>`;
    }).join("")}</div>
    <div class="row" style="margin-top:16px"><button class="btn ghost" data-act="endquiz">End quiz round</button>
      <span class="muted" style="font-size:13px">Players go back to the pub list. Points are kept.</span></div>`;
}

function resultsTable(z) {
  const rows = Object.entries(z.results || {}).map(([id, r]) => ({ name: S.players[id]?.name || id, ...r }))
    .sort((a, b) => b.pts - a.pts || a.ms - b.ms);
  if (!rows.length) return `<p class="muted">Nobody answered.</p>`;
  return `<div style="margin-top:12px">${rows.map((r) => `
    <div class="score"><div class="rank">${r.pts ? "✅" : "❌"}</div><div class="name">${esc(r.name)} <span class="muted">· ${LETTERS[r.c]} · ${(r.ms / 1000).toFixed(1)}s</span></div><div class="pts">${r.pts ? "+" + r.pts : "0"}</div></div>`).join("")}</div>`;
}

async function ask(i) {
  const z = S.quiz, R = allRounds()[z.round], q = R.questions[i], qid = `r${z.round}q${i}`;
  const key = `${qid}-${Date.now().toString(36)}`; // answers live under a fresh key for every ask
  const upd = {};
  if (S.quizLog[qid]) {
    if (!confirm("This question was already asked. Re-ask it? Points from the first time are wiped.")) return;
    upd[`quizLog/${qid}`] = null;
    Object.keys(S.points).forEach((pid) => { if (S.points[pid]?.[qid] !== undefined) upd[`points/${pid}/${qid}`] = null; });
  }
  upd.quiz = { round: z.round, title: R.title, total: R.questions.length, status: "open", q: i, qid, key,
    question: q.q, options: q.o, duration: S.duration, openedAt: store.TS };
  await store.update("/", upd);
}

// Quiz questions reveal themselves when the timer runs out (or once everyone has answered).
// The final pub-order quiz just closes, and you reveal it with the button.
function autoClose() {
  const z = S.quiz;
  if (!z || z.status !== "open" || closing || typeof z.openedAt !== "number") return;
  const left = z.openedAt + z.duration * 1000 - store.serverNow();
  const el = document.getElementById("adm-secs"); if (el) el.textContent = Math.max(0, Math.ceil(left / 1000));
  const n = Object.keys(S.players).length;
  const everyone = n > 0 && Object.keys(S.answers).length >= n;
  if (!(left < -1500 || everyone)) return; // 1.5s grace so last-second answers still count
  closing = true;
  const done = z.type === "order" ? store.set("quiz/status", "closed") : reveal();
  done.catch((e) => { console.error(e); toast("Auto-reveal failed. Tap Reveal."); store.set("quiz/status", "closed").catch(() => {}); })
    .finally(() => (closing = false));
}

// ---------- final quiz: put the pubs in order ----------
const namedPubs = () => toList(S.pubs).map((p, i) => ({ num: i + 1, real: (p.real || "").trim() })).filter((p) => p.real);

function orderTab(z, R) {
  const pubs = toList(S.pubs), named = namedPubs();
  const missing = pubs.map((p, i) => (p.real ? null : i + 1)).filter(Boolean);
  const nPlayers = Object.keys(S.players).length, nAns = Object.keys(S.answers).length;
  const pill = { lobby: "Waiting to start", open: "Answers open — reveals automatically", closed: "Closed — ready to reveal", revealed: "Revealed" }[z.status];
  const fmt = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
  let body;
  if (z.status === "lobby") {
    body = `<div class="card"><span class="pill">Waiting to start</span>
      <p class="muted">Everyone's phone shows the final quiz screen. When you open answers, each phone gets the ${named.length} real pub names, shuffled, to put in order.</p>
      ${missing.length ? `<p style="color:var(--bad)">⚠️ No real name yet for Pub ${missing.join(", ")}. ${missing.length === 1 ? "It" : "They"}'ll be left out. Pick them on the Pubs tab.</p>` : ""}
      <div class="row" style="margin:10px 0"><label class="muted" style="font-size:14px">Time limit</label>
        <select id="orderDur" style="width:auto">${[60, 90, 120, 180, 240, 300].map((d) => `<option value="${d}" ${S.orderDuration === d ? "selected" : ""}>${fmt(d)}</option>`).join("")}</select></div>
      <button class="btn" data-act="openorder" ${named.length < 2 ? "disabled" : ""}>Open answers →</button></div>`;
  } else {
    body = `<div class="card">
      <div class="row"><span class="pill ${z.status}">${pill}</span></div>
      <div class="row" style="margin-top:12px;gap:24px">
        <div><div class="stat">${nAns}/${nPlayers}</div><div class="muted">submitted</div></div>
        ${z.status === "open" ? `<div><div class="stat" id="adm-secs">–</div><div class="muted">seconds left</div></div>` : ""}
      </div>
      <div class="row wrapr" style="margin-top:12px">
        ${z.status === "open" ? `<button class="btn danger" data-act="close">Close answers now</button>` : ""}
        ${z.status === "closed" ? `<button class="btn" data-act="reveal">Reveal answers &amp; score</button>` : ""}
        ${z.status !== "open" ? `<button class="btn ghost small" data-act="openorder">Run it again</button>` : ""}
      </div>
      ${z.status === "revealed" ? orderResults(z) : ""}
    </div>`;
  }
  return `<h2 style="margin:0 0 10px">${esc(R.title)}</h2>${body}
    <h2>Correct order</h2>
    <div class="card">${named.length ? named.map((p, k) => `<div class="qitem" style="margin-bottom:6px"><b>${k + 1}.</b><div class="t">Pub ${p.num} — ${esc(p.real)}</div></div>`).join("") : `<p class="muted" style="margin:0">No real names entered yet.</p>`}</div>
    <p class="muted" style="font-size:13px">Scoring: ${ORDER_POINTS_EACH} points for each pub in exactly the right spot, plus ${ORDER_PERFECT_BONUS.toLocaleString()} bonus for a perfect order.</p>
    <div class="row" style="margin-top:16px"><button class="btn ghost" data-act="endquiz">End quiz</button></div>`;
}

function orderResults(z) {
  const rows = Object.entries(z.results || {}).map(([id, r]) => ({ name: S.players[id]?.name || id, ...r }))
    .sort((a, b) => b.pts - a.pts || a.ms - b.ms);
  if (!rows.length) return `<p class="muted">Nobody submitted.</p>`;
  const n = toList(z.answer).length;
  return `<div style="margin-top:12px">${rows.map((r) => `
    <div class="score"><div class="rank">${r.right === n ? "🏆" : r.right}</div><div class="name">${esc(r.name)} <span class="muted">· ${r.right}/${n} right</span></div><div class="pts">+${r.pts.toLocaleString()}</div></div>`).join("")}</div>`;
}

async function openOrder() {
  const named = namedPubs();
  if (named.length < 2) return alert("Pick the real pubs on the Pubs tab first.");
  if (S.quizLog.names && !confirm("Run the pub-names quiz again? Points from the last run are wiped.")) return;
  // shuffle the names; answer[k] = which shuffled item belongs in slot k
  const perm = named.map((_, k) => k);
  for (let k = perm.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [perm[k], perm[j]] = [perm[j], perm[k]]; }
  const items = perm.map((k) => named[k].real);
  const upd = { "quizLog/names": null };
  Object.keys(S.points).forEach((pid) => { if (S.points[pid]?.names !== undefined) upd[`points/${pid}/names`] = null; });
  upd.quiz = {
    round: S.quiz.round, type: "order", title: S.quiz.title, status: "open", qid: "names",
    key: `names-${Date.now().toString(36)}`, items, slots: named.map((p) => p.num),
    duration: S.orderDuration, openedAt: store.TS,
  };
  await store.update("/", upd);
}

async function revealOrder() {
  const z = S.quiz, items = toList(z.items), slots = toList(z.slots), pubs = toList(S.pubs);
  // rebuild the right order from the real names (works even if this page was reloaded)
  const used = new Set();
  const answer = slots.map((num) => {
    const real = (pubs[num - 1]?.real || "").trim();
    const idx = items.findIndex((it, j) => it === real && !used.has(j));
    used.add(idx); return idx;
  });
  const limit = z.duration * 1000 + 1500, results = {}, upd = {};
  for (const [pid, a] of Object.entries(S.answers)) {
    const ms = Math.max(0, (a.at || 0) - z.openedAt);
    const sc = ms <= limit ? scoreOrder(toList(a.c), items, answer) : { right: 0, pts: 0 };
    results[pid] = { c: toList(a.c), ms, ...sc };
    upd[`points/${pid}/names`] = sc.pts || null;
  }
  Object.assign(upd, { "quiz/status": "revealed", "quiz/answer": answer, "quiz/results": results, "quizLog/names": true });
  await store.update("/", upd);
}

async function reveal() {
  const z = S.quiz, R = allRounds()[z.round], correct = R.questions[z.q].a, limit = z.duration * 1000 + 1500;
  const results = {}, upd = {};
  let fastest = null;
  for (const [pid, a] of Object.entries(S.answers)) {
    const ms = Math.max(0, (a.at || 0) - z.openedAt);
    const ok = a.c === correct && ms <= limit;
    const pts = ok ? pointsFor(ms, z.duration * 1000) : 0;
    results[pid] = { c: a.c, ms, pts };
    upd[`points/${pid}/${z.qid}`] = pts || null;
    if (ok && (!fastest || ms < fastest.ms)) fastest = { name: S.players[pid]?.name || pid, ms };
  }
  Object.assign(upd, {
    "quiz/status": "revealed", "quiz/answer": correct, "quiz/results": results, "quiz/fastest": fastest, [`quizLog/${z.qid}`]: true,
  });
  await store.update("/", upd);
}

// ---------- players ----------
function playersTab() {
  const rows = scoreboard(S.players, S.points);
  const link = new URL("./", location.href).href;
  const sorted = Object.entries(S.players).sort((a, b) => a[1].name.localeCompare(b[1].name));
  const partnerSel = (id, p) => `<select data-partner="${esc(id)}" style="width:auto;max-width:140px;padding:6px 8px;font-size:14px">
      <option value="">— not chosen —</option><option value="none" ${p.partner === "none" ? "selected" : ""}>No partner</option>
      ${sorted.filter(([o]) => o !== id).map(([o, op]) => `<option value="${esc(o)}" ${p.partner === o ? "selected" : ""}>💑 ${esc(op.name)}</option>`).join("")}
    </select>`;
  return `<div class="card">
      <h2 style="margin-top:0">Add people as they arrive</h2>
      <form id="addForm" class="row"><input id="addName" placeholder="Name" maxlength="24" autocomplete="off" value="${esc(S.addName)}">
        <button class="btn">Add</button></form>
      <p id="addErr" class="hidden" style="color:var(--bad);margin:8px 0 0"></p>
    </div>
    <div class="card"><div class="muted" style="font-size:14px">Link for everyone (share once all names are in)</div>
      <div class="row" style="margin-top:6px"><input readonly value="${esc(link)}" id="linkBox"><button class="btn small" data-act="copy">Copy</button></div></div>
    <h2>People · ${sorted.length}</h2>
    <div class="card" style="padding:0;overflow:hidden">${sorted.length ? sorted.map(([id, p]) => `
      <div class="score"><div class="name">${esc(p.name)}</div>${partnerSel(id, p)}
        <button class="btn small ghost" data-act="kick" data-id="${esc(id)}" title="Remove">✕</button></div>`).join("")
      : `<p class="muted" style="padding:14px;margin:0">No one yet. Add names above.</p>`}</div>
    <h2>Scoreboard</h2>
    <div class="card" style="padding:0;overflow:hidden">${rows.length ? rows.map((r) => `
      <div class="score"><div class="rank">${medal(r.rank)}</div><div class="name">${esc(r.name)}</div><div class="pts">${r.total.toLocaleString()}</div>
        <button class="btn small ghost" data-act="adjust" data-id="${esc(r.id)}" title="Add or remove points">±</button></div>`).join("")
      : `<p class="muted" style="padding:14px;margin:0">—</p>`}</div>
    <h2>Danger zone</h2>
    <div class="card"><p class="muted" style="margin-top:0"><b>Reset All</b> wipes all people, scores, verdicts, quiz progress and real pub names, and re-locks every pub. Your pub challenges and quiz setup are kept.</p>
      <div class="row wrapr"><button class="btn danger" data-act="resetall">Reset All</button>
      <button class="btn ghost small" data-act="logout">Log out of admin</button></div>
      <div class="row" style="margin-top:14px"><button class="btn ghost small" data-act="restorepubs" style="font-size:13px;padding:6px 10px">Restore default pubs</button>
      <span class="muted" style="font-size:12px">Replaces your pub challenges with the originals.</span></div></div>`;
}

async function addPerson(name) {
  const err = document.getElementById("addErr");
  name = name.trim().replace(/\s+/g, " ");
  const id = slug(name);
  if (!id) return;
  if (S.players[id]) { err.textContent = `${S.players[id].name} is already on the list.`; err.classList.remove("hidden"); return; }
  S.addName = ""; S.refocus = true;
  await store.set(`players/${id}`, { name });
  toast(`Added ${name}`);
}

async function setPartner(id, pid) {
  const upd = {}, players = S.players;
  const unlink = (x) => { const o = players[x]?.partner; if (o && o !== "none" && players[o]?.partner === x) upd[`players/${o}/partner`] = null; };
  unlink(id);
  upd[`players/${id}/partner`] = pid || null;
  if (pid && pid !== "none") { unlink(pid); upd[`players/${pid}/partner`] = id; }
  await store.update("/", upd);
}

// ---------- actions ----------
function bind() {
  const sel = document.getElementById("durSel"); if (sel) sel.onchange = () => (S.duration = Number(sel.value));
  const rs = document.getElementById("roundSel"); if (rs) rs.onchange = () => (S.round = rs.value);
  const od = document.getElementById("orderDur"); if (od) od.onchange = () => (S.orderDuration = Number(od.value));
  const add = document.getElementById("addName");
  if (add) {
    add.oninput = () => (S.addName = add.value);
    if (S.refocus) { S.refocus = false; add.focus(); add.setSelectionRange(add.value.length, add.value.length); }
    document.getElementById("addForm").onsubmit = (e) => { e.preventDefault(); addPerson(add.value); };
  }
  $app.querySelectorAll("[data-partner]").forEach((sel) => (sel.onchange = () => setPartner(sel.dataset.partner, sel.value)));
  $app.querySelectorAll("[data-real]").forEach((sel) => (sel.onchange = () => setReal(Number(sel.dataset.real), sel.value).catch((e) => {
    console.error(e); alert(`That didn't save: ${e?.message || e}`);
  })));
  $app.querySelectorAll("[data-act]").forEach((b) => (b.onclick = () => act(b.dataset.act, b.dataset).catch((e) => {
    console.error(e); alert(`That didn't save: ${e?.message || e}`);
  })));
}

// ---------- real pub names ----------
// Which pub number (1-based) already uses a real name, other than pub i.
const usedBy = (pubs, name, i) => { const j = pubs.findIndex((p, k) => k !== i && p?.real === name); return j < 0 ? 0 : j + 1; };

// Planned pub for this stop: the same position in PUB_LIST, or else the first one not used yet.
// Planned pub for this stop: the next pub on the route after the previous stop's pub
// (so removing a card or skipping a pub doesn't throw it off), else the same position in PUB_LIST,
// else the first one not used yet.
function suggestReal(pubs, i) {
  const prev = pubs.slice(0, i).map((p) => p?.real).filter(Boolean).pop();
  const k = prev ? PUB_LIST.indexOf(prev) : -1;
  if (k >= 0) { const next = PUB_LIST.slice(k + 1).find((n) => !usedBy(pubs, n, i)); if (next) return next; }
  if (PUB_LIST[i] && !usedBy(pubs, PUB_LIST[i], i)) return PUB_LIST[i];
  return PUB_LIST.find((n) => !usedBy(pubs, n, i)) || null;
}

function realSelect(pubs, i) {
  const cur = pubs[i].real || "";
  const names = cur && !PUB_LIST.includes(cur) ? [...PUB_LIST, cur] : PUB_LIST;
  const opts = names.map((n) => {
    const other = usedBy(pubs, n, i);
    return `<option value="${esc(n)}" ${n === cur ? "selected" : ""}>${esc(n)}${other ? ` (set for Pub ${other})` : ""}</option>`;
  }).join("");
  return `<select id="real-${i}" data-real="${i}" class="realsel">
    <option value="" ${cur ? "" : "selected"}>Not set yet${suggestReal(pubs, i) ? ` (next on the route: ${esc(suggestReal(pubs, i))})` : ""}</option>
    ${opts}<option value="__other">Other… (type a name)</option></select>`;
}

async function setReal(i, value) {
  let v = value;
  if (v === "__other") {
    v = prompt(`Real name of Pub ${i + 1} (only you see this):`, "");
    if (v === null || !v.trim()) { render(); return; }
    v = v.trim();
  }
  const pubs = toList(S.pubs);
  const other = v ? usedBy(pubs, v, i) : 0;
  if (other && !confirm(`${v} is already set for Pub ${other}. Use it for Pub ${i + 1} too?`)) { render(); return; }
  await store.set(`pubs/${i}/real`, v || null);
}

// ---------- question editor ----------
function questionEditor() {
  const d = S.qedit;
  return `<div class="row" style="margin-bottom:10px"><h2 style="margin:0">Edit questions</h2></div>
    <div class="card"><label class="muted" for="qe-title">Round title</label><input id="qe-title" value="${esc(d.title)}" maxlength="40"></div>
    <p class="muted" style="font-size:14px">Type each question and its four answers, then tick the correct one. Guests see A, B, C, D in this order.</p>
    ${d.questions.map((q, k) => `<div class="card qed" data-qi="${k}">
      <div class="row"><b>Question ${k + 1}</b><span class="spacer"></span>
        <button type="button" class="btn small ghost" data-act="qup" data-k="${k}" ${k ? "" : "disabled"} title="Move up">↑</button>
        <button type="button" class="btn small ghost" data-act="qdown" data-k="${k}" ${k < d.questions.length - 1 ? "" : "disabled"} title="Move down">↓</button>
        <button type="button" class="btn small ghost" data-act="qdel" data-k="${k}" title="Delete question">✕</button></div>
      <textarea class="qe-q" rows="2" placeholder="Question">${esc(q.q)}</textarea>
      ${[0, 1, 2, 3].map((j) => `<label class="qe-opt ${q.a === j ? "right" : ""}"><input type="radio" name="qe-a${k}" value="${j}" ${q.a === j ? "checked" : ""}>
        <b>${LETTERS[j]}</b><input class="qe-o" value="${esc(q.o[j] ?? "")}" placeholder="Answer ${LETTERS[j]}"></label>`).join("")}
    </div>`).join("")}
    <div class="row wrapr"><button class="btn ghost" data-act="qadd">+ Add question</button></div>
    <div class="card" style="position:sticky;bottom:84px;z-index:4">
      <div class="row wrapr"><button class="btn" data-act="qsave">Save questions</button><button class="btn ghost" data-act="qcancel">Cancel</button>
        <span class="spacer"></span>${d.edited ? `<button class="btn ghost small" data-act="qrestore">Restore originals</button>` : ""}</div>
      <p id="qe-err" class="hidden" style="color:var(--bad);margin:8px 0 0"></p></div>`;
}

// Copy what's typed in the editor back into the draft.
function syncDraft() {
  const d = S.qedit; if (!d) return;
  const t = document.getElementById("qe-title"); if (t) d.title = t.value;
  document.querySelectorAll(".qed").forEach((el) => {
    const k = Number(el.dataset.qi), q = d.questions[k]; if (!q) return;
    q.q = el.querySelector(".qe-q").value;
    q.o = [...el.querySelectorAll(".qe-o")].map((i) => i.value);
    const r = el.querySelector("input[type=radio]:checked"); q.a = r ? Number(r.value) : -1;
  });
}

async function qeditAct(a, d) {
  const k = Number(d.k);
  if (a === "qedit") {
    if (S.quiz) return alert("End the current quiz round before editing questions.");
    const R = allRounds()[d.r];
    S.qedit = { round: d.r, title: R.title, edited: !!R.edited, questions: R.questions.map((q) => ({ q: q.q, o: [...q.o], a: q.a })) };
    render(true); window.scrollTo(0, 0); return;
  }
  syncDraft();
  const Q = S.qedit.questions;
  if (a === "qadd") { Q.push({ q: "", o: ["", "", "", ""], a: -1 }); render(true); document.querySelector(`.qed[data-qi="${Q.length - 1}"] .qe-q`)?.focus(); return; }
  if (a === "qdel") { if (!confirm(`Delete question ${k + 1}?`)) return; Q.splice(k, 1); render(true); return; }
  if (a === "qup" && k > 0) { [Q[k - 1], Q[k]] = [Q[k], Q[k - 1]]; render(true); return; }
  if (a === "qdown" && k < Q.length - 1) { [Q[k + 1], Q[k]] = [Q[k], Q[k + 1]]; render(true); return; }
  if (a === "qcancel") { if (!confirm("Discard your changes?")) return; S.qedit = null; render(true); return; }
  if (a === "qrestore") {
    if (!confirm("Go back to the original questions from questions.js? Your edits are deleted.")) return;
    await store.set(`quizLog/rounds/${S.qedit.round}`, null); S.qedit = null; toast("Original questions restored"); render(true); return;
  }
  if (a === "qsave") {
    const err = document.getElementById("qe-err");
    const bad = (m) => { err.textContent = m; err.classList.remove("hidden"); };
    if (!Q.length) return bad("Add at least one question.");
    for (let i = 0; i < Q.length; i++) {
      const q = Q[i];
      if (!q.q.trim()) return bad(`Question ${i + 1} has no question text.`);
      if (q.o.some((o) => !o.trim())) return bad(`Question ${i + 1} needs all four answers filled in.`);
      if (!(q.a >= 0 && q.a <= 3)) return bad(`Tick the correct answer for question ${i + 1}.`);
    }
    if (S.quiz) return bad("A quiz round started while you were editing. End it first, then save.");
    await store.set(`quizLog/rounds/${S.qedit.round}`, {
      title: S.qedit.title.trim() || ROUNDS[S.qedit.round].title,
      questions: Q.map((q) => ({ q: q.q.trim(), o: q.o.map((o) => o.trim()), a: q.a })),
    });
    S.qedit = null; toast("Questions saved"); render(true);
  }
}

// ---------- points (umpire for all-night rules) ----------
function pointsTab() {
  const pubs = toList(S.pubs);
  const rules = pubs.map((p, i) => ({ p, i })).filter(({ p }) => p && p.unlocked && p.type !== "quiz" && witnessMode(p) === "none");
  if (S.umpRule !== null && S.umpRule !== -1 && !rules.some((r) => r.i === S.umpRule)) S.umpRule = null;
  if (S.umpRule === null && rules.length === 1) S.umpRule = rules[0].i;
  const ruleBtns = rules.map(({ p, i }) => `<button class="rulebtn ${S.umpRule === i ? "on" : ""}" data-act="umprule" data-r="${i}">
      <b>Pub ${i + 1}</b><span>${esc(p.challenge)}</span></button>`).join("") +
    `<button class="rulebtn ${S.umpRule === -1 ? "on" : ""}" data-act="umprule" data-r="other"><b>Other</b><span>A bonus or penalty that isn't one of the rules</span></button>`;
  const amt = UMPIRE_AMOUNTS.map((v) => `<button class="seg ${S.umpAmt === v ? "on" : ""}" data-act="umpamt" data-v="${v}">${v.toLocaleString()}</button>`).join("");
  const rows = scoreboard(S.players, S.points);
  const byName = [...rows].sort((a, b) => a.name.localeCompare(b.name));
  const ready = S.umpRule !== null;
  const people = byName.length ? byName.map((r) => `<div class="score"><div class="name">${esc(r.name)}<div class="wsub">${r.total.toLocaleString()} points</div></div>
      <button class="jbtn fail" data-act="ump" data-sign="-1" data-id="${esc(r.id)}" ${ready ? "" : "disabled"}>−${S.umpAmt.toLocaleString()}</button>
      <button class="jbtn done" data-act="ump" data-sign="1" data-id="${esc(r.id)}" ${ready ? "" : "disabled"}>+${S.umpAmt.toLocaleString()}</button></div>`).join("")
    : `<p class="muted" style="padding:14px;margin:0">No one yet. Add people on the Players tab.</p>`;
  const t = (ms) => new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const calls = umpireCalls(S.players);
  const log = calls.map((x) => `<div class="score"><div class="name">${esc(S.players[x.who]?.name || "?")}
      <span class="${x.pts > 0 ? "plus" : "minus"}">${x.pts > 0 ? "+" : "−"}${Math.abs(x.pts).toLocaleString()}</span>
      <div class="wsub">${esc(ruleName(pubs, x.pub))} · ${t(x.at)}</div></div>
      <button class="btn small ghost" data-act="clearcall" data-id="${esc(x.who)}" data-c="${esc(x.id)}" title="Undo">✕</button></div>`).join("");
  return `<p class="muted" style="margin-top:0">You're the umpire for the all-night rules. Pick the rule, the amount, then tap <b>−</b> or <b>+</b> next to the person. Everyone sees your calls on their scoreboard.</p>
    <h3 style="margin:0 0 8px">Rule</h3><div class="rules">${ruleBtns}</div>
    ${rules.length ? "" : `<p class="muted" style="font-size:14px">No all-night rules are active yet. Set a pub's witness option to <b>No witness required</b> and unlock it.</p>`}
    <h3 style="margin:16px 0 8px">Amount</h3><div class="segrow">${amt}</div>
    <h3 style="margin:16px 0 8px">Who?</h3>${ready ? "" : `<p class="muted" style="font-size:14px;margin-top:0">Pick a rule above first.</p>`}
    <div class="card" style="padding:0;overflow:hidden">${people}</div>
    ${log ? `<h2>Your calls · ${calls.length}</h2><div class="card" style="padding:0;overflow:hidden">${log}</div>` : ""}`;
}

// ---------- final results ----------
function finaleCard() {
  const f = S.quizLog?.finale;
  if (f) return `<div class="card finale-card"><h2 style="margin-top:0">🏆 Results are showing</h2>
      <p class="muted">Everyone's phone is playing the podium. Scores were frozen when you pressed the button.</p>
      <div class="row wrapr"><button class="btn" data-act="finale">Show again with latest scores</button>
      <button class="btn ghost" data-act="hidefinale">Hide results</button></div>
      <button class="btn ghost small" data-act="previewfinale" style="margin-top:10px">👀 Preview on this phone only</button></div>`;
  return `<div class="card finale-card"><h2 style="margin-top:0">🏆 End of the night</h2>
      <p class="muted">After the last pub, press this to play the podium on everyone's phones: bronze, silver, gold, and the wooden spoon.</p>
      <button class="btn block" data-act="finale">🏆 Show results</button>
      <button class="btn ghost block" data-act="previewfinale" style="margin-top:10px">👀 Test the ending (only on this phone)</button></div>`;
}

// Plays the podium on the admin's screen only. Uses the real scoreboard when there are at least
// 4 people (enough for the wooden spoon), otherwise made-up names so you can see every part.
function previewFinale() {
  let rows = scoreboard(S.players, S.points).map(({ id, name, total, rank }) => ({ id, name, total, rank }));
  let label = "Preview: only you can see this";
  if (new Set(rows.map((r) => r.total)).size < 4) {
    const sample = [["Rachel", 12650], ["Ken", 11900], ["Dave", 11200], ["Mark", 11200], ["Sue", 10450], ["Tom", 9800], ["Jo", 8350]];
    rows = sample.map(([name, total]) => ({ id: name, name, total }));
    rows.forEach((r, i) => (r.rank = i && r.total === rows[i - 1].total ? rows[i - 1].rank : i + 1));
    label = "Preview with sample names: only you can see this";
  }
  playFinale(document.getElementById("finale"), rows, null, null, { label, replay: true });
}

async function showFinale() {
  const rows = scoreboard(S.players, S.points).map(({ id, name, total, rank }) => ({ id, name, total, rank }));
  if (!rows.length) return alert("No one is on the scoreboard yet.");
  if (S.quiz && !confirm("A quiz is still on people's screens. End it and show the results?")) return;
  await store.update("/", { quiz: null, "quizLog/finale": { at: store.TS, rows } });
  toast("Results are on everyone's phones");
}

// Removes a pub card that hasn't been reached yet. Pubs after it move up and are renumbered.
// Only allowed while that pub and every pub after it are still locked with nothing recorded, because
// verdicts and umpire calls are stored by pub number. The real-pub list (PUB_LIST) is not changed.
async function deletePub(i) {
  const pubs = toList(S.pubs), p = pubs[i];
  if (!p) return;
  const later = pubs.slice(i);
  const usedLater = later.some((q) => q?.unlocked) || (S.current !== null && S.current >= i)
    || Object.keys(S.witness || {}).some((k) => Number(k) >= i && Object.keys(S.witness[k] || {}).length)
    || umpireCalls(S.players).some((x) => x.pub >= i);
  if (usedLater) return alert(`${p.name} can't be removed: it, or a pub after it, has already been unlocked or scored. Lock those pubs first, or just skip it.`);
  const what = p.type === "quiz" ? `the ${allRounds()[p.round]?.title || "quiz"} (you won't be able to run it from a pub card)` : `its challenge${p.challenge ? `: "${String(p.challenge).slice(0, 60)}${p.challenge.length > 60 ? "…" : ""}"` : ""}`;
  if (!confirm(`Remove ${p.name} and ${what}?\n\nThe pubs after it move up one number. Your list of real pubs stays the same, so you can still pick any of them when you arrive.`)) return;
  const next = pubs.filter((_, j) => j !== i).map((q, j) => (/^Pub \d+$/.test(q.name || "") ? { ...q, name: `Pub ${j + 1}` } : q));
  await store.set("pubs", next);
  toast(`Removed. ${next.length} pubs left`);
}

async function act(a, d) {
  const i = Number(d.i);
  const pubs = toList(S.pubs);
  switch (a) {
    case "seed": await store.set("pubs", DEFAULT_PUBS.map((p) => ({ ...p, unlocked: false }))); break;
    case "arrive": {
      const upd = { [`pubs/${i}/unlocked`]: true, current: i };
      if (!pubs[i].unlocked) upd[`pubs/${i}/unlockedAt`] = store.TS; // when the pub was reached
      let picked = pubs[i].real;
      if (!picked) { picked = suggestReal(pubs, i); if (picked) upd[`pubs/${i}/real`] = picked; }
      await store.update("/", upd);
      toast(picked ? `Unlocked ${pubs[i].name}: ${picked}` : `Unlocked ${pubs[i].name}`); break;
    }
    case "realname": {
      const real = prompt(`Real name of ${pubs[i].name} (only you see this):`, pubs[i].real || "");
      if (real === null) return;
      await store.set(`pubs/${i}/real`, real.trim() || null); break;
    }
    case "openorder": await openOrder(); break;
    case "qedit": case "qadd": case "qdel": case "qup": case "qdown": case "qcancel": case "qrestore": case "qsave": await qeditAct(a, d); break;
    case "finale": await showFinale(); break;
    case "previewfinale": previewFinale(); break;
    case "hidefinale": await store.set("quizLog/finale", null); toast("Results hidden"); break;
    case "unlock": await store.update("/", { [`pubs/${i}/unlocked`]: true, [`pubs/${i}/unlockedAt`]: store.TS }); break;
    case "lock": await store.update("/", { [`pubs/${i}/unlocked`]: false, ...(S.current === i ? { current: null } : {}) }); break;
    case "edit": S.editing = i; editForm(i); break;
    case "delpub": await deletePub(i); break;
    case "addpub": await store.set(`pubs/${pubs.length}`, { name: `Pub ${pubs.length + 1}`, type: "challenge", witness: "complete", challenge: "", unlocked: false }); break;
    case "goquiz": S.round = d.round; S.tab = "quiz"; render(); break;
    case "startround": {
      const R = allRounds()[S.round];
      if (R.type === "order") await store.set("quiz", { round: Number(S.round), type: "order", title: R.title, status: "lobby" });
      else await store.set("quiz", { round: Number(S.round), title: R.title, total: R.questions.length, status: "lobby" });
      break;
    }
    case "ask": await ask(Number(d.q)); break;
    case "close": await store.set("quiz/status", "closed"); break;
    case "reveal": await (S.quiz?.type === "order" ? revealOrder() : reveal()); break;
    case "endquiz": if (confirm("End this quiz round?")) await store.remove("quiz"); break;
    case "copy": navigator.clipboard?.writeText(document.getElementById("linkBox").value).then(() => toast("Link copied")); break;
    case "adjust": {
      const n = Number(prompt(`Points for ${S.players[d.id]?.name} (use a minus sign to take points away):`, "100"));
      if (n) await store.set(`points/${d.id}/manual_${Date.now()}`, Math.round(n));
      break;
    }
    case "umprule": S.umpRule = d.r === "other" ? -1 : Number(d.r); render(); break;
    case "umpamt": S.umpAmt = Number(d.v); render(); break;
    case "ump": {
      const pts = Number(d.sign) * S.umpAmt, who = d.id;
      if (S.umpRule === null) return toast("Pick the rule first");
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      await store.update("/", { [`players/${who}/calls/${id}`]: { pts, pub: S.umpRule, at: store.TS }, [`points/${who}/call_${id}`]: pts });
      toast(`${S.players[who]?.name} ${pts > 0 ? "+" : "−"}${Math.abs(pts).toLocaleString()}`); break;
    }
    case "clearcall": {
      const x = S.players[d.id]?.calls?.[d.c];
      if (!x) return;
      if (!confirm(`Undo ${S.players[d.id]?.name}'s ${x.pts > 0 ? "+" : "−"}${Math.abs(x.pts)}?`)) return;
      await store.update("/", { [`players/${d.id}/calls/${d.c}`]: null, [`points/${d.id}/call_${d.c}`]: null });
      toast("Undone"); break;
    }
    case "kick": {
      const p = S.players[d.id];
      if (!confirm(`Remove ${p?.name}? Their points are removed too.`)) return;
      const upd = { [`players/${d.id}`]: null, [`points/${d.id}`]: null };
      if (p?.partner && p.partner !== "none" && S.players[p.partner]) upd[`players/${p.partner}/partner`] = null;
      await store.update("/", upd); break;
    }
    case "resetall": {
      if (!confirm("Are you sure?\n\nThis wipes all people, scores, verdicts, quiz progress and real pub names, and re-locks every pub. Your pub challenges and quiz setup are kept.")) return;
      const upd = { players: null, points: null, quiz: null, current: null };
      Object.keys(S.quizLog || {}).forEach((k) => { if (k !== "rounds") upd[`quizLog/${k}`] = null; }); // keep edited quiz questions
      // Verdicts can only be deleted one by one (the database rules lock each verdict once given).
      Object.entries(S.witness || {}).forEach(([pub, list]) => {
        if (list) Object.keys(list).forEach((pid) => (upd[`witness/${pub}/${pid}`] = null));
      });
      pubs.forEach((_, j) => { upd[`pubs/${j}/unlocked`] = false; upd[`pubs/${j}/real`] = null; upd[`pubs/${j}/unlockedAt`] = null; });
      await store.update("/", upd);
      S.editing = null; S.openPub = null; S.addName = "";
      toast("Everything reset — pub setup kept"); break;
    }
    case "restorepubs": {
      if (!confirm("Restore the default pubs?\n\nThis replaces all 12 pubs' challenges and settings with the originals from config.js. People and scores aren't touched.")) return;
      await store.update("/", { pubs: DEFAULT_PUBS.map((p) => ({ ...p, unlocked: false })), current: null });
      S.editing = null; S.openPub = null;
      toast("Default pubs restored"); break;
    }
    case "togglew": S.openPub = S.openPub === i ? null : i; render(); break;
    case "clearw": {
      const pub = Number(d.pub);
      if (!confirm(`Clear the verdict for ${S.players[d.id]?.name || d.id} at this pub?`)) return;
      await store.update("/", { [`witness/${pub}/${d.id}`]: null, [`points/${d.id}/w${pub}`]: null }); break;
    }
    case "logout": localStorage.removeItem("crawl_admin"); location.reload(); break;
  }
}
