/* ===== Раздел „Тестове“ =====
 * Задачи по биология, химия и физика в стила на олимпиадите (раздели А, Б и В), написани за този сайт.
 * Данните са в data/quiz.json (генерира се от scripts/build_quiz.js).
 * Ползва chipRow, esc, flash, go и st от основния скрипт.
 * Резултатите се пазят само в localStorage на браузъра.
 */
const QZ_KEY = "pn_quiz";        // {id: {s: 0..1 (последен резултат), n: опити}}
const QZ_PREF = "pn_quizpref";   // последно избраните филтри
const QZ_LET = ["А", "Б", "В", "Г", "Д"];
const QZ_TYPES = { a: "А – един верен отговор", b: "Б – комбинации от отговори", v: "В – вярно / грешно" };
const QZ_LEVELS = { 1: "7–8 клас", 2: "9–10 клас", 3: "11–12 клас" };

let QZ = null, QZ_LOAD = null, QP = {}, QRUN = null;
try { QP = JSON.parse(localStorage.getItem(QZ_KEY) || "{}") || {}; } catch (e) { QP = {}; }
let QF = { s: "all", c: "all", l: "all", t: "all", n: 20, m: "practice" };
try { Object.assign(QF, JSON.parse(localStorage.getItem(QZ_PREF) || "{}")); } catch (e) {}

function qzSave() {
  try {
    localStorage.setItem(QZ_KEY, JSON.stringify(QP));
    localStorage.setItem(QZ_PREF, JSON.stringify(QF));
  } catch (e) {}
}

function qzLoad() {
  if (!QZ_LOAD) QZ_LOAD = fetch("data/quiz.json")
    .then(r => r.ok ? r.json() : Promise.reject())
    .catch(() => ({ cats: {}, q: [] }))
    .then(j => { QZ = j; return j; });
  return QZ_LOAD;
}

const qzSubj = x => x.s || "bio";
const qzPool = (f = QF) => QZ.q.filter(x =>
  (f.s === "all" || qzSubj(x) === f.s) && (f.c === "all" || x.c === f.c) && (f.l === "all" || x.l === +f.l) && (f.t === "all" || x.t === f.t));
const qzWrong = () => QZ.q.filter(x => QP[x.id] && QP[x.id].s < 1 && (QF.s === "all" || qzSubj(x) === QF.s));
const qzCats = () => Object.entries(QZ.cats).filter(([k]) => QF.s === "all" || (QZ.catSubj && QZ.catSubj[k]) === QF.s || (!QZ.catSubj && QF.s === "bio"));
function qzShuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

/* оценка: А и Б – 1 или 0; В – дял на правилно отбелязаните твърдения */
function qzScore(q, a) {
  if (a === undefined || a === null) return 0;
  if (q.t === "v") return q.ok.reduce((s, ok, i) => s + (a[i] === ok ? 1 : 0), 0) / q.ok.length;
  return a === q.a ? 1 : 0;
}
const qzAnswered = (q, a) => q.t === "v" ? Array.isArray(a) && q.ok.every((_, i) => typeof a[i] === "boolean") : typeof a === "number";

/* ---------- начален екран ---------- */
function renderQuiz(c) {
  QRUN = null;
  c.innerHTML = `<div class="crumbs">Начало › Тестове</div>
  <div class="pagehead"><h2>📝 Тестове</h2><span class="count" id="qzcount"></span></div>
  <div id="qzbody"><div class="empty">Зарежда се…</div></div>`;
  qzLoad().then(() => { if (st.s === "quiz" && !QRUN) qzSetup(c); });
}

function qzSetup(c) {
  const body = c.querySelector("#qzbody");
  if (!QZ.q.length) { body.innerHTML = '<div class="empty">Въпросите не можаха да се заредят. Опитайте да презаредите страницата.</div>'; return; }
  if (QF.s !== "all" && !(QZ.subjects || { bio: 1 })[QF.s]) QF.s = "all";
  if (QF.c !== "all" && !qzCats().some(([k]) => k === QF.c)) QF.c = "all";
  const pool = qzPool(), wrong = qzWrong();
  c.querySelector("#qzcount").textContent = `${QZ.q.length} въпроса в ${Object.keys(QZ.cats).length} теми`;
  body.innerHTML = `
  <p>Въпроси по <b>биология, химия и физика</b> в стила на олимпиадите: <b>раздел А</b> (един верен отговор от пет), <b>раздел Б</b> (комбинации от верни твърдения) и <b>раздел В</b> (вярно или грешно). Въпросите са съставени специално за сайта – не са от официалните тестове. След всеки отговор има обяснение.</p>
  <div class="filters" id="qzS"><span class="lbl">Предмет</span></div>
  <div class="filters" id="qzC"><span class="lbl">Тема</span></div>
  <div class="filters" id="qzL"><span class="lbl">Ниво</span></div>
  <div class="filters" id="qzT"><span class="lbl">Раздел</span></div>
  <div class="filters" id="qzN"><span class="lbl">Брой</span></div>
  <div class="filters" id="qzM"><span class="lbl">Режим</span></div>
  <div class="legend" id="qzmode"></div>
  <div class="zipbar"><button class="btn" id="qzgo" style="margin:0">▶ Започни тест</button>
    <button class="btn" id="qzwr" style="margin:0 0 0 8px;background:#a86b00"${wrong.length ? "" : " disabled"}>↻ Повтори сгрешените (${wrong.length})</button>
    <span class="prog" id="qzinfo"></span></div>
  <h3 style="font-family:'PT Serif',serif;margin:26px 0 6px">📊 Напредък по теми</h3>
  <div class="legend">Колко въпроса от темата сте решили напълно вярно при последния си опит.</div>
  <div class="trstats" id="qzstats"></div>
  <p class="legend" style="margin-top:14px">Резултатите се пазят само в този браузър. <a href="#" id="qzreset">Изтрий напредъка</a></p>`;

  const set = (k, v) => { QF[k] = v; qzSave(); qzSetup(c); };
  const subjects = QZ.subjects || { bio: "Биология" };
  const ns = k => QZ.q.filter(x => k === "all" || qzSubj(x) === k).length;
  const n = k => QZ.q.filter(x => x.c === k).length;
  chipRow(body.querySelector("#qzS"), [["all", `Всички (${QZ.q.length})`], ...Object.entries(subjects).map(([k, v]) => [k, `${v} (${ns(k)})`])], QF.s, v => set("s", v));
  chipRow(body.querySelector("#qzC"), [["all", `Всички (${qzPool({ ...QF, c: "all", l: "all", t: "all" }).length})`], ...qzCats().map(([k, v]) => [k, `${v} (${n(k)})`])], QF.c, v => set("c", v));
  chipRow(body.querySelector("#qzL"), [["all", "Всички"], ...Object.entries(QZ_LEVELS)], String(QF.l), v => set("l", v === "all" ? v : +v));
  chipRow(body.querySelector("#qzT"), [["all", "Всички"], ...Object.entries(QZ_TYPES)], QF.t, v => set("t", v));
  chipRow(body.querySelector("#qzN"), [[10, "10"], [20, "20"], [40, "40"], [0, "Всички"]], QF.n, v => set("n", v));
  chipRow(body.querySelector("#qzM"), [["practice", "Упражнение"], ["exam", "Изпит"]], QF.m, v => set("m", v));
  body.querySelector("#qzmode").textContent = QF.m === "practice"
    ? "Упражнение: след всеки отговор веднага виждате верния отговор и обяснение."
    : "Изпит: отговаряте на всички въпроси и резултатът с обясненията се показва накрая.";
  const cnt = QF.n ? Math.min(QF.n, pool.length) : pool.length;
  body.querySelector("#qzinfo").textContent = pool.length ? `${pool.length} въпроса отговарят на избора; в теста ще има ${cnt}.` : "Няма въпроси за този избор.";
  const go0 = body.querySelector("#qzgo"); go0.disabled = !pool.length; if (!pool.length) go0.style.opacity = .5;
  go0.onclick = () => pool.length && qzStart(c, qzShuffle(pool).slice(0, cnt), QF.m);
  const wr = body.querySelector("#qzwr");
  wr.onclick = () => wrong.length && qzStart(c, qzShuffle(wrong).slice(0, QF.n || wrong.length), QF.m);
  if (!wrong.length) wr.style.opacity = .5;

  body.querySelector("#qzstats").innerHTML = qzCats().map(([k, name]) => {
    const all = QZ.q.filter(x => x.c === k), ok = all.filter(x => QP[x.id] && QP[x.id].s >= 1).length;
    return `<div class="trst" data-cat="${k}" title="Избери темата"><span>${esc(name)}</span><span>${ok}/${all.length}</span><div class="pbar"><i style="width:${Math.round(100 * ok / all.length)}%"></i></div></div>`;
  }).join("");
  body.querySelector("#qzstats").onclick = e => { const s = e.target.closest("[data-cat]"); if (s) set("c", s.dataset.cat); };
  body.querySelector("#qzreset").onclick = e => {
    e.preventDefault();
    if (confirm("Да се изтрие ли целият ви напредък в тестовете?")) { QP = {}; qzSave(); qzSetup(c); }
  };
}

/* ---------- провеждане на тест ---------- */
function qzStart(c, qs, mode) {
  QRUN = { qs, i: 0, ans: qs.map(() => null), mode, done: false, shown: qs.map(() => false) };
  qzQuestion(c);
  window.scrollTo(0, 0);
}

function qzBody(q, a, reveal) {
  const mark = (i, cls) => cls ? ` ${cls}` : "";
  if (q.t === "v") {
    const rows = q.st.map((s, i) => {
      const v = a && typeof a[i] === "boolean" ? a[i] : null;
      const ok = reveal ? (v === q.ok[i] ? "good" : "bad") : "";
      const btn = (val, txt) => `<button class="qzvb${v === val ? " sel" : ""}${reveal && q.ok[i] === val ? " right" : ""}" data-v="${i}" data-val="${val}"${reveal ? " disabled" : ""}>${txt}</button>`;
      return `<div class="qzrow ${ok}"><span class="qzst"><b>${i + 1}.</b> ${esc(s)}</span><span class="qzvs">${btn(true, "Вярно")}${btn(false, "Грешно")}</span></div>`;
    }).join("");
    return rows;
  }
  const stm = q.t === "b" ? `<ol class="qzlist">${q.st.map(s => `<li>${esc(s)}</li>`).join("")}</ol><div class="legend" style="margin:4px 0 8px">Отговори:</div>` : "";
  const opts = q.o.map((o, i) => {
    let cls = "";
    if (reveal) cls = i === q.a ? " right" : (a === i ? " wrong" : "");
    else if (a === i) cls = " sel";
    return `<button class="qzopt${cls}" data-o="${i}"${reveal ? " disabled" : ""}><b>${QZ_LET[i]}.</b> ${esc(o)}</button>`;
  }).join("");
  return stm + opts;
}

function qzExplain(q, a) {
  const s = qzScore(q, a);
  let head;
  if (q.t === "v") head = s === 1 ? "✔ Всички твърдения са отбелязани правилно." : `✘ Правилни: ${Math.round(s * q.ok.length)} от ${q.ok.length}.`;
  else head = s === 1 ? "✔ Вярно!" : `✘ Грешно. Верният отговор е <b>${QZ_LET[q.a]}</b>.`;
  return `<div class="qzexp ${s === 1 ? "good" : "bad"}"><b>${head}</b><div>${esc(q.e)}</div></div>`;
}

function qzQuestion(c) {
  const R = QRUN, q = R.qs[R.i], a = R.ans[R.i];
  const practice = R.mode === "practice", reveal = practice && R.shown[R.i];
  const last = R.i === R.qs.length - 1;
  const body = c.querySelector("#qzbody");
  const needCheck = q.t === "v" && practice && !reveal;
  body.innerHTML = `
    <div class="qzbar"><span>Въпрос <b>${R.i + 1}</b> от ${R.qs.length}</span><span class="qzmeta">${esc(((QZ.subjects || {})[qzSubj(q)] || "") + (QZ.subjects ? " · " : ""))}${esc(QZ.cats[q.c])} · ${QZ_LEVELS[q.l]} · раздел ${q.t === "a" ? "А" : q.t === "b" ? "Б" : "В"}</span></div>
    <div class="pbar" style="--c:var(--nav);margin:0 0 12px"><i style="width:${Math.round(100 * R.i / R.qs.length)}%"></i></div>
    <div class="qzq">${esc(q.q)}</div>
    <div class="qzans">${qzBody(q, a, reveal)}</div>
    ${reveal ? qzExplain(q, a) : ""}
    <div class="zipbar" style="margin-top:14px">
      ${!practice && R.i > 0 ? '<button class="btn" id="qzprev" style="margin:0 8px 0 0;background:#6b7880">← Назад</button>' : ""}
      ${needCheck ? `<button class="btn" id="qzcheck" style="margin:0 8px 0 0"${qzAnswered(q, a) ? "" : " disabled"}>Провери</button>` : ""}
      ${(!practice || reveal) ? `<button class="btn" id="qznext" style="margin:0">${last ? "Край на теста ✔" : "Напред →"}</button>` : ""}
      <a href="#" id="qzquit" style="margin-left:auto;font-size:13px">Прекрати теста</a>
    </div>`;

  const ans = body.querySelector(".qzans");
  ans.onclick = e => {
    if (reveal) return;
    const o = e.target.closest("[data-o]"), v = e.target.closest("[data-v]");
    if (o) {
      R.ans[R.i] = +o.dataset.o;
      if (practice) { R.shown[R.i] = true; qzRecord(q, R.ans[R.i]); }
      qzQuestion(c);
    } else if (v) {
      const arr = Array.isArray(R.ans[R.i]) ? R.ans[R.i].slice() : [];
      arr[+v.dataset.v] = v.dataset.val === "true";
      R.ans[R.i] = arr;
      qzQuestion(c);
    }
  };
  const chk = body.querySelector("#qzcheck");
  if (chk) chk.onclick = () => { R.shown[R.i] = true; qzRecord(q, R.ans[R.i]); qzQuestion(c); };
  const nx = body.querySelector("#qznext");
  if (nx) nx.onclick = () => { if (last) qzFinish(c); else { R.i++; qzQuestion(c); window.scrollTo(0, 0); } };
  const pv = body.querySelector("#qzprev");
  if (pv) pv.onclick = () => { R.i--; qzQuestion(c); window.scrollTo(0, 0); };
  body.querySelector("#qzquit").onclick = e => {
    e.preventDefault();
    if (confirm("Да се прекрати ли тестът? Отговорите в режим „Изпит“ няма да се запишат.")) { QRUN = null; qzSetup(c); }
  };
}

function qzRecord(q, a) {
  const s = qzScore(q, a), p = QP[q.id] || { n: 0 };
  QP[q.id] = { s, n: p.n + 1 };
  qzSave();
}

/* ---------- резултат ---------- */
function qzFinish(c) {
  const R = QRUN;
  if (R.mode === "exam") R.qs.forEach((q, i) => { if (R.ans[i] !== null) qzRecord(q, R.ans[i]); });
  const scores = R.qs.map((q, i) => qzScore(q, R.ans[i]));
  const total = scores.reduce((x, y) => x + y, 0), pc = Math.round(100 * total / R.qs.length);
  const wrongIdx = scores.map((s, i) => s < 1 ? i : -1).filter(i => i >= 0);
  const msg = pc >= 90 ? "Отлично! 🏆" : pc >= 75 ? "Много добре! 👏" : pc >= 50 ? "Добре, но има какво да се поправи." : "Преговорете темите и опитайте отново.";
  const body = c.querySelector("#qzbody");
  body.innerHTML = `
    <div class="note" style="font-size:16px"><b>Резултат: ${Math.round(total * 10) / 10} от ${R.qs.length} точки (${pc}%)</b><br>${msg}<br>
      <span class="legend">Въпросите от раздел В носят част от точката според верните отбелязани твърдения.</span></div>
    <div class="zipbar"><button class="btn" id="qzagain" style="margin:0">↻ Нов тест</button>
      ${wrongIdx.length ? `<button class="btn" id="qzredo" style="margin:0 0 0 8px;background:#a86b00">Повтори сгрешените (${wrongIdx.length})</button>` : ""}</div>
    <h3 style="font-family:'PT Serif',serif;margin:20px 0 6px">Преглед на отговорите</h3>
    ${R.qs.map((q, i) => {
      const s = scores[i];
      return `<details class="qzrev ${s === 1 ? "good" : "bad"}"${s < 1 ? " open" : ""}><summary>${s === 1 ? "✔" : "✘"} ${i + 1}. ${esc(q.q)}</summary>
        <div class="qzans">${qzBody(q, R.ans[i], true)}</div>${R.ans[i] === null ? '<div class="legend">Не сте отговорили.</div>' : ""}${qzExplain(q, R.ans[i])}</details>`;
    }).join("")}`;
  body.querySelector("#qzagain").onclick = () => { QRUN = null; qzSetup(c); window.scrollTo(0, 0); };
  const redo = body.querySelector("#qzredo");
  if (redo) redo.onclick = () => qzStart(c, qzShuffle(wrongIdx.map(i => R.qs[i])), R.mode);
  QRUN = null;
  window.scrollTo(0, 0);
}
