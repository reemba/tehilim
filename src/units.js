// שיטות החלוקה של ספר תהילים.
// כל שיטה מחלקת ספר אחד ל-U יחידות. יחידה = רשימת חלקים {ch, from, to}
// (from/to = טווח פסוקים, רק כשהיחידה היא חלק מפרק — פרק קי"ט בימי החודש).

export function hebNum(n) {
  const ones = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'];
  const tens = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'];
  const hundreds = ['', 'ק', 'ר', 'ש', 'ת'];
  let s = hundreds[Math.floor(n / 100)] || '';
  const r = n % 100;
  if (r === 15) s += 'טו';
  else if (r === 16) s += 'טז';
  else s += tens[Math.floor(r / 10)] + ones[r % 10];
  return s.length > 1 ? `${s.slice(0, -1)}"${s.slice(-1)}` : `${s}'`;
}

const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => ({ ch: a + i }));

// חלוקת 30 ימי החודש (נבדקה מול אתר הלוח העברי, כולל פיצול קי"ט בימים כ"ה–כ"ו)
const MONTH = [
  [1, 9], [10, 17], [18, 22], [23, 28], [29, 34], [35, 38], [39, 43], [44, 48], [49, 54], [55, 59],
  [60, 65], [66, 68], [69, 71], [72, 76], [77, 78], [79, 82], [83, 87], [88, 89], [90, 96], [97, 103],
  [104, 105], [106, 107], [108, 112], [113, 118], 'a', 'b', [120, 134], [135, 139], [140, 144], [145, 150],
].map((r) => (r === 'a' ? [{ ch: 119, from: 1, to: 96 }] : r === 'b' ? [{ ch: 119, from: 97, to: 176 }] : range(r[0], r[1])));

const WEEK = [[1, 29], [30, 50], [51, 72], [73, 89], [90, 106], [107, 119], [120, 150]].map(([a, b]) => range(a, b));
const WEEK_NAMES = ['יום ראשון', 'יום שני', 'יום שלישי', 'יום רביעי', 'יום חמישי', 'יום שישי', 'שבת קודש'];

const BOOKS5 = [[1, 41], [42, 72], [73, 89], [90, 106], [107, 150]].map(([a, b]) => range(a, b));
const BOOK_NAMES = ['ספר ראשון', 'ספר שני', 'ספר שלישי', 'ספר רביעי', 'ספר חמישי'];

const CHAPTERS = range(1, 150).map((p) => [p]);

// ימי החודש כפרקים שלמים (ימים כ"ה וכ"ו מאוחדים: שניהם פרק קי"ט)
export const DAYS = MONTH.map((parts, i) => ({ d: i + 1, chs: [...new Set(parts.map((x) => x.ch))] }))
  .filter((x) => x.d !== 26);
export const dayOf = (d) => DAYS.find((x) => x.d === (d === 26 ? 25 : d));

export const SCHEMES = {
  chapters: {
    key: 'chapters', title: 'לפי פרקים', hint: 'כל אחד לוקח פרק אחד או כמה פרקים',
    one: 'פרק', many: 'פרקים', units: CHAPTERS,
    readerCounts: [1, 3, 5, 10], ambUnitCounts: [10, 30, 50, 75],
    name: (k) => `פרק ${hebNum(k + 1)}`,
  },
  month: {
    key: 'month', title: 'לפי ימי החודש', hint: 'החלוקה המקובלת ל-30 ימים',
    one: 'יום', many: 'ימים', units: MONTH,
    readerCounts: [1, 2, 3], ambUnitCounts: [1, 3, 7, 15],
    name: (k) => `יום ${hebNum(k + 1)} לחודש`,
  },
  week: {
    key: 'week', title: 'לפי ימי השבוע', hint: 'שבעה חלקים, מיום ראשון עד שבת',
    one: 'יום', many: 'ימים', units: WEEK,
    readerCounts: [1, 2], ambUnitCounts: [1, 2, 3],
    name: (k) => WEEK_NAMES[k],
  },
  books: {
    key: 'books', title: 'לפי חמשת הספרים', hint: 'חמישה חלקים גדולים',
    one: 'חלק', many: 'חלקים', units: BOOKS5,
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
  if (first.from) range = `פרק ${hebNum(first.ch)}, פסוקים ${hebNum(first.from)}–${hebNum(first.to)}`;
  else if (parts.length === 1) range = `פרק ${hebNum(first.ch)}`;
  else range = `פרקים ${hebNum(first.ch)}–${hebNum(last.ch)}`;
  return { book: Math.floor(u / U) + 1, k, name: s.name(k), range, parts, chapters: parts.length };
}

// כמות לתצוגה: "3 פרקים" / "יום אחד" / "2 ספרים"
export function amountLabel(key, n) {
  const s = scheme(key);
  const U = s.units.length;
  if (n % U === 0) { const b = n / U; return b === 1 ? 'ספר שלם' : `${b} ספרים שלמים`; }
  return n === 1 ? `${s.one} אחד` : `${n} ${s.many}`;
}

export const fmtBooks = (units, U) => {
  const b = units / U;
  if (b === 0) return '0';
  if (Number.isInteger(b)) return String(b);
  return b < 0.1 ? 'פחות מ־0.1' : b.toFixed(1);
};
