// שפת האתר: עברית (ברירת מחדל), אנגלית או רוסית.
// המילון נטען לפני שאר הקוד (המתנה ברמת המודול), כך שכל הטקסטים יוצאים בשפה הנכונה.
export const LANGS = { he: { name: 'עברית', dir: 'rtl' }, en: { name: 'English', dir: 'ltr' }, ru: { name: 'Русский', dir: 'ltr' } };
const KEY = 'tehillim-lang';
function pick() {
  try {
    const q = new URLSearchParams(location.search).get('lang');
    if (q && LANGS[q]) { localStorage.setItem(KEY, q); return q; }
    const s = localStorage.getItem(KEY);
    if (s && LANGS[s]) return s;
  } catch { /* אין אחסון */ }
  return 'he';
}
export const LANG = pick();
export const LOC = { he: 'he-IL', en: 'en-US', ru: 'ru-RU' }[LANG];
let DICT = {};
if (LANG === 'en') DICT = (await import('./i18n/en.js')).default;
else if (LANG === 'ru') DICT = (await import('./i18n/ru.js')).default;
document.documentElement.lang = LANG;
document.documentElement.dir = LANGS[LANG].dir;

// תרגום של טקסט עברי. {0}, {1} מוחלפים בערכים (שכבר מוכנים להצגה).
export function T(key, vals) {
  let s = DICT[key] ?? key;
  if (vals) s = s.replace(/\{(\d+)\}/g, (_, i) => vals[i]);
  return s;
}
export function setLang(l) {
  try { localStorage.setItem(KEY, l); } catch { /* אין אחסון */ }
  const u = new URL(location.href);
  if (u.searchParams.has('lang')) { u.searchParams.delete('lang'); location.replace(u.href); } else location.reload();
}
