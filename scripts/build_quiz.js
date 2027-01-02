#!/usr/bin/env node
/* Сглобява data/quiz.json от файловете в scripts/quiz_src/*.js
 *
 * Всеки файл в quiz_src експортира функция (A, B, V) => [ ...въпроси ]:
 *   A(ниво, въпрос, ВЕРЕН, грешен1, грешен2, грешен3, грешен4, обяснение)
 *       – задача с избираем отговор (раздел А). Верният отговор се пише ПЪРВИ,
 *         скриптът разбърква вариантите (детерминирано) и запомня буквата.
 *   B(ниво, въпрос, [твърдения 1..5], [номера на верните], обяснение)
 *       – задача с комбинации от отговори (раздел Б). Вариантите А–Д се генерират.
 *   V(ниво, въпрос, [[твърдение, true|false], ...], обяснение)
 *       – вярно/грешно за всяко твърдение (раздел В).
 * Ниво: 1 = 7–8 клас, 2 = 9–10 клас, 3 = 11–12 клас.
 *
 * Пускане:  node scripts/build_quiz.js
 */
const fs = require("fs"), path = require("path");

// предмет → { име, теми: { ключ_на_файла: име } }. Файлът е scripts/quiz_src/<предмет>/<ключ>.js
// Ключовете на темите са уникални за всички предмети (те са част от номера на въпроса).
const SUBJECTS = {
  bio: { name: "Биология", cats: {
    human: "Анатомия и физиология на човека",
    zoo: "Зоология",
    plant: "Ботаника",
    cell: "Клетка и обмяна на веществата",
    micro: "Бактерии, вируси, гъби и протисти",
    gen: "Генетика и еволюция",
    eco: "Екология и здраве"
  } },
  him: { name: "Химия", cats: {
    atom: "Строеж на атома и периодична система",
    bond: "Химична връзка и строеж на веществата",
    stoich: "Количество вещество и изчисления",
    solut: "Разтвори, киселини, основи и pH",
    redox: "Окислително-редукционни процеси и електрохимия",
    inorg: "Неорганична химия – метали и неметали",
    org: "Органична химия",
    rate: "Скорост, равновесие и топлинни ефекти"
  } },
  fiz: { name: "Физика", cats: {
    kin: "Кинематика",
    dyn: "Сили и закони на Нютон",
    en: "Работа, енергия и импулс",
    fluid: "Налягане и течности",
    heat: "Топлина и молекулна физика",
    elec: "Електричество",
    magn: "Магнетизъм и електромагнитна индукция",
    wave: "Трептения, вълни и оптика",
    modern: "Атомна и ядрена физика"
  } }
};
const CATS = {}, CAT_SUBJ = {};
for (const [sk, sv] of Object.entries(SUBJECTS)) for (const [ck, cn] of Object.entries(sv.cats)) { CATS[ck] = cn; CAT_SUBJ[ck] = sk; }
const LET = ["А", "Б", "В", "Г", "Д"];

function rng(seed) { // mulberry32 върху хеш на низ
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function shuffle(arr, r) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const combo = s => s.length === 2 ? s.join(" и ") : s.slice(0, -1).join(", ") + " и " + s[s.length - 1];

const out = [], errors = [];
const dir = path.join(__dirname, "quiz_src");
const order = Object.keys(CATS);
for (const cat of order) {
  const f = path.join(dir, CAT_SUBJ[cat], cat + ".js");
  if (!fs.existsSync(f)) { console.warn("(пропусната тема – няма файл: " + f + ")"); continue; }
  let n = 0;
  const mk = (type, args) => {
    const id = `${cat}-${String(++n).padStart(3, "0")}`;
    const r = rng(id);
    return { id, r, type, args };
  };
  const items = require(f)(
    (...a) => mk("a", a), (...a) => mk("b", a), (...a) => mk("v", a)
  );
  for (const it of items) {
    const { id, r, type, args } = it;
    if (type === "a") {
      const [l, q, good, w1, w2, w3, w4, e] = args;
      const opts = [good, w1, w2, w3, w4];
      if (opts.some(x => typeof x !== "string" || !x) || new Set(opts).size !== 5) errors.push(`${id}: варианти (трябва 5 различни)`);
      const idx = shuffle([0, 1, 2, 3, 4], r);
      out.push({ id, s: CAT_SUBJ[cat], c: cat, l, t: "a", q, o: idx.map(i => opts[i]), a: idx.indexOf(0), e });
    } else if (type === "b") {
      const [l, q, st, ok, e] = args;
      const good = ok.slice().sort((x, y) => x - y);
      if (st.length !== 5) errors.push(`${id}: трябват 5 твърдения`);
      const key = s => s.join(",");
      const seen = new Set([key(good)]), cands = [];
      const tog = (s, x) => (s.includes(x) ? s.filter(y => y !== x) : s.concat(x)).sort((p, q2) => p - q2);
      const singles = shuffle([1, 2, 3, 4, 5], r), doubles = [];
      for (const x of singles) for (const y of singles) if (x < y) doubles.push([x, y]);
      shuffle(doubles, r);
      for (const x of singles) cands.push(tog(good, x));
      for (const [x, y] of shuffle(doubles, r)) cands.push(tog(tog(good, x), y));
      const wrong = [];
      for (const c of cands) { if (c.length >= 2 && !seen.has(key(c))) { seen.add(key(c)); wrong.push(c); } if (wrong.length === 4) break; }
      if (wrong.length < 4) errors.push(`${id}: не станаха 4 грешни комбинации`);
      const all = shuffle([good, ...wrong], r);
      out.push({ id, s: CAT_SUBJ[cat], c: cat, l, t: "b", q, st, o: all.map(combo), a: all.findIndex(s => key(s) === key(good)), e });
    } else {
      const [l, q, rows, e] = args;
      out.push({ id, s: CAT_SUBJ[cat], c: cat, l, t: "v", q, st: rows.map(x => x[0]), ok: rows.map(x => !!x[1]), e });
    }
  }
}
// проверки
const ids = new Set();
for (const x of out) {
  if (ids.has(x.id)) errors.push("повторен " + x.id); ids.add(x.id);
  if (![1, 2, 3].includes(x.l)) errors.push(x.id + ": ниво");
  if (!x.e) errors.push(x.id + ": няма обяснение");
}
if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
fs.writeFileSync(path.join(__dirname, "..", "data", "quiz.json"), JSON.stringify({ subjects: Object.fromEntries(Object.entries(SUBJECTS).map(([k, v]) => [k, v.name])), cats: CATS, catSubj: CAT_SUBJ, q: out }));
const by = {}; out.forEach(x => { by[x.c] = by[x.c] || { a: 0, b: 0, v: 0 }; by[x.c][x.t]++; });
console.log("Общо въпроси:", out.length);
for (const c of order) console.log(" ", c.padEnd(6), CATS[c].padEnd(38), JSON.stringify(by[c] || {}));
