// פרשנים (מספריא) וקבלות טובות.

// כל הפירושים כאן ברישיון נחלת הכלל או CC0 בספריא
export const COMMENTATORS = [
  { key: 'Metzudat_David_on_Psalms', name: 'מצודת דוד', hint: 'פירוש קצר ופשוט' },
  { key: 'Rashi_on_Psalms', name: 'רש"י', hint: '' },
  { key: 'Malbim_on_Psalms', name: 'מלבי"ם', hint: '' },
  { key: 'Radak_on_Psalms', name: 'רד"ק', hint: '' },
  { key: 'Ibn_Ezra_on_Psalms', name: 'אבן עזרא', hint: '' },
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
  'לברך ברכה אחת היום בכוונה, לאט ומתוך הסידור',
  'לומר תודה לה׳ על דבר טוב אחד שקרה לי היום',
  'לשמור על הלשון שעה אחת היום, בלי דיבור על אחרים',
  'להתקשר לאדם שלא דיברתי איתו זמן רב ולשאול לשלומו',
  'לתת צדקה לפני התפילה, אפילו סכום קטן',
  'לומר מילה טובה ומחזקת לבן משפחה',
  'להתפלל היום תפילה אחת בכוונה יתרה',
  'לומר פרק תהילים נוסף לרפואת חולה שאני מכיר',
  'לוותר היום פעם אחת בוויכוח, לשם שלום',
  'לכבד את ההורים במעשה קטן ומיוחד',
  'לחייך ולברך לשלום כל אדם שאפגוש היום',
  'ללמוד חמש דקות תורה לפני השינה',
  'לברך ברכת המזון בכוונה ומתוך הספר',
  'לעזור למישהו בלי שיבקש',
  'לא לכעוס היום, ואם קשה, לעצור ולנשום לפני שעונים',
  'לדון לכף זכות אדם אחד שהתרעמתי עליו',
  'לבקר או להתקשר לחולה או לאדם בודד',
  'להקפיד היום על ברכת "אשר יצר" בכוונה',
  'להתפלל על הצלחתו של חבר, בשמו',
  'לקבל את השבת בזמן, עם תוספת קטנה של קדושה',
  'לכתוב לעצמי שלושה דברים שאני מודה עליהם',
  'לא להשתמש בטלפון בזמן התפילה',
  'להאיר פנים לבני הבית בכניסה הביתה',
  'לסלוח בלב שלם לאדם שפגע בי',
  'לומר "שמע ישראל" לפני השינה בכוונה',
];
export const kabbalaFor = (seed, shift = 0) => KABBALOT[(seed * 7 + shift) % KABBALOT.length];
