import { T, LANG } from './i18n.js';
// שיטות החלוקה של ספר תהילים.
// כל שיטה מחלקת ספר אחד ל-U יחידות. יחידה = רשימת חלקים {ch, from, to}
// (from/to = טווח פסוקים, רק כשהיחידה היא חלק מפרק — פרק קי"ט בימי החודש).

// מספר עברי (א׳, י״ט). באנגלית וברוסית מוצג מספר רגיל.
export function hebNum(n) {
  if (LANG !== 'he') return String(n);
  return hebLetters(n);
}
export function hebLetters(n) {
  const ones = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט']; // i18n-skip
  const tens = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ']; // i18n-skip
  const hundreds = ['', 'ק', 'ר', 'ש', 'ת']; // i18n-skip
  let s = hundreds[Math.floor(n / 100)] || '';
  const r = n % 100;
  if (r === 15) s += 'טו'; // i18n-skip
  else if (r === 16) s += 'טז'; // i18n-skip
  else s += tens[Math.floor(r / 10)] + ones[r % 10];
  return s.length > 1 ? `${s.slice(0, -1)}"${s.slice(-1)}` : `${s}'`;
}

// שם יחידה בלשון יחיד/רבים לפי השפה
const L = (he, k) => (LANG === 'he' ? he : T(k));
const ruPl = (n, f) => { const m10 = n % 10, m100 = n % 100; return f[m10 === 1 && m100 !== 11 ? 0 : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? 1 : 2]; };
const RU = { chapters: ['глава', 'главы', 'глав'], month: ['день', 'дня', 'дней'], week: ['день', 'дня', 'дней'], books: ['часть', 'части', 'частей'] };
// כמות יחידות: "פרק אחד" / "3 פרקים"
export function cnt(key, n) {
  const s = scheme(key);
  if (LANG === 'ru' && RU[s.key]) return `${n} ${ruPl(n, RU[s.key])}`;
  if (LANG === 'en') return `${n} ${n === 1 ? s.one : s.many}`;
  return n === 1 ? `${s.one} ${T("אחד")}` : `${n} ${s.many}`;
}

const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => ({ ch: a + i }));

// חלוקת 30 ימי החודש (נבדקה מול אתר הלוח העברי, כולל פיצול קי"ט בימים כ"ה–כ"ו)
const MONTH = [
  [1, 9], [10, 17], [18, 22], [23, 28], [29, 34], [35, 38], [39, 43], [44, 48], [49, 54], [55, 59],
  [60, 65], [66, 68], [69, 71], [72, 76], [77, 78], [79, 82], [83, 87], [88, 89], [90, 96], [97, 103],
  [104, 105], [106, 107], [108, 112], [113, 118], 'a', 'b', [120, 134], [135, 139], [140, 144], [145, 150],
].map((r) => (r === 'a' ? [{ ch: 119, from: 1, to: 96 }] : r === 'b' ? [{ ch: 119, from: 97, to: 176 }] : range(r[0], r[1])));

const WEEK = [[1, 29], [30, 50], [51, 72], [73, 89], [90, 106], [107, 119], [120, 150]].map(([a, b]) => range(a, b));
const WEEK_NAMES = [`${T("יום ראשון")}`, `${T("יום שני")}`, `${T("יום שלישי")}`, `${T("יום רביעי")}`, `${T("יום חמישי")}`, `${T("יום שישי")}`, `${T("שבת קודש")}`];

const BOOKS5 = [[1, 41], [42, 72], [73, 89], [90, 106], [107, 150]].map(([a, b]) => range(a, b));
const BOOK_NAMES = [`${T("ספר ראשון")}`, `${T("ספר שני")}`, `${T("ספר שלישי")}`, `${T("ספר רביעי")}`, `${T("ספר חמישי")}`];

const CHAPTERS = range(1, 150).map((p) => [p]);

// ימי השבוע (ראשון עד שבת) כפרקים שלמים
export const DAYS = WEEK.map((parts, i) => ({ d: i + 1, name: WEEK_NAMES[i], chs: parts.map((x) => x.ch) }));
export const dayOf = (d) => DAYS[Math.min(7, Math.max(1, d)) - 1];

export const SCHEMES = {
  chapters: {
    key: 'chapters', title: `${T("לפי פרקים")}`, hint: `${T("כל אחד לוקח פרק אחד או כמה פרקים")}`,
    one: L('פרק', 'unit:chapter'), many: L('פרקים', 'unit:chapters'), units: CHAPTERS,
    readerCounts: [1, 3, 5, 10], ambUnitCounts: [10, 30, 50, 75],
    name: (k) => `${T("פרק")} ${hebNum(k + 1)}`,
  },
  month: {
    key: 'month', title: `${T("לפי ימי החודש")}`, hint: `${T("החלוקה המקובלת ל-30 ימים")}`,
    one: L('יום', 'unit:day'), many: L('ימים', 'unit:days'), units: MONTH,
    readerCounts: [1, 2, 3], ambUnitCounts: [1, 3, 7, 15],
    name: (k) => `${T("יום {0} לחודש", [hebNum(k + 1)])}`,
  },
  week: {
    key: 'week', title: `${T("לפי ימי השבוע")}`, hint: `${T("שבעה חלקים, מיום ראשון עד שבת")}`,
    one: L('יום', 'unit:day'), many: L('ימים', 'unit:days'), units: WEEK,
    readerCounts: [1, 2], ambUnitCounts: [1, 2, 3],
    name: (k) => WEEK_NAMES[k],
  },
  books: {
    key: 'books', title: `${T("לפי חמשת הספרים")}`, hint: `${T("חמישה חלקים גדולים")}`,
    one: L('חלק', 'unit:part'), many: L('חלקים', 'unit:parts'), units: BOOKS5,
    readerCounts: [1, 2], ambUnitCounts: [1, 2, 3],
    name: (k) => BOOK_NAMES[k],
  },
};

export const MAX_AMB_BOOKS = 10;
export const MAX_GOAL_BOOKS = 1000;

export const scheme = (key) => SCHEMES[key] || SCHEMES.chapters;
export const perBook = (key) => scheme(key).units.length;

// תיאור יחידה גלובלית: מספר ספר (מ-1), שם היחידה, וטווח הפרקים
export function unitInfo(key, u) {
  const s = scheme(key);
  const U = s.units.length;
  const k = u % U;
  const parts = s.units[k];
  const first = parts[0];
  const last = parts[parts.length - 1];
  let range;
  if (first.from) range = `${T("פרק {0}, פסוקים {1}–", [hebNum(first.ch), hebNum(first.from)])}${hebNum(first.to)}`;
  else if (parts.length === 1) range = `${T("פרק")} ${hebNum(first.ch)}`;
  else range = `${T("פרקים {0}–", [hebNum(first.ch)])}${hebNum(last.ch)}`;
  return { book: Math.floor(u / U) + 1, k, name: s.name(k), range, parts, chapters: parts.length };
}

// כמות לתצוגה: "3 פרקים" / "יום אחד" / "2 ספרים"
export function amountLabel(key, n) {
  const s = scheme(key);
  const U = s.units.length;
  if (n % U === 0) { const b = n / U; return b === 1 ? `${T("ספר שלם")}` : `${b} ${T("ספרים שלמים")}`; }
  return cnt(key, n);
}

export const fmtBooks = (units, U) => {
  const b = units / U;
  if (b === 0) return '0';
  if (Number.isInteger(b)) return String(b);
  return b < 0.1 ? `${T("פחות מ־0.1")}` : b.toFixed(1);
};
