import { T } from './i18n.js';
// פרשנים (מספריא) וקבלות טובות.

// כל הפירושים כאן ברישיון נחלת הכלל או CC0 בספריא
export const COMMENTATORS = [
  { key: 'Metzudat_David_on_Psalms', name: `${T("מצודת דוד")}`, hint: `${T("פירוש קצר ופשוט")}` },
  { key: 'Rashi_on_Psalms', name: `${T("רש\"י")}`, hint: '' },
  { key: 'Malbim_on_Psalms', name: `${T("מלבי\"ם")}`, hint: '' },
  { key: 'Radak_on_Psalms', name: `${T("רד\"ק")}`, hint: '' },
  { key: 'Ibn_Ezra_on_Psalms', name: `${T("אבן עזרא")}`, hint: '' },
];

const cache = new Map();

// מחזיר מערך לפי פסוק: לכל פסוק רשימת פירושים (HTML נקי, רק הדגשה ושבירת שורה)
export function fetchCommentary(key, ch) {
  const id = `${key}.${ch}`;
  if (!cache.has(id)) {
    const p = fetch(`https://www.sefaria.org/api/v3/texts/${id}?version=hebrew`)
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then((d) => {
        const t = d.versions?.[0]?.text || [];
        return t.map((v) => (Array.isArray(v) ? v : [v]).map(clean).filter(Boolean));
      });
    p.catch(() => cache.delete(id));
    cache.set(id, p);
  }
  return cache.get(id);
}

// ניקוי ה-HTML שמגיע מספריא: משאירים טקסט, הדגשה ושבירת שורה, ומסירים הערות שוליים
function clean(html) {
  const doc = new DOMParser().parseFromString(`<div>${html || ''}</div>`, 'text/html');
  doc.querySelectorAll('.footnote, .footnote-marker, sup').forEach((n) => n.remove());
  const out = [];
  const walk = (n) => {
    for (const k of n.childNodes) {
      if (k.nodeType === 3) out.push(escHtml(k.textContent));
      else if (k.nodeType === 1) {
        const tag = k.tagName.toLowerCase();
        if (tag === 'br') { out.push('<br>'); continue; }
        const strong = tag === 'b' || tag === 'strong';
        if (strong) out.push('<b>');
        walk(k);
        if (strong) out.push('</b>');
      }
    }
  };
  walk(doc.body.firstChild);
  return out.join('').trim();
}
const escHtml = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// קבלות טובות קטנות ומעשיות
export const KABBALOT = [
  `${T("לברך ברכה אחת היום בכוונה, לאט ומתוך הסידור")}`,
  `${T("לומר תודה לה׳ על דבר טוב אחד שקרה לי היום")}`,
  `${T("לשמור על הלשון שעה אחת היום, בלי דיבור על אחרים")}`,
  `${T("להתקשר לאדם שלא דיברתי איתו זמן רב ולשאול לשלומו")}`,
  `${T("לתת צדקה לפני התפילה, אפילו סכום קטן")}`,
  `${T("לומר מילה טובה ומחזקת לבן משפחה")}`,
  `${T("להתפלל היום תפילה אחת בכוונה יתרה")}`,
  `${T("לומר פרק תהילים נוסף לרפואת חולה שאני מכיר")}`,
  `${T("לוותר היום פעם אחת בוויכוח, לשם שלום")}`,
  `${T("לכבד את ההורים במעשה קטן ומיוחד")}`,
  `${T("לחייך ולברך לשלום כל אדם שאפגוש היום")}`,
  `${T("ללמוד חמש דקות תורה לפני השינה")}`,
  `${T("לברך ברכת המזון בכוונה ומתוך הספר")}`,
  `${T("לעזור למישהו בלי שיבקש")}`,
  `${T("לא לכעוס היום, ואם קשה, לעצור ולנשום לפני שעונים")}`,
  `${T("לדון לכף זכות אדם אחד שהתרעמתי עליו")}`,
  `${T("לבקר או להתקשר לחולה או לאדם בודד")}`,
  `${T("להקפיד היום על ברכת \"אשר יצר\" בכוונה")}`,
  `${T("להתפלל על הצלחתו של חבר, בשמו")}`,
  `${T("לקבל את השבת בזמן, עם תוספת קטנה של קדושה")}`,
  `${T("לכתוב לעצמי שלושה דברים שאני מודה עליהם")}`,
  `${T("לא להשתמש בטלפון בזמן התפילה")}`,
  `${T("להאיר פנים לבני הבית בכניסה הביתה")}`,
  `${T("לסלוח בלב שלם לאדם שפגע בי")}`,
  `${T("לומר \"שמע ישראל\" לפני השינה בכוונה")}`,
];
export const kabbalaFor = (seed, shift = 0) => KABBALOT[(seed * 7 + shift) % KABBALOT.length];
