// תבניות העמודים. כל ערך שמגיע מהמשתמשים עובר esc.
import { scheme, perBook, unitInfo, amountLabel, fmtBooks, hebNum, MAX_AMB_BOOKS, DAYS, dayOf } from './units.js';
import { unitState, holderUnits, OPEN } from './data.js';
import { COMMENTATORS, kabbalaFor } from './extras.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pct = (a, b) => (b > 0 ? Math.min(100, Math.round((a / b) * 100)) : 0);

export const DEDICATIONS = ['לרפואת', 'לעילוי נשמת', 'להצלחת', 'לזיווג הגון עבור', 'לזרע של קיימא עבור', 'לישועת', 'להודיה על', 'לזכות'];

// פס עליון קבוע: ההקדשה, היעד וההתקדמות, ולחיצה עליו חוזרת לדף הגיוס
export const dedBar = (c) => {
  if (!c) return '';
  const U = perBook(c.scheme); const goal = c.goal_books * U;
  const raw = goal ? (c.done_units / goal) * 100 : 0;
  const p = Math.min(100, Math.round(raw));
  const pTxt = pctTxt(raw);
  const doneTxt = c.done_units === 0 ? `0 ${scheme(c.scheme).many}` : c.done_units < U ? amountLabel(c.scheme, c.done_units) : `${fmtBooks(c.done_units, U)} ספרים`;
  const ner = c.dedication_type === 'לעילוי נשמת';
  const orn = ner ? NER_MINI : '<span class="orn" aria-hidden="true">✦</span>';
  const cd = countdown(c);
  return `<a class="ded" href="#/c/${esc(c.slug)}" aria-label="לדף הגיוס">
  <span class="ded-t">${orn}
  <span>${esc(c.dedication_type)} <b>${esc(c.names)}</b>${c.dedication_type === 'לרפואת' ? '<small>בתוך שאר חולי ישראל</small>' : ner ? '<small>ת.נ.צ.ב.ה</small>' : ''}</span>
  ${orn}</span>
  <span class="ded-p"><span class="ded-bar"><i style="width:${raw > 0 ? Math.max(1, p) : 0}%"></i></span>
    <span class="ded-n"><b>${pTxt}%</b> · ${(() => { const m = nextMilestone(c); return m ? esc(m.text) : `נאמרו ${doneTxt} מתוך ${c.goal_books} ספרים`; })()}</span>${cd && cd.urgent ? `<span class="ded-cd">⏳ ${esc(cd.short)}</span>` : ''}<span class="ded-go">לדף הגיוס ›</span></span>
</a>`;
};

const ic = (d, extra = '') => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"${extra}>${d}</svg>`;
const I = {
  book: ic('<path d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5z"/><path d="M12 6.5v13"/>'),
  people: ic('<circle cx="9" cy="8" r="3.2"/><path d="M3 19c.6-3.3 3-5 6-5s5.4 1.7 6 5"/><circle cx="17" cy="9" r="2.6"/><path d="M16 14.2c2.6.1 4.4 1.7 5 4.8"/>'),
  flag: ic('<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>'),
  heart: ic('<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>'),
  clock: ic('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  share: ic('<circle cx="18" cy="5.5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="18.5" r="2.5"/><path d="M8.2 10.8l7.6-4.1M8.2 13.2l7.6 4.1"/>'),
  edit: ic('<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>'),
  star: ic('<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>'),
};
export const ICONS = I;

const shareBox = (link, text) => `
  <div class="share">
    <div class="linkbox"><code>${esc(link)}</code></div>
    <div class="row">
      <a class="btn wa sm" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`${text}\n${link}`)}">שליחה בוואטסאפ</a>
      <button class="btn line sm" data-copy="${esc(link)}">העתקת קישור</button>
    </div>
  </div>`;

const daysLeft = (c) => {
  if (!c.end_date) return '';
  const d = Math.ceil((new Date(`${c.end_date}T23:59:59`) - Date.now()) / 86400000);
  return d >= 0 ? `<div class="stat">${I.clock}<b>${d}</b><span>ימים ליעד</span></div>` : '';
};

// ספירה לאחור לתאריך היעד, וכמה צריך ביום כדי להספיק
export function countdown(c) {
  if (!c.end_date) return null;
  const end = new Date(`${c.end_date}T23:59:59`).getTime();
  const left = end - Date.now();
  const U = perBook(c.scheme); const remain = Math.max(0, c.goal_books * U - c.done_units);
  if (left < 0) return { ended: true, text: 'תאריך היעד עבר', short: 'תאריך היעד עבר' };
  const d = Math.floor(left / 86400000); const h = Math.floor((left % 86400000) / 3600000);
  const text = d >= 2 ? `נשארו ${d} ימים` : d === 1 ? `נשארו יום ו־${h} שעות` : `היום יום אחרון! נשארו ${h || 1} שעות`;
  const short = d >= 2 ? `עוד ${d} ימים` : d === 1 ? 'עוד יום אחד' : 'יום אחרון!';
  const perDay = remain ? Math.ceil(remain / Math.max(1, Math.ceil(left / 86400000))) : 0;
  const s = scheme(c.scheme);
  const pace = perDay ? `${perDay === 1 ? `${s.one} אחד` : `${perDay} ${s.many}`} ביום יביאו אותנו ליעד` : '';
  return { d, text, short, pace, urgent: d <= 3 && remain > 0 };
}
const timeLeft = (exp) => {
  const m = exp - Date.now();
  if (m <= 0) return 'הזמן עבר';
  const h = Math.floor(m / 3600000);
  if (h >= 2) return `נשארו ${h} שעות`;
  if (h === 1) return 'נשארה שעה';
  return `נשארו ${Math.max(1, Math.floor(m / 60000))} דקות`;
};

const NER_MINI = '<span class="ner-mini" aria-hidden="true"><i></i></span>';
const NER = '<span class="ner" aria-hidden="true"><span class="ner-glow"></span><span class="ner-flame"></span><span class="ner-wick"></span><span class="ner-body"></span></span>';

const bar = (done, taken, total) => `<div class="bar"><span class="tk" style="width:${pct(taken, total)}%"></span><span class="dn" style="width:${pct(done, total)}%"></span></div>`;

function gridCols(U) { return U === 150 ? 15 : U === 30 ? 6 : U === 7 ? 4 : 5; }
function cellLabel(key, k) {
  if (key === 'chapters') return hebNum(k + 1).replace(/["']/g, '');
  if (key === 'week') return ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש״ק'][k];
  return hebNum(k + 1).replace(/["']/g, '');
}

// ---------------- מוטיבציה: טבעת, מדף ספרים, אבן דרך קרובה ----------------
const rawPct = (c) => { const g = c.goal_books * perBook(c.scheme); return g ? Math.min(100, (c.done_units / g) * 100) : 0; };
export const pctTxt = (r) => (r > 0 && r < 1 ? r.toFixed(1) : String(Math.floor(r)));

export function encourage(c) {
  const r = rawPct(c);
  if (r >= 100) return 'היעד הושג! ברוך ה׳ 🙏';
  if (c.done_units === 0) return c.next_unit ? 'הפרקים כבר אצל הקוראים. מי יסיים ראשון?' : 'בואו נפתח! היו הראשונים לקחת פרק';
  if (r < 10) return 'יצאנו לדרך! כל פרק מקרב';
  if (r < 25) return 'צוברים תאוצה 💪';
  if (r < 50) return 'רבע מהדרך כבר מאחורינו!';
  if (r < 75) return 'עברנו את החצי! ממשיכים בכוח';
  if (r < 90) return 'כמעט שם! עוד מאמץ קטן';
  return 'ממש לפני הסוף! מי סוגר?';
}

// הספר הכי קרוב לסגירה: "עוד 6 פרקים לסיום ספר מס׳ 2"
export function nextMilestone(c) {
  const s = scheme(c.scheme); const U = s.units.length;
  if (rawPct(c) >= 100) return null;
  let best = null;
  for (let b = 0; b < c.goal_books; b++) {
    const ones = ((c.dmap || {})[`b${b}`] || '').split('').filter((x) => x === '1').length;
    if (ones >= U) continue;
    if (!best || ones > best.ones) best = { b: b + 1, ones };
    if (ones === 0 && best.ones === 0) break;
  }
  if (!best) return null;
  const left = U - best.ones;
  return { book: best.b, left, text: `עוד ${amountLabel(c.scheme, left).replace('ספר שלם', `${U} ${s.many}`)} לסיום ספר מס׳ ${best.b}` };
}

function ring(r) {
  const C = 2 * Math.PI * 52;
  return `<div class="ring" data-ring style="--off:${C * (1 - Math.max(r, r > 0 ? 1.5 : 0) / 100)};--c:${C}">
    <svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" class="rt"/><circle cx="60" cy="60" r="52" class="rf"/></svg>
    <div class="rv"><b data-count="${r.toFixed(1)}">${pctTxt(r)}%</b><span>מהיעד</span></div>
  </div>`;
}

function shelf(c) {
  const U = perBook(c.scheme);
  const n = c.goal_books;
  if (n > 60) return '';
  const spines = Array.from({ length: n }, (_, b) => {
    const ones = ((c.dmap || {})[`b${b}`] || '').split('').filter((x) => x === '1').length;
    const f = Math.round((ones / U) * 100);
    return `<i class="spine${f >= 100 ? ' full' : ''}" style="--f:${f}%" title="ספר מס׳ ${b + 1}: ${f}%"></i>`;
  }).join('');
  return `<div class="shelf" aria-label="מדף הספרים">${spines}</div>`;
}

// שעון ספירה לאחור עד תאריך היעד (האפליקציה מעדכנת אותו כל שנייה)
export function tickBox(c) {
  const end = new Date(`${c.end_date}T23:59:59`).getTime();
  return `<div class="tick" data-end="${end}" aria-label="הזמן שנשאר עד תאריך היעד">
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9"/></svg>
    <span class="tk-d"><b data-t="d">0</b><small>ימים</small></span>
    <span class="tk-c"><b data-t="h">00</b>:<b data-t="m">00</b>:<b data-t="s">00</b></span>
    <small class="tk-l">עד תאריך היעד</small></div>`;
}
export function progressBlock(c, recent = []) {
  const U = perBook(c.scheme);
  const r = rawPct(c);
  const ms = nextMilestone(c);
  const fullBooks = Object.values(c.dmap || {}).filter((v) => v.length === U && !v.includes('0')).length;
  const partial = c.done_units - fullBooks * U;
  const today = recent.filter((j) => j.created_at?.toMillis && Date.now() - j.created_at.toMillis() < 86400000).length;
  return `<div class="prog" data-prog>
    ${ring(r)}
    <div class="prog-t">
      <p class="enc">${esc(encourage(c))}</p>
      <p class="prog-n"><b>${fullBooks}</b> ${fullBooks === 1 ? 'ספר שלם נסגר' : 'ספרים שלמים נסגרו'} מתוך <b>${c.goal_books}</b>${partial > 0 ? ` · ועוד ${partial === 1 ? `${scheme(c.scheme).one} אחד` : `${partial} ${scheme(c.scheme).many}`} בספרים הפתוחים` : ''}</p>
      ${ms ? `<p class="ms">${I.flag} ${esc(ms.text)}</p>` : ''}
      ${(() => { const cd = countdown(c); return cd && !cd.ended && !(r >= 100) ? tickBox(c) : ''; })()}
      ${(() => { const cd = countdown(c); if (!cd || r >= 100) return ''; if (cd.ended) return `<p class="cd">${I.clock}<span><b>${esc(cd.text)}</b></span></p>`; return cd.pace ? `<p class="cd${cd.urgent ? ' urgent' : ''}">${I.flag}<span>${cd.urgent ? `<b>${esc(cd.text)}</b> · ` : ''}${esc(cd.pace)}</span></p>` : ''; })()}
      ${today ? `<p class="live"><span class="dot"></span>${today === 1 ? 'מישהו הצטרף' : `${today} הצטרפו`} ב־24 השעות האחרונות</p>` : ''}
    </div>
    ${shelf(c)}
  </div>`;
}

export const stickyCta = (label = 'לקחת פרק עכשיו') => `<div class="sticky-cta"><a class="btn gold" href="#take" data-scroll>${I.book} ${label}</a></div>`;

// ---------------- דף הבית ----------------
const BOOK_ART = `<svg class="art" viewBox="0 0 260 190" aria-hidden="true">
  <g stroke="#f3d68b" stroke-width="2.4" stroke-linecap="round" opacity=".75">
    <path d="M130 70V14"/><path d="M130 70L92 22"/><path d="M130 70l38-48"/><path d="M130 70L62 42"/><path d="M130 70l68-28"/>
  </g>
  <circle cx="130" cy="72" r="34" fill="#f8e3a6" opacity=".25"/>
  <path d="M130 172c-30-17-68-19-104-10V70c36-9 74-7 104 10z" fill="#fffdf7"/>
  <path d="M130 172c30-17 68-19 104-10V70c-36-9-74-7-104 10z" fill="#fff"/>
  <path d="M130 80v92" stroke="#d9b45e" stroke-width="2.5"/>
  <g stroke="#9bb7e0" stroke-width="3" stroke-linecap="round" fill="none">
    <path d="M44 94c22-5 45-4 70 5"/><path d="M44 108c22-5 45-4 70 5"/><path d="M44 122c22-5 45-4 70 5"/><path d="M44 136c22-5 45-4 60 2"/>
    <path d="M146 99c25-9 48-10 70-5"/><path d="M146 113c25-9 48-10 70-5"/><path d="M146 127c25-9 48-10 70-5"/><path d="M156 140c20-6 40-7 60-2"/>
  </g>
</svg>`;

export function home(campaigns, pending = []) {
  const cards = campaigns.map((c) => {
    const U = perBook(c.scheme); const goal = c.goal_books * U;
    return `<a class="camp" href="#/c/${esc(c.slug)}">
      <div class="camp-ded">${I.heart}${esc(c.dedication_type)} ${esc(c.names)}</div>
      <h3>${esc(c.title)}</h3>
      <div class="camp-p"><b>${pctTxt(Math.min(100, goal ? (c.done_units / goal) * 100 : 0))}%</b><span>${esc(encourage(c))}</span></div>
      ${bar(c.done_units, c.next_unit, goal)}
      <div class="meta"><span>${c.done_units < U ? `<b>${c.done_units}</b> ${esc(scheme(c.scheme).many)} נאמרו · יעד ${c.goal_books} ספרים` : `<b>${fmtBooks(c.done_units, U)}</b> מתוך ${c.goal_books} ספרים`}</span><span>${I.people}${c.people} משתתפים</span>${(() => { const cd = countdown(c); return cd && !cd.ended ? `<span class="${cd.urgent ? 'hot' : ''}">${I.clock}${esc(cd.short)}</span>` : ''; })()}</div>
    </a>`;
  }).join('');
  const remind = remindHtml(pending);
  return `${remind}
  <section class="sky home-hero">
    <div class="wrap hero">
      <div>
        <p class="eyebrow">${I.star} יחד, פרק אחר פרק</p>
        <h1>מסיימים ספרי תהילים, יחד</h1>
        <p class="lead">פותחים גיוס לרפואה, להצלחה או לעילוי נשמה. שגרירים מחלקים בין החברים, וכל אחד קורא את החלק שלו כאן באתר, עם ניקוד מלא.</p>
        <a class="btn gold big" href="#/new">פתיחת גיוס תהילים</a>
      </div>
      ${BOOK_ART}
    </div>
  </section>
  <section class="band">
    <div class="wrap">
      <ol class="steps">
        <li><span class="sic">${I.flag}</span><b>פותחים גיוס</b><span>בוחרים הקדשה, שם, יעד ושיטת חלוקה.</span></li>
        <li><span class="sic">${I.people}</span><b>שגרירים מצטרפים</b><span>כל שגריר לוקח חלק ומקבל דף וקישור משלו.</span></li>
        <li><span class="sic">${I.book}</span><b>קוראים ומסמנים</b><span>כל פרק שנאמר נספר, וכל ספר שנסגר נחגג.</span></li>
      </ol>
    </div>
  </section>
  <section class="band" style="padding-top:0">
    <div class="wrap">
      <h2 class="sec">גיוסים פעילים</h2>
      <div class="cards">${cards || '<p class="muted">עדיין אין גיוסים. פתחו את הראשון.</p>'}</div>
    </div>
  </section>`;
}

// ---------------- פתיחת גיוס ועריכה ----------------
function detailFields(v) {
  const ded = DEDICATIONS.map((d) => `<option ${v.dedication_type === d ? 'selected' : ''}>${d}</option>`).join('');
  return `
      <div class="row2">
        <label>מטרה<select name="dedication_type">${ded}</select></label>
        <label class="grow">שם (ושם האם)<input name="names" required maxlength="200" value="${esc(v.names)}" placeholder="פלוני בן פלונית"></label>
      </div>
      <label>כותרת הגיוס<input name="title" required maxlength="100" value="${esc(v.title)}" placeholder="למשל: מאה ספרי תהילים לרפואה שלמה"></label>`;
}
function goalFields(v) {
  return `
      <div class="row2">
        <label>יעד: כמה ספרים שלמים?<input name="goal_books" type="number" inputmode="numeric" min="1" max="1000" required value="${esc(v.goal_books || 10)}"></label>
        <label>תאריך יעד (לא חובה)<input name="end_date" type="date" value="${esc(v.end_date)}"></label>
      </div>
      <label>כמה מילים (לא חובה)<textarea name="description" rows="3" maxlength="2000">${esc(v.description)}</textarea></label>`;
}

export function newCampaign(err = '', v = {}) {
  const sch = ['chapters', 'month', 'week', 'books'].map((k) => {
    const s = scheme(k);
    const checked = (v.scheme || 'chapters') === k;
    return `<label class="opt"><input type="radio" name="scheme" value="${k}" ${checked ? 'checked' : ''}><span><b>${s.title}</b><small>${s.hint}</small></span></label>`;
  }).join('');
  return `
  <section class="sky slim"><div class="wrap"><h1>פתיחת גיוס תהילים</h1><p class="lead">כמה פרטים, ואפשר להתחיל לשתף.</p></div></section>
  <section class="band lift"><div class="panel narrow">
    ${err ? `<p class="error">${esc(err)}</p>` : ''}
    <form class="form" data-action="new">
      ${detailFields(v)}
      <fieldset><legend>איך מחלקים?</legend><div class="opts">${sch}</div></fieldset>
      ${goalFields(v)}
      <button class="btn gold big">פתיחת הגיוס</button>
    </form>
  </div></section>`;
}

const BRAND = '<a href="#/" class="brand"><svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5c7 0 15 5 16.5 13 .7 4-1.3 8-4.5 10H9" stroke-width="2.2"/><path d="M9 2.6V30.4" stroke-width="2.2"/><path d="M13 9.5V28M17 12v16M21 16v12" stroke-width="1.6"/></svg>שותפים בתהילים</a>';
export function topBar(u, admin, reads) {
  const links = (reads ? '<a href="#/reads" class="top-link">מה קראתי</a>' : '') + (u
    ? `${admin ? '<a href="#/admin" class="top-link">ניהול האתר</a>' : ''}<a href="#/my" class="top-link">הגיוסים שלי</a>`
    : '<a href="#/my" class="top-link">כניסה</a>');
  return `${BRAND}<nav class="top-nav">${links}<a href="#/new" class="top-new">פתיחת גיוס</a></nav>`;
}

export function signInPage(title, why, err = '') {
  return `
  <section class="sky slim"><div class="wrap"><h1>${esc(title)}</h1></div></section>
  <section class="band lift"><div class="panel narrow center">
    <span class="sic big">${I.people}</span>
    <p class="intro">${esc(why)}</p>
    ${err ? `<p class="error">${esc(err)}</p>` : ''}
    <button class="btn google big" data-signin>
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1z"/><path fill="#EA4335" d="M12 4.8c1.8 0 3.4.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z"/></svg>
      התחברות עם גוגל</button>
    <p class="muted small" style="margin-top:16px">מי שרק קורא תהילים או מצטרף כשגריר לא צריך להתחבר.</p>
  </div></section>`;
}

export function created(c, base) {
  const link = `${base}/c/${c.slug}`;
  return `${dedBar(c)}
  <section class="sky slim center"><div class="wrap"><p class="eyebrow">${I.star} בשעה טובה</p><h1>הגיוס נפתח</h1>
    <p class="lead">שלחו את הקישור לשגרירים ולחברים. בדף הגיוס כל אחד יכול להיות שגריר או לקחת חלק בעצמו.</p></div></section>
  <section class="band lift"><div class="panel narrow">
    <h2 class="h">${I.share} קישור לשיתוף</h2>
    ${shareBox(link, `${c.dedication_type} ${c.names} – ${c.title}. הצטרפו לגיוס תהילים:`)}
    <p style="margin-top:14px"><a class="btn line sm" href="#/share/${esc(c.slug)}">${I.share} תמונה וקוד סריקה לשיתוף</a></p>
    <p class="muted small" style="margin-top:16px">${I.edit} תמיד אפשר לחזור, לערוך ולהגדיל את היעד דרך "הגיוסים שלי".</p>
    <p class="center" style="margin-top:18px"><a class="btn big" href="#/c/${esc(c.slug)}">לדף הגיוס</a></p>
  </div></section>`;
}

export function editPage(c, err = '', v = c, photo = null) {
  const U = perBook(c.scheme);
  const doneB = fmtBooks(c.done_units, U);
  return `${dedBar(c)}
  <section class="sky slim"><div class="wrap"><p class="eyebrow">${I.edit} עריכת הגיוס</p><h1>${esc(c.title)}</h1></div></section>
  <section class="band lift"><div class="panel narrow">
    ${err ? `<p class="error">${esc(err)}</p>` : ''}
    <form class="form" data-action="edit:${esc(c.slug)}">
      <div class="goal-edit">
        <label>היעד: כמה ספרים שלמים?<input name="goal_books" type="number" inputmode="numeric" min="1" max="1000" required value="${esc(v.goal_books)}"></label>
        <div class="row"><span class="muted small">הגדלה מהירה:</span>
          ${[1, 5, 10, 50].map((n) => `<button type="button" class="chipbtn" data-goal-add="${n}">+${n}</button>`).join('')}</div>
        <p class="muted small">עד עכשיו נאמרו ${c.done_units < U ? `${c.done_units} ${esc(scheme(c.scheme).many)}` : `${doneB} ספרים`}, והיעד הנוכחי הוא ${c.goal_books} ספרים.</p>
      </div>
      ${detailFields(v)}
      <div class="row2"><label>תאריך יעד (לא חובה)<input name="end_date" type="date" value="${esc(v.end_date)}"></label></div>
      <label>כמה מילים (לא חובה)<textarea name="description" rows="3" maxlength="2000">${esc(v.description)}</textarea></label>
      <p class="muted small">שיטת החלוקה (${esc(scheme(c.scheme).title)}) נשארת קבועה, כי כבר חולקו לפיה חלקים.</p>
      <div class="row">
        <button class="btn gold big">שמירת השינויים</button>
        <a class="btn line" href="#/c/${esc(c.slug)}">חזרה בלי לשמור</a>
      </div>
    </form>
    <div class="photo-ed">
      <h2 class="h">תמונה (לא חובה)</h2>
      <p class="muted small">תופיע בראש דף הגיוס ובתמונת השיתוף${c.dedication_type === 'לעילוי נשמת' ? ', לצד נר זיכרון' : ''}. נשמרת מיד, בלי כפתור השמירה.</p>
      <div class="photo-row">
        <span class="photo-prev">${photo ? `<img src="${esc(photo)}" alt="">` : I.heart}</span>
        <label class="btn line sm">${photo ? 'החלפת תמונה' : 'בחירת תמונה'}<input type="file" accept="image/*" data-photo="${esc(c.slug)}" hidden></label>
        ${photo ? `<button type="button" class="linkbtn" data-photo-del="${esc(c.slug)}">הסרת התמונה</button>` : ''}
      </div>
      <p class="ph-st muted small" aria-live="polite"></p>
    </div>
  </div></section>`;
}

function campRow(c, actions) {
  const U = perBook(c.scheme); const goal = c.goal_books * U;
  const date = c.created_at?.toDate ? c.created_at.toDate().toLocaleDateString('he-IL') : '';
  return `<div class="mrow${c.hidden ? ' hidden' : ''}">
    <div class="grow">
      <div class="camp-ded">${I.heart}${esc(c.dedication_type)} ${esc(c.names)}${c.hidden ? ' <span class="tag">מוסתר</span>' : ''}</div>
      <a class="mtitle" href="#/c/${esc(c.slug)}">${esc(c.title)}</a>
      ${bar(c.done_units, c.next_unit, goal)}
      <div class="meta"><span>${c.done_units < U ? `${c.done_units} ${esc(scheme(c.scheme).many)} נאמרו · יעד ${c.goal_books} ספרים` : `${fmtBooks(c.done_units, U)} מתוך ${c.goal_books} ספרים`} · ${c.people} קוראים</span><span>${date}</span></div>
    </div>
    <div class="row macts">${actions}</div>
  </div>`;
}

export function myPage(list, u) {
  const rows = list.map((c) => campRow(c, `
      <a class="btn sm" href="#/c/${esc(c.slug)}">צפייה</a>
      <a class="btn sm gold" href="#/manage/${esc(c.slug)}">${I.people} ניהול ומעקב</a>
      <a class="btn line sm" href="#/edit/${esc(c.slug)}">${I.edit} עריכה והגדלת יעד</a>`)).join('');
  return `
  <section class="sky slim"><div class="wrap"><p class="eyebrow">${I.people} ${esc(u.displayName || u.email || '')}</p><h1>הגיוסים שלי</h1></div></section>
  <section class="band lift"><div class="panel">
    ${rows ? `<div class="mlist">${rows}</div>` : '<p class="center">עדיין לא פתחתם גיוס.</p>'}
    <div class="row center" style="margin-top:20px">
      <a class="btn gold" href="#/new">פתיחת גיוס חדש</a>
      <button class="btn line sm" data-signout>התנתקות</button>
    </div>
  </div></section>`;
}

export function adminPage(list) {
  const shown = list.filter((c) => !c.hidden).length;
  let people = 0; let done = 0; let books = 0; let ambs = 0; let reached = 0;
  for (const c of list) {
    const U = perBook(c.scheme);
    people += c.people || 0; done += c.done_units || 0; ambs += c.ambassadors_count || 0;
    books += Object.values(c.dmap || {}).filter((v) => v.length === U && !v.includes('0')).length;
    if (c.done_units >= c.goal_books * U) reached++;
  }
  const rows = list.map((c) => {
    const U = perBook(c.scheme); const p = c.goal_books ? c.done_units / (c.goal_books * U) : 0;
    return `<div class="arow" data-q="${esc(`${c.title} ${c.names} ${c.dedication_type}`.toLowerCase())}" data-t="${c.created_at?.toMillis ? c.created_at.toMillis() : 0}" data-p="${c.people || 0}" data-g="${p.toFixed(4)}">${campRow(c, `
      <a class="btn gold sm" href="#/manage/${esc(c.slug)}">${I.people} ניהול ומעקב</a>
      <a class="btn line sm" href="#/edit/${esc(c.slug)}">${I.edit} עריכה</a>
      <a class="btn line sm" href="#/share/${esc(c.slug)}">${I.share} שיתוף</a>
      <button class="btn line sm" data-hide="${esc(c.slug)}" data-v="${c.hidden ? '0' : '1'}">${c.hidden ? 'הצגה בדף הבית' : 'הסתרה מדף הבית'}</button>
      <button class="btn danger sm" data-del="${esc(c.slug)}" data-title="${esc(c.title)}">מחיקה</button>`)}</div>`;
  }).join('');
  return `
  <section class="sky slim"><div class="wrap"><p class="eyebrow">${I.star} מנהל האתר</p><h1>ניהול כל הגיוסים</h1>
    <p class="lead">גישה מלאה לכל גיוס: מעקב, עריכה, שיתוף, הסתרה ומחיקה.</p></div></section>
  <section class="band lift"><div class="panel">
    <div class="kpis">
      <div class="kpi">${I.flag}<b>${list.length}</b><span>גיוסים · ${shown} מוצגים</span></div>
      <div class="kpi">${I.people}<b>${people}</b><span>קוראים בכל הגיוסים</span></div>
      <div class="kpi gold">${I.book}<b>${done}</b><span>פרקים וחלקים נאמרו</span></div>
      <div class="kpi gold">${I.star}<b>${books}</b><span>ספרים שלמים נסגרו</span></div>
      <div class="kpi">${I.heart}<b>${ambs}</b><span>שגרירים</span></div>
      <div class="kpi">${I.flag}<b>${reached}</b><span>גיוסים שהגיעו ליעד</span></div>
    </div>
    <div class="atools">
      <input type="search" class="asearch" placeholder="חיפוש לפי שם או כותרת" aria-label="חיפוש גיוס" data-asearch>
      <div class="chips tabs">
        <button class="tab on" data-asort="t">החדשים</button>
        <button class="tab" data-asort="p">הכי הרבה קוראים</button>
        <button class="tab" data-asort="g">הכי קרובים ליעד</button>
      </div>
    </div>
    ${rows ? `<div class="mlist" id="alist">${rows}</div>` : '<p class="center">אין גיוסים.</p>'}
    <p class="muted small">מוצגים עד 300 הגיוסים האחרונים.</p>
  </div></section>`;
}

// ---------------- רשת היחידות של ספר ----------------
// מצב אמיתי של כל יחידה לפי המחזיקים: נאמר / בקריאה / פנוי (ומי מחזיק בה)
export function unitStatusFn(c, holders) {
  const U = perBook(c.scheme); const now = Date.now();
  const dstr = (b) => c.dmap?.[`b${b}`] || '';
  return (u) => {
    if (dstr(Math.floor(u / U))[u % U] === '1') return { st: 'done' };
    const h = holders.find((x) => x.ranges?.some((r) => u >= r.s && u < r.s + r.n));
    if (!h) return { st: 'free', h: OPEN };
    const s = unitState(h, u, now).s;
    return s === 'done' ? { st: 'done' } : s === 'taken' ? { st: 'taken' } : { st: 'free', h: h.id };
  };
}

function cellHtml(c, u, label, status, only, my) {
  const info = unitInfo(c.scheme, u);
  const t = esc(`${info.name} · ${info.range}`);
  const me = my?.u?.[u];
  if (me && (me[1] || status.st !== 'done')) {
    return me[1]
      ? `<span class="cell done me" title="${t} · אני קראתי">${label}</span>`
      : `<a class="cell taken me" href="#/r/${esc(me[0])}/${u}" title="${t} · אצלי, לחצו לקריאה">${label}</a>`;
  }
  if (status.st === 'free' && (!only || status.h === only)) {
    return `<button class="cell free" data-pick="${u}" data-h="${esc(status.h)}" title="${t}" aria-label="${t}: פנוי, לחצו לבחירה">${label}</button>`;
  }
  return `<span class="cell ${status.st === 'free' ? '' : status.st}" title="${t}">${label}</span>`;
}

function bookGrid(c, book, statusOf, my) {
  const U = perBook(c.scheme);
  const cells = Array.from({ length: U }, (_, k) => {
    const u = (book - 1) * U + k;
    return cellHtml(c, u, cellLabel(c.scheme, k), statusOf(u), undefined, my);
  }).join('');
  return `<div class="grid" style="--cols:${gridCols(U)}" data-u="${U}">${cells}</div>`;
}

export function pickSheet(c) {
  return `<div class="sheet" id="pick" hidden>
    <div class="sheet-box pick-box" role="dialog" aria-modal="true" aria-labelledby="pick-t">
      <div class="sheet-head"><b id="pick-t">בחירת פרק</b><button class="x" data-sheet-close aria-label="סגירה">✕</button></div>
      <p class="pick-what"></p>
      <form class="form" data-action="">
        ${nameField()}
        <input type="hidden" name="count" value="1">
        <button class="btn gold big">${I.book} זה הפרק שלי</button>
      </form>
    </div></div>`;
}

const legend = `<div class="legend"><span><i class="done"></i>נאמר</span><span><i class="taken"></i>בקריאה</span><span><i></i>פנוי</span></div><p class="pick-hint">לחצו על פרק פנוי כדי לבחור אותו</p>`;

// ---------------- סיכום קצר של החלקים: "פרקים א׳–ז׳, י׳" ----------------
export function unitsSummary(key, list) {
  const s = scheme(key); const U = s.units.length;
  const us = [...new Set(list)].sort((a, b) => a - b);
  if (!us.length) return '';
  const byBook = new Map();
  for (const u of us) {
    const b = Math.floor(u / U); const runs = byBook.get(b) || [];
    const r = runs[runs.length - 1];
    if (r && u === r[1] + 1) r[1] = u; else runs.push([u, u]);
    byBook.set(b, runs);
  }
  const lbl = (u) => hebNum((u % U) + 1);
  const one = (runs) => {
    const n = runs.reduce((t, [a, b]) => t + b - a + 1, 0);
    if (key === 'chapters' || key === 'month') {
      const body = runs.map(([a, b]) => (a === b ? lbl(a) : `${lbl(a)}–${lbl(b)}`)).join(', ');
      if (key === 'chapters') return n === 1 ? `פרק ${body}` : `פרקים ${body}`;
      return n === 1 ? `יום ${body} לחודש` : `ימים ${body} לחודש`;
    }
    return runs.map(([a, b]) => (a === b ? s.name(a % U) : `${s.name(a % U)} עד ${s.name(b % U)}`)).join(', ');
  };
  const books = [...byBook.entries()];
  return books.length === 1 && books[0][0] === 0 ? one(books[0][1])
    : books.map(([b, runs]) => `${one(runs)} (ספר מס׳ ${b + 1})`).join(' · ');
}

// ---------------- מה קראתי (מהיומן שבמכשיר) ----------------
const ANON = 'אנונימי';
export const isAnon = (n) => !n || n === ANON;
const myUnits = (my) => Object.entries(my?.u || {}).map(([u, [t, d, at]]) => ({ u: Number(u), t, d, at }));
const myLegend = (my) => (myUnits(my).length ? '<div class="legend"><span><i class="me"></i>הפרקים שלי</span></div>' : '');
function myChips(scheme_, us) {
  const done = us.filter((x) => x.d).map((x) => x.u);
  const open = us.filter((x) => !x.d).sort((a, b) => a.u - b.u)
    .map((x) => `<a class="mc" href="#/r/${esc(x.t)}/${x.u}">${esc(unitInfo(scheme_, x.u).name)} · לקריאה</a>`).join('');
  return `${done.length ? `<span class="mc ok">✓ ${esc(unitsSummary(scheme_, done))}</span>` : ''}${open}`;
}
export function myBox(c, my) {
  const us = myUnits(my);
  if (!us.length) return '';
  const done = us.filter((x) => x.d).length; const open = us.filter((x) => !x.d);
  const s = scheme(c.scheme);
  return `<div class="mybox">
    <b>${done ? `כבר קראת כאן ${done === 1 ? `${s.one} אחד` : `${done} ${s.many}`}. תזכו למצוות!` : 'החלק שלך מחכה לך'}</b>
    <div class="mcs">${myChips(c.scheme, us)}</div>
    ${open.length ? `<a class="btn sm gold" href="#/r/${esc(open[0].t)}/${open[0].u}">${I.book} להמשיך לקרוא</a>` : ''}
  </div>`;
}
export function readsPage(log) {
  const rows = Object.entries(log).filter(([, e]) => Object.keys(e.u || {}).length)
    .sort(([, a], [, b]) => (b.at || 0) - (a.at || 0)).map(([slug, e]) => {
      const us = myUnits(e); const done = us.filter((x) => x.d).length;
      const s = scheme(e.s || 'chapters');
      return `<li class="rd"><div class="rd-h"><span class="grow"><a href="#/c/${esc(slug)}"><b>${esc(e.t || slug)}</b></a><small>${esc(e.d || '')}</small></span>
        <span class="rd-n"><b>${done}</b> ${esc(done === 1 ? s.one : s.many)} נאמרו</span></div>
        <div class="mcs">${myChips(e.s || 'chapters', us)}</div></li>`;
    }).join('');
  const total = Object.values(log).reduce((n, e) => n + myUnits(e).filter((x) => x.d).length, 0);
  return `<section class="sky slim"><div class="wrap"><h1>מה קראתי</h1>
    ${total ? `<p class="lead">${total === 1 ? 'קראת חלק אחד' : `קראת ${total} חלקים`}. יישר כוח!</p>` : ''}</div></section>
  <section class="band lift"><div class="panel narrow">
    ${rows ? `<ul class="rds">${rows}</ul>` : '<p class="center muted">עדיין לא קראת כאן פרקים. כשתיקחו פרק בגיוס, הוא יופיע כאן.</p>'}
    <p class="muted small">הרשימה נשמרת רק בטלפון או במחשב הזה, בלי חשבון ובלי מייל.</p>
  </div></section>`;
}

// ---------------- מי כבר בפנים: הקוראים האחרונים ומה לקחו ----------------
const HUES = [212, 32, 152, 280, 350, 190, 45, 120];
function avatar(name) {
  if (isAnon(name) || name === 'ללא שם') return '<span class="av anon">✦</span>';
  const ch = [...name.trim()][0] || '✦';
  let h = 0; for (const x of name) h = (h * 31 + x.charCodeAt(0)) % 997;
  return `<span class="av" style="--h:${HUES[h % HUES.length]}">${esc(ch)}</span>`;
}
const agoShort = (t) => {
  if (!t) return '';
  const m = Math.max(0, Date.now() - t) / 60000;
  if (m < 2) return 'עכשיו';
  if (m < 60) return `לפני ${Math.floor(m)} דק׳`;
  const h = m / 60;
  if (h < 24) return Math.floor(h) === 1 ? 'לפני שעה' : `לפני ${Math.floor(h)} שע׳`;
  const d = Math.floor(h / 24);
  return d === 1 ? 'אתמול' : `לפני ${d} ימים`;
};
// הודעה קופצת קטנה: מי לקח חלק (רק נתונים אמיתיים, עם הזמן האמיתי)
export function popHtml({ name, what, when, via, live }) {
  const nm = isAnon(name) || name === 'ללא שם' ? 'מישהו' : name;
  return `<div class="pop${live ? ' live' : ''}" role="status">
    ${avatar(name)}
    <span class="grow"><span><b>${esc(nm)}</b> ${esc(what)}</span>
      <small>${live ? '<i></i>ממש עכשיו' : esc(agoShort(when))}${via ? ` · דרך ${esc(via)}` : ''}</small></span>
    <span class="pop-act"><a href="#take" data-scroll class="pop-go">גם אני</a><button class="x" data-pop-x aria-label="סגירה">✕</button></span>
  </div>`;
}
export function whoBlock(c, readers = [], recent = []) {
  const s = scheme(c.scheme);
  const list = readers.filter((r) => r.units.length).slice(0, 8);
  const today = readers.filter((r) => Date.now() - r.joined < 864e5).length;
  const U = s.units.length; const goal = c.goal_books * U;
  const ms = nextMilestone(c);
  const rows = whoRows(c, list);
  const more = c.people - list.length;
  const left = goal - c.done_units;
  return whoWrap(c, rows, more, left, ms, s, today, recent);
}
export function whoRows(c, list) {
  return list.map((r) => {
    const n = r.units.length;
    const st = r.done === n ? `<span class="wst ok">🏅 ${n === 1 ? 'נאמר' : 'סיים/ה הכול'}</span>`
      : r.done ? `<span class="wst">✓ ${r.done} מתוך ${n}</span>` : '<span class="wst live"><i></i>קורא/ת עכשיו</span>';
    return `<li class="who-r">${avatar(r.name)}
      <span class="grow"><span class="who-top"><b>${esc(isAnon(r.name) || r.noName ? 'אנונימי' : r.name)}</b><small>${esc(agoShort(r.joined))}</small></span>
        <span class="who-what"><span class="wch">${esc(unitsSummary(c.scheme, r.units.map((x) => x.u)))}</span>${st}</span>
        ${r.holderName ? `<small class="muted">דרך ${esc(r.holderName)}</small>` : ''}</span></li>`;
  }).join('');
}
function whoWrap(c, rows, more, left, ms, s, today, recent) {
  return `<div class="who">
    <div class="who-head"><h2 class="sec">מי כבר בפנים</h2>
      ${c.people ? `<span class="who-cnt"><b>${c.people}</b> לקחו חלק${today ? ` · <em>${today} היום</em>` : ''}</span>` : ''}</div>
    ${rows ? `<ul class="who-list">${rows}</ul>${more > 0 ? `<p class="who-more">ועוד ${more} שכבר לקחו חלק ✨</p>` : ''}`
      : recent.length ? `<ul class="who-list">${recent.map((r) => `<li class="who-r">${avatar(r.name)}<span class="grow"><b>${esc(r.name)}</b><span class="who-what"><span class="wch">${esc(amountLabel(c.scheme, r.n))}</span></span></span></li>`).join('')}</ul>`
        : '<p class="muted">עדיין אין קוראים. היו הראשונים!</p>'}
    ${left > 0 ? `<div class="who-cta"><span>${ms ? esc(ms.text) : `עוד ${left} ${esc(s.many)} עד היעד`}. הפרק הבא יכול להיות שלך!</span>
      <a class="btn gold" href="#take" data-scroll>${I.book} גם אני לוקח/ת</a></div>` : ''}
  </div>`;
}

// ---------------- דף גיוס ----------------
export function campaignPage({ c, recent, kabs = [], holders = [], base, flash, book, editable, photo, my, readers = [] }) {
  const s = scheme(c.scheme); const U = s.units.length;
  const goal = c.goal_books * U;
  const books = Math.min(c.goal_books, Math.max(1, Math.ceil(c.next_unit / U) + (c.next_unit % U === 0 ? 1 : 0)));
  const dstr = (b) => c.dmap?.[`b${b - 1}`] || '';
  const firstOpen = Array.from({ length: books }, (_, i) => i + 1).find((b) => dstr(b).length !== U || dstr(b).includes('0')) || books;
  const cur = Math.min(Math.max(1, book || firstOpen), books);
  const statusOf = unitStatusFn(c, holders);
  const link = `${base}/c/${c.slug}`;
  const ambs = Object.entries(c.hs || {}).filter(([, h]) => h.kind === 'amb')
    .sort(([, a], [, b]) => b.done - a.done || b.size - a.size);

  const ambRows = ambs.map(([id, h], i) => {
    const p = h.size ? Math.min(100, (h.done / h.size) * 100) : 0;
    const full = h.size && h.done >= h.size;
    const href = `#/c/${esc(c.slug)}/a/${esc(id)}`;
    const segN = Math.min(h.size || 1, 30); const segD = full ? segN : Math.floor((h.done / (h.size || 1)) * segN);
    const segs = Array.from({ length: segN }, (_, k) => `<i${k < segD ? ' class="on"' : ''}></i>`).join('');
    return `<div class="ambc${full ? ' full' : ''}${i >= 6 ? ' more' : ''}">
      <a class="ambc-h" href="${href}"><span class="ambc-ring" style="--p:${p}">${avatar(h.name)}${full ? '<span class="medal" title="השלים/ה את החלק">🏅</span>' : ''}</span>
        <span class="grow"><b>${esc(h.name)}</b>
          <small>${h.done} מתוך ${h.size} ${esc(s.many)} נאמרו · ${h.people ? (h.people === 1 ? 'קורא אחד' : `${h.people} קוראים`) : 'עוד אין קוראים'}</small></span>
        <span class="ambc-pc">${full ? '✓' : `${Math.floor(p)}%`}</span></a>
      <div class="ambc-seg" aria-hidden="true">${segs}</div>
      ${full ? '<p class="ambc-ok">🏅 השלים/ה את כל החלק. יישר כוח!</p>' : `<a class="ambc-go" href="${href}">${I.book} לקחת פרק מהחלק של ${esc(h.name)}</a>`}
    </div>`;
  }).join('');
  const ambMore = ambs.length > 6 ? `<button class="btn line wide" data-amball>להציג את כל ${ambs.length} השגרירים</button>` : '';
  const ambJoin = `<a class="ambc-new" href="#amb-form" data-scroll>${I.people}<span><b>יש לכם חברים שיצטרפו?</b><small>קחו חלק מהגיוס על שמכם, שלחו להם את הקישור, וכל פרק שהם אומרים נספר אצלכם</small></span></a>`;


  const ambOpts = ambOptions(c);

  return `${dedBar(c)}
  ${flash ? `<p class="flash">${esc(flash)}</p>` : ''}
  <section class="sky">
    <div class="wrap hero">
      <div>
        ${editable ? `<a class="owner" href="#/edit/${esc(c.slug)}">${I.edit} עריכת הגיוס</a>` : ''}
        ${editable ? `<a class="owner" href="#/manage/${esc(c.slug)}">${I.people} ניהול ומעקב</a>` : ''}
        ${editable ? `<a class="owner" href="#/share/${esc(c.slug)}">${I.share} תמונה וקוד לשיתוף</a>` : ''}
        ${editable && c.done_units >= goal ? `<a class="reached" href="#/edit/${esc(c.slug)}">${I.star} היעד הושג! להגדלת היעד</a>` : ''}
        ${memorial(c, photo)}
        <h1>${esc(c.title)}</h1>
        ${c.description ? `<p class="lead">${esc(c.description).replace(/\n/g, '<br>')}</p>` : ''}
        ${progressBlock(c, recent)}
        ${myBox(c, my)}
        <div class="nums">
          <div class="stat">${I.people}<b>${c.people}</b><span>קוראים</span></div>
          <div class="stat">${I.star}<b>${c.ambassadors_count}</b><span>שגרירים</span></div>
          <div class="stat">${I.book}<b>${c.done_units}</b><span>${s.many} נאמרו</span></div>
          ${daysLeft(c)}
        </div>
        <div class="row cta">
          <a class="btn gold big" href="#take" data-scroll>${I.book} לקחת פרק</a>
          <a class="btn glass" href="#amb-form" data-scroll>להיות שגריר</a>
        </div>
      </div>
      <div class="arch">
        <div class="crown">
          ${cur > 1 ? `<a class="nav" href="#/c/${esc(c.slug)}/b/${cur - 1}" aria-label="הספר הקודם">›</a>` : '<span class="nav"></span>'}
          <span>ספר מס׳ ${cur}${books > 1 ? ` מתוך ${books}` : ''}</span>
          ${cur < books ? `<a class="nav" href="#/c/${esc(c.slug)}/b/${cur + 1}" aria-label="הספר הבא">‹</a>` : '<span class="nav"></span>'}
        </div>
        ${bookGrid(c, cur, statusOf, my)}
        ${myLegend(my)}${legend}
      </div>
    </div>
  </section>

  <section class="band tint">
    <div class="wrap two">
      <div class="card" id="take">
        <span class="sic">${I.book}</span>
        <h2>לקחת חלק בעצמי</h2>
        <p class="muted">מקבלים את החלק הפנוי הבא וקוראים אותו כאן באתר.</p>
        ${takeForm(`take:${c.slug}:${OPEN}`, s, U)}
      </div>
      <div class="card" id="amb-form">
        <span class="sic gold">${I.people}</span>
        <h2>להיות שגריר</h2>
        <p class="muted">לוקחים חלק מהגיוס ומקבלים דף וקישור משלכם. החברים שלכם לוקחים ממנו, ומה שלא נלקח נשאר עליכם.</p>
        <form class="form" data-action="amb:${esc(c.slug)}">
          <label>שם השגריר/ה<input name="name" required maxlength="80" placeholder="למשל: משפחת כהן"></label>
          <label>כמה לוקחים?<select name="amount">${ambOpts}<option value="other">מספר אחר…</option></select></label>
          <label class="other-amt">כמה ${esc(s.many)}? (עד ${U * MAX_AMB_BOOKS})<input name="amount_other" type="number" inputmode="numeric" min="1" max="${U * MAX_AMB_BOOKS}" placeholder="למשל 12"></label>
          <label>הודעה לחברים (לא חובה)<input name="message" maxlength="300" placeholder="חברים, בואו נשלים יחד"></label>
          <button class="btn gold">יצירת דף שגריר</button>
        </form>
      </div>
    </div>
  </section>

  <section class="band">
    <div class="wrap two">
      <div>
        <h2 class="sec">השגרירים</h2>
        ${ambRows ? `<div class="ambcs">${ambRows}</div>${ambMore}` : '<p class="muted">עדיין אין שגרירים. היו הראשונים.</p>'}
        ${ambJoin}
      </div>
      <div>
        ${whoBlock(c, readers, recent)}
        <h2 class="sec" style="margin-top:28px">${I.share} שיתוף הגיוס</h2>
        ${shareBox(link, `${c.dedication_type} ${c.names} – ${c.title}. הצטרפו לגיוס תהילים:`)}
        <p><a class="linkbtn" href="#/share/${esc(c.slug)}">${I.share} תמונה לשיתוף וקוד סריקה להדפסה</a></p>
      </div>
    </div>
  </section>
  ${kabbalaWall(c, kabs, editable)}
  ${stickyCta()}${pickSheet(c)}`;
}

// ---------------- קבלות טובות ----------------
export function kabbalaBox(slug, seed, name = '') {
  return `<form class="kabbala form" data-action="kab:${esc(slug)}" data-kseed="${seed}">
      <h3>${I.heart} קבלה טובה</h3>
      <p class="muted small center">מוסיפים זכות: מקבלים על עצמנו דבר טוב אחד קטן. אפשר לבחור הצעה או לכתוב משהו משלכם.</p>
      <textarea name="text" rows="2" maxlength="200" required class="k-text">${esc(kabbalaFor(seed))}</textarea>
      <div class="row center"><button type="button" class="btn line sm" data-knext>הצעה אחרת</button><button type="button" class="btn line sm" data-kown>לכתוב משהו משלי</button></div>
      <label class="nm">השם שלי<input name="name" data-me maxlength="80" value="${esc(isAnon(name) ? '' : name)}" placeholder="השם שיופיע ליד הקבלה"></label>
      <label class="check"><input type="checkbox" name="anon" data-me> להישאר אנונימי</label>
      <button class="btn gold">אני מקבל/ת על עצמי</button>
    </form>`;
}

export function kabbalaWall(c, kabs, canDel) {
  const rows = kabs.map((k) => `<li><span class="kq">״${esc(k.text)}״</span>
      <small>${k.name ? esc(k.name) : 'אנונימי'}</small>
      ${canDel ? `<button class="linkbtn del" data-kdel="${esc(k.id)}" aria-label="מחיקה">מחיקה</button>` : ''}</li>`).join('');
  return `<section class="band tint" id="kabbalot">
    <div class="wrap two">
      <div>
        <h2 class="sec">${I.heart} קבלות טובות</h2>
        <p class="muted">משתתפי הגיוס מקבלים על עצמם דבר טוב קטן, כזכות ${esc(c.dedication_type)} ${esc(c.names)}.</p>
        ${rows ? `<ul class="kwall">${rows}</ul>` : '<p class="muted">עדיין אין קבלות. היו הראשונים.</p>'}
        ${kabs.length >= 8 && kabs.length < 40 ? '<p class="center"><button class="btn line sm" data-kmore>להציג עוד קבלות</button></p>' : ''}
      </div>
      <div class="card">${kabbalaBox(c.slug, Date.now() % 997)}</div>
    </div>
  </section>`;
}

const nameField = () => `<label class="nm">השם שלי<input name="name" data-me maxlength="80" autocomplete="name" placeholder="יוצג ברשימת המצטרפים"></label>
    <label class="check"><input type="checkbox" name="anon" data-me> בעילום שם (השם לא יוצג)</label>`;
// יום שלם מחלוקת ימי השבוע (רק בגיוס הכללי לפי פרקים)
function dayPick() {
  const today = new Date().getDay() + 1;
  const chips = DAYS.map(({ d, name, chs }) => `<label class="chip day"><input type="radio" name="day" value="${d}" ${d === today ? 'checked' : ''}>
      <span><b>${esc(name)}${d === today ? ' <i>היום</i>' : ''}</b><small>פרקים ${hebNum(chs[0])}–${hebNum(chs[chs.length - 1])}</small></span></label>`).join('');
  return `<div class="day-n"><p>איזה יום? (החלוקה לימי השבוע)</p><div class="days">${chips}</div>
    <small class="muted">אם היום הזה כבר נלקח, תקבלו אותו מהספר הבא.</small></div>`;
}
// מדליונים של כמויות עם משמעות (בגיוס לפי פרקים)
const MEDALLIONS = [
  { n: 1, big: '1', lbl: 'פרק אחד', sub: 'כל פרק נספר' },
  { n: 10, big: '10', lbl: '10 פרקים', sub: 'כנגד עשרה לשונות שבח' },
  { n: 18, big: 'חי', lbl: '18 פרקים', sub: 'חי פרקים, לחיים' },
  { n: 36, big: 'ל״ו', lbl: '36 פרקים', sub: 'כנגד ל״ו צדיקים' },
];
function medallions(max, dayOk) {
  const ms = MEDALLIONS.filter((m) => m.n <= max);
  const tile = (val, big, lbl, sub, on) => `<label class="mdl"><input type="radio" name="count" value="${val}" ${on ? 'checked' : ''}>
      <span class="mdl-c"><b>${big}</b></span><span class="mdl-l">${lbl}</span><small>${sub}</small></label>`;
  return `<div class="mdls">${ms.map((m, i) => tile(m.n, m.big, m.lbl, m.sub, i === 0)).join('')}
    ${dayOk ? tile('day', 'יום', 'יום שלם', 'לפי ימי השבוע') : ''}
    ${max > 1 ? tile('other', '…', 'מספר אחר', `עד ${max} פרקים`, !ms.length) : ''}</div>`;
}
function takeForm(action, s, max) {
  const dayOk = s.key === 'chapters' && action.endsWith(`:${OPEN}`);
  if (s.key === 'chapters') {
    return `<form class="form" data-action="${esc(action)}">
    ${nameField()}
    <fieldset><legend>כמה פרקים תיקחו?</legend>${medallions(max, dayOk)}
      ${max > 1 ? `<label class="other-n">כמה פרקים? (עד ${max})<input name="count_other" type="number" inputmode="numeric" min="1" max="${max}" placeholder="למשל 7"></label>` : ''}
      ${dayOk ? dayPick() : ''}
    </fieldset>
    <button class="btn">קבלת החלק שלי</button>
  </form>`;
  }
  const counts = s.readerCounts.filter((n) => n <= max);
  const chips = counts.map((n, i) =>
    `<label class="chip"><input type="radio" name="count" value="${n}" ${i === 0 ? 'checked' : ''}><span>${n === 1 ? `${s.one} אחד` : `${n} ${s.many}`}</span></label>`).join('');
  return `<form class="form" data-action="${esc(action)}">
    ${nameField()}
    <fieldset><legend>כמה?</legend><div class="chips">${chips}
      ${max > 1 ? `<label class="chip"><input type="radio" name="count" value="other" ${counts.length ? '' : 'checked'}><span>מספר אחר</span></label>` : ''}
      ${dayOk ? '<label class="chip"><input type="radio" name="count" value="day"><span>יום שלם מהשבוע</span></label>' : ''}</div>
      ${max > 1 ? `<label class="other-n">כמה ${esc(s.many)}? (עד ${max})<input name="count_other" type="number" inputmode="numeric" min="1" max="${max}" placeholder="למשל 7"></label>` : ''}
      ${dayOk ? dayPick() : ''}
    </fieldset>
    <button class="btn">קבלת החלק שלי</button>
  </form>`;
}

// ---------------- דף שגריר ----------------
export function holderPage({ c, h, base, flash, supporters = [], mine, my }) {
  const s = scheme(c.scheme); const U = s.units.length;
  const now = Date.now();
  const units = [...holderUnits(h)];
  const st = Object.fromEntries(units.map((u) => [u, unitState(h, u, now).s]));
  const done = units.filter((u) => st[u] === 'done').length;
  const taken = units.filter((u) => st[u] === 'taken').length;
  const free = units.length - done - taken;
  const size = units.length;
  const link = `${base}/c/${c.slug}/a/${h.id}`;
  const amb = h.kind === 'amb';
  const r = size ? (done / size) * 100 : 0;
  const fc = forecast(c, h, done, taken, free, supporters);

  const byBook = {};
  for (const u of units) (byBook[Math.floor(u / U) + 1] ||= []).push(u);
  const grids = Object.entries(byBook).map(([b, us]) => `
    <div class="mini">
      <div class="mini-t">ספר מס׳ ${b}</div>
      <div class="grid small" style="--cols:${Math.min(gridCols(U), us.length)}">${us.map((u) => {
        const k = u % U;
        const status = st[u] === 'done' ? { st: 'done' } : st[u] === 'taken' ? { st: 'taken' } : { st: 'free', h: h.id };
        return cellHtml(c, u, c.scheme === 'chapters' ? hebNum(k + 1).replace(/["']/g, '') : cellLabel(c.scheme, k), status, undefined, my);
      }).join('')}</div>
    </div>`).join('');

  const goalAll = c.goal_books * U;

  const supRows = whoRows(c, supporters.slice(0, 40).map((x) => ({ ...x, holderName: null })));
  const stick = `<div class="amb-stick" aria-hidden="true">
    <span class="ambc-ring" style="--p:${r}">${avatar(h.name)}</span>
    <span class="grow"><b>${esc(h.name)}</b><span class="st-bar"><i style="width:${r}%"></i></span>
      <small>${done} מתוך ${size} ${esc(s.many)} נאמרו · ${h.people} הצטרפו</small></span>
    <span class="st-pc">${Math.floor(r)}%</span>
    ${free > 0 ? `<a class="btn gold sm" href="#take" data-scroll tabindex="-1">לקחת</a>` : ''}
  </div>`;
  return `${dedBar(c)}${amb ? stick : ''}
  ${flash ? `<p class="flash">${esc(flash)}</p>` : ''}
  <section class="sky">
    <div class="wrap hero">
      <div>
        <p class="kicker"><a href="#/c/${esc(c.slug)}">${esc(c.title)}</a></p>
        <div class="amb-head">
          <span class="amb-av" aria-hidden="true">${esc([...h.name][0] || '·')}</span>
          <div><span class="amb-role">${amb ? `${I.star} שגריר/ה בגיוס` : 'המאגר הכללי'}</span><h1>${esc(h.name)}</h1></div>
        </div>
        ${h.message ? `<p class="amb-msg">״${esc(h.message)}״</p>` : ''}
        <div class="prog" data-prog>
          ${ring(r)}
          <div class="prog-t">
            <p class="enc">${esc(ambEncourage(r, done, taken))}</p>
            <p class="prog-n"><b>${done}</b> מתוך <b>${size}</b> ${esc(s.many)} נאמרו${amb && goalAll ? ` · ${Math.round((size / goalAll) * 100) || '<1'}% מהיעד של כל הגיוס` : ''}</p>
            ${free ? `<p class="ms">${I.flag} עוד ${free === 1 ? `${s.one} אחד פנוי` : `${free} ${s.many} פנויים`}${fc.readers ? ` · בערך ${fc.readers} קוראים נוספים יסגרו את החלק` : ''}</p>` : ''}
            <p class="cd${fc.warn ? ' urgent' : ''}">${I.clock}<span>${fc.html}</span></p>
          </div>
        </div>
        <div class="nums">
          <div class="stat">${I.people}<b>${h.people}</b><span>הצטרפו דרך ${amb ? 'השגריר' : 'הגיוס'}</span></div>
          <div class="stat">${I.book}<b>${taken}</b><span>בקריאה עכשיו</span></div>
          <div class="stat">${I.star}<b>${free}</b><span>עוד פנויים</span></div>
        </div>
        ${free > 0 ? `<div class="row cta"><a class="btn gold big" href="#take" data-scroll>${I.book} לקחת פרק מ${esc(h.name)}</a></div>`
          : mine && amb ? `<div class="row cta"><a class="btn gold big" href="#grow" data-scroll>${I.star} להגדיל את החלק שלי</a></div>` : ''}
      </div>
      <div class="arch">
        <div class="crown"><span class="nav"></span><span>החלק של ${esc(h.name)}</span><span class="nav"></span></div>
        <div class="minis">${grids}</div>
        ${legend}
      </div>
    </div>
  </section>
  ${mine && amb ? `<section class="band"><div class="wrap"><div class="mine-amb">
    ${free === 0 ? growBox(c, h, { free, done, size }) : ''}
    <h2 class="h">${I.heart} זה הדף שלך</h2>
    <p>שלחו את הקישור לחברים ולקבוצות. כל מי שנכנס דרכו לוקח מהחלק שלך, ויופיע כאן ברשימת המצטרפים.</p>
    ${shareBox(link, `${c.dedication_type} ${c.names}. לקחתי על עצמי ${amountLabel(c.scheme, size)} תהילים, עזרו לי להשלים:`)}
    ${free > 0 ? `<details class="grow-more"><summary>${I.star} להגדיל את החלק שלי</summary>${growBox(c, h, { free, done, size })}</details>` : ''}
  </div></div></section>` : ''}
  <section class="band"><div class="wrap"><div class="who amb-sups">
    <div class="who-head"><h2 class="sec">${I.people} הצטרפו דרך ${esc(h.name)}</h2>
      ${supporters.length ? `<span class="who-cnt"><b>${supporters.length}</b> קוראים · <em>${done} ${esc(s.many)} נאמרו</em></span>` : ''}</div>
    ${supRows ? `<ul class="who-list">${supRows}</ul>${supporters.length > 40 ? `<p class="who-more">ועוד ${supporters.length - 40} ✨</p>` : ''}`
      : `<p class="muted">עדיין אף אחד. ${free > 0 ? 'היו הראשונים לקחת פרק מהחלק הזה!' : ''}</p>`}
  </div></div></section>
  <section class="band tint">
    <div class="wrap two">
      <div class="card" id="take">
        <span class="sic">${I.book}</span>
        <h2>לקחת חלק מ${esc(h.name)}</h2>
        ${free > 0 ? takeForm(`take:${c.slug}:${h.id}`, s, Math.min(free, U))
          : `<p>כל החלק של ${esc(h.name)} כבר חולק. אפשר <a href="#/c/${esc(c.slug)}">לקחת חלק מהגיוס הכללי</a>.</p>`}
      </div>
      ${mine && amb ? '' : `<div class="card">
        <span class="sic gold">${I.share}</span>
        <h2>שיתוף הדף</h2>
        <p class="muted">כל מי שייכנס מהקישור הזה ייקח מהחלק של ${esc(h.name)}.</p>
        ${shareBox(link, `${c.dedication_type} ${c.names}. קחו חלק בתהילים מהחלק של ${h.name}:`)}
      </div>`}
    </div>
  </section>${free > 0 ? stickyCta() : ''}${pickSheet(c)}`;
}

const agoTxt = (t) => {
  if (!t) return '';
  const m = Math.max(0, Date.now() - t) / 60000;
  if (m < 2) return 'עכשיו';
  if (m < 60) return `לפני ${Math.floor(m)} דקות`;
  const hh = m / 60;
  if (hh < 24) return Math.floor(hh) === 1 ? 'לפני שעה' : `לפני ${Math.floor(hh)} שעות`;
  const d = Math.floor(hh / 24);
  return d === 1 ? 'אתמול' : `לפני ${d} ימים`;
};

function ambEncourage(r, done, taken) {
  if (r >= 100) return 'החלק הושלם! תזכו למצוות 🙏';
  if (done === 0) return taken ? 'הקוראים כבר באמצע, עוד רגע זה מתחיל לזוז' : 'בואו נפתח! מי ראשון?';
  if (r < 25) return 'יצאנו לדרך! כל פרק מקרב';
  if (r < 50) return 'צוברים תאוצה 💪';
  if (r < 75) return 'עברנו את החצי!';
  if (r < 90) return 'כמעט שם!';
  return 'ממש לפני הסוף! מי סוגר?';
}

// הצפי: בקצב הנוכחי מתי החלק ייסגר, ומה צריך כדי להספיק עד תאריך היעד
function forecast(c, h, done, taken, free, supporters) {
  const s = scheme(c.scheme);
  const size = done + taken + free;
  const remain = size - done;
  const per = supporters.length ? Math.max(1, Math.round(supporters.reduce((a, x) => a + x.units.length, 0) / supporters.length)) : (s.readerCounts?.[1] || 3);
  const readers = free ? Math.ceil(free / per) : 0;
  if (!remain) return { html: '<b>החלק הושלם</b> · תודה לכל הקוראים', readers: 0 };
  const day = 86400000;
  const start = h.created_at?.toMillis ? h.created_at.toMillis() : Date.now();
  const days = Math.max(1, (Date.now() - start) / day); // לפחות יום, כדי שהצפי לא יקפוץ בשעות הראשונות
  const cd = countdown(c);
  const endLeft = cd && !cd.ended ? Math.max(1, Math.ceil((new Date(`${c.end_date}T23:59:59`) - Date.now()) / day)) : 0;
  const need = endLeft ? Math.ceil(remain / endLeft) : 0;
  const needTxt = need ? `כדי להספיק עד תאריך היעד: כ־${need === 1 ? `${s.one} אחד` : `${need} ${s.many}`} ביום` : '';
  if (!done) return { html: `<b>הצפי יופיע אחרי ה${s.one} הראשון שיסומן</b>${needTxt ? ` · ${esc(needTxt)}` : ''}`, readers, warn: false };
  const rate = done / days;
  const eta = Date.now() + (remain / rate) * day;
  const etaTxt = (remain / rate) < 1 ? 'עוד היום' : (remain / rate) < 2 ? 'מחר' : new Date(eta).toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'numeric' });
  const rateTxt = rate >= 1 ? `כ־${Math.round(rate)} ${s.many} ביום` : `כ־${Math.max(1, Math.round(rate * 7))} ${s.many} בשבוע`;
  if (endLeft) {
    const ok = eta <= new Date(`${c.end_date}T23:59:59`).getTime();
    return { html: `<b>בקצב הנוכחי (${esc(rateTxt)}) החלק ייסגר ${(remain / rate) < 2 ? '' : 'ב'}${esc(etaTxt)}</b> · ${ok ? '✓ לפני תאריך היעד' : esc(needTxt)}`, readers, warn: !ok };
  }
  return { html: `<b>בקצב הנוכחי (${esc(rateTxt)}) החלק ייסגר ${(remain / rate) < 2 ? '' : 'ב'}${esc(etaTxt)}</b>${(remain / rate) > 30 ? ' · עוד קצת קוראים יקצרו את הדרך' : ''}`, readers };
}

// ---------------- העמוד האישי ----------------
export function minePage({ token, name, c, holder, units }, base) {
  const link = `${base}/t/${token}`;
  const rows = units.map(({ u, s, exp }) => {
    const info = unitInfo(c.scheme, u);
    const status = {
      done: '<span class="ok">✓ נאמר</span>',
      mine: `<span class="acts"><a class="btn sm" href="#/r/${esc(token)}/${u}">לקריאה</a><button class="btn sm gold" data-mdone="${u}">קראתי ✓</button></span><button class="linkbtn" data-swap="${u}">החלפה לחלק אחר</button>`,
      reclaim: `<span class="acts"><a class="btn sm line" href="#/r/${esc(token)}/${u}">לקריאה</a><button class="btn sm gold" data-mdone="${u}">קראתי ✓</button></span><small class="muted">עברו 24 שעות, אבל עדיין אפשר לקרוא ולסמן</small>`,
      released: '<small class="muted">עברו 24 שעות והחלק עבר לקורא אחר</small>',
    }[s];
    const tl = s === 'mine' && exp ? `<small class="tl${exp - Date.now() < 6 * 3600000 ? ' warn' : ''}">${I.clock} ${esc(timeLeft(exp))} לסמן</small>` : '';
    return `<li class="${s}"><span class="grow"><b>${esc(info.name)}</b><small>${info.name !== info.range ? `${esc(info.range)} · ` : ''}ספר מס׳ ${info.book}</small>${tl}</span><span class="st">${status}</span></li>`;
  }).join('');
  const left = units.filter((x) => x.s === 'mine' || x.s === 'reclaim').length;
  const doneN = units.filter((x) => x.s === 'done').length;
  return `${dedBar(c)}
  <section class="sky slim"><div class="wrap">
    <p class="kicker"><a href="#/c/${esc(c.slug)}">${esc(c.title)}</a>${holder.kind === 'amb' ? ` · דרך ${esc(holder.name)}` : ''}</p>
    <h1>${isAnon(name) ? 'תודה שהצטרפת' : `${esc(name)}, תודה שהצטרפת`}</h1></div></section>
  <section class="band lift"><div class="panel narrow">
    <div class="me-prog">
      <p class="me-what">${units.length === 1 ? 'החלק שלך' : 'החלקים שלך'}: <b>${esc(unitsSummary(c.scheme, units.map((x) => x.u)))}</b></p>
      <div class="me-top"><b>${doneN} מתוך ${units.length}</b><span>${left ? (doneN ? 'כל הכבוד, ממשיכים!' : 'בהצלחה! החלק הראשון מחכה לך') : 'סיימת הכול. תזכו למצוות! 🙏'}</span></div>
      <div class="me-steps">${units.map((x) => `<i class="${x.s === 'done' ? 'on' : ''}"></i>`).join('')}</div>
    </div>
    ${left ? (() => { const nx = units.find((x) => x.s === 'mine' || x.s === 'reclaim'); return `<a class="btn gold big wide" href="#/r/${esc(token)}/${nx.u}">${I.book} ${doneN ? 'להמשיך לחלק הבא' : 'להתחיל לקרוא'}</a>`; })() : `<a class="btn line wide" href="#/c/${esc(c.slug)}">לקחת עוד פרק בגיוס</a>`}
    ${left ? `<div class="frombook"><p>קוראים מספר תהילים משלכם? אפשר לסמן כאן בלי להיכנס לקריאה.</p>
      <button class="btn line wide" data-mdone="all" data-n="${left}">${I.book} ${left === 1 ? 'קראתי מהספר ✓' : `קראתי מהספר את כל ה־${left} ✓`}</button></div>` : ''}
    ${calRemind(units, c, link)}
    <ul class="units">${rows}</ul>
    <p class="muted small">חלק שלא סומן תוך 24 שעות חוזר למאגר, כדי שהספר ייסגר.</p>
    <div class="linkbox small">שמרו את הקישור לעמוד הזה: <code>${esc(link)}</code> <button class="btn line sm" data-copy="${esc(link)}">העתקה</button></div>
  </div></section>`;
}

// ---------------- עמוד הקריאה ----------------
export function readPage({ cm, u, text, fs }) {
  const { c } = cm;
  const info = unitInfo(c.scheme, u);
  const me = cm.units.find((x) => x.u === u);
  const multi = info.parts.length > 1;
  const body = info.parts.map((p) => {
    const verses = text[p.ch - 1];
    const from = p.from || 1; const to = p.to || verses.length;
    const vs = verses.slice(from - 1, to).map((v, i) =>
      `<span class="v"><sup>${hebNum(from + i).replace(/["']/g, '')}</sup>${esc(v)
        .replace(/\u0001(.*?)\u0002/g, '<span class="kt" title="כתיב">($1)</span>')}</span>`).join(' ');
    return `${multi || p.from ? `<h3 class="ch">פרק ${hebNum(p.ch)}${p.from ? ` · פסוקים ${hebNum(from)}–${hebNum(to)}` : ''}</h3>` : ''}<p class="text">${vs}</p>`;
  }).join('');
  const others = cm.units.filter((x) => x.u !== u && (x.s === 'mine' || x.s === 'reclaim'));
  const doneBtn = me && me.s === 'done'
    ? '<p class="ok center">✓ החלק הזה כבר סומן כנאמר</p>'
    : me && me.s === 'released' ? '<p class="muted center">החלק הזה עבר לקורא אחר. אפשר לקרוא, אבל לא לסמן.</p>'
      : `<button class="btn big" data-done="${u}">סיימתי ✓</button>
         <p><button class="linkbtn" data-swap="${u}">להחליף לחלק אחר</button></p>`;
  const kab = me && me.s !== 'released' ? kabbalaBox(c.slug, u, cm.name) : '';
  const sheet = `<div class="sheet" id="sheet" hidden data-parts='${esc(JSON.stringify(info.parts.map((p) => ({ ch: p.ch, from: p.from || 0, to: p.to || 0 }))))}'>
    <div class="sheet-box" role="dialog" aria-modal="true" aria-label="פרשנים">
      <div class="sheet-head"><b>פרשנים</b><button class="x" data-sheet-close aria-label="סגירה">✕</button></div>
      <div class="chips tabs">${COMMENTATORS.map((m, i) => `<button class="tab${i ? '' : ' on'}" data-cm="${m.key}">${esc(m.name)}</button>`).join('')}</div>
      ${info.parts.length > 1 ? `<div class="chips tabs ch-tabs">${info.parts.map((p, i) => `<button class="tab${i ? '' : ' on'}" data-cch="${p.ch}">פרק ${hebNum(p.ch)}</button>`).join('')}</div>` : ''}
      <div class="sheet-body" id="sheet-body"></div>
      <p class="attrib">הפירושים מתוך <a href="https://www.sefaria.org" target="_blank" rel="noopener">ספריא</a> (נחלת הכלל / CC0).</p>
    </div></div>`;
  return `${dedBar(c)}
  <section class="band reader"><article class="page" style="--fs:${fs}px">
    <header class="center">
      <div class="muted">${info.name !== info.range ? `${esc(info.name)} · ` : ''}ספר מס׳ ${info.book}</div>
      <h1 class="t">${esc(info.range)}</h1>
      <div class="tools"><button data-fs="-2" aria-label="הקטנת הגופן">א-</button><button data-fs="2" aria-label="הגדלת הגופן">א+</button>
        <button class="comm-btn" data-comm>${I.book} פרשנים</button></div>
    </header>
    <div class="yr">יהי רצון שאמירת התהילים תעמוד ${esc(c.dedication_type)} ${esc(c.names)}</div>
    ${body}
    <div class="center done-row">${doneBtn}${kab}
      <div class="row center" style="margin-top:14px">
        ${others.length ? `<a class="btn line sm" href="#/r/${esc(cm.token)}/${others[0].u}">לחלק הבא שלי</a>` : ''}
        <a class="btn line sm" href="#/t/${esc(cm.token)}">לכל החלקים שלי</a>
        <a class="btn line sm" href="#/c/${esc(c.slug)}">לדף הגיוס</a>
      </div>
    </div>
    <p class="attrib">נוסח: Original work of the Open Scriptures Hebrew Bible available at
      <a href="https://github.com/openscriptures/morphhb" target="_blank" rel="noopener">github.com/openscriptures/morphhb</a>
      (על בסיס כתב יד לנינגרד, CC BY 4.0). הוסרו טעמי המקרא; הקרי בגוף הטקסט והכתיב בסוגריים.</p>
  </article></section>${sheet}`;
}

export const notFound = () => `<section class="band"><div class="panel narrow center"><h1 class="t">העמוד לא נמצא</h1><p><a class="btn" href="#/">לדף הבית</a></p></div></section>`;
export const loading = () => `<div class="loading skel" aria-label="טוען">
  <div class="sk-ded"></div>
  <div class="sk-sky"><i class="sk-l w60"></i><i class="sk-l w40"></i><i class="sk-ring"></i></div>
  <div class="sk-card"><i class="sk-l w80"></i><i class="sk-l w50"></i><i class="sk-l w70"></i></div>
</div>`;
export const errorPage = (msg) => `<section class="band"><div class="panel narrow center"><h1 class="t">משהו השתבש</h1><p>${esc(msg)}</p><p><a class="btn" href="#/">לדף הבית</a></p></div></section>`;

export { MAX_AMB_BOOKS };

function ambOptions(c) {
  const s = scheme(c.scheme); const U = s.units.length;
  return [
    ...[1, 2, 3, 5, 10].map((b) => `<option value="b${b}">${b === 1 ? 'ספר שלם' : `${b} ספרים שלמים`}</option>`),
    ...s.ambUnitCounts.filter((n) => n < U).map((n) => `<option value="u${n}">${amountLabel(c.scheme, n)}</option>`),
  ].join('');
}

// השגריר מגדיל את החלק שלו
function growBox(c, h, { free, done, size }) {
  const s = scheme(c.scheme); const U = s.units.length;
  const full = free === 0;
  const title = done >= size ? 'החלק שלך הושלם! 🎉 ממשיכים?' : full ? 'כל החלק שלך כבר חולק! 🎉' : 'רוצים לקחת עוד?';
  const text = done >= size ? 'כל הכבוד! אפשר לקחת עוד ספר ולהמשיך עם אותו דף ואותו קישור.'
    : full ? 'כל הפרקים שלך כבר אצל קוראים. אפשר להגדיל את החלק ולהמשיך לשתף את אותו הקישור.'
      : 'אפשר להגדיל את החלק שלך בכל רגע. הקישור והדף נשארים אותו דבר.';
  return `<div class="grow-box${full ? ' hot' : ''}" id="grow">
    <h3>${I.star} ${title}</h3>
    <p>${text}</p>
    <form class="form" data-action="grow:${esc(c.slug)}:${esc(h.id)}">
      <label>כמה להוסיף?<select name="amount">${ambOptions(c)}<option value="other">מספר אחר…</option></select></label>
      <label class="other-amt">כמה ${esc(s.many)}? (עד ${U * MAX_AMB_BOOKS})<input name="amount_other" type="number" inputmode="numeric" min="1" max="${U * MAX_AMB_BOOKS}" placeholder="למשל 20"></label>
      <button class="btn gold">${I.star} להגדיל את החלק שלי</button>
    </form>
  </div>`;
}

// ---------------- נר ותמונה ----------------
function memorial(c, photo) {
  const ner = c.dedication_type === 'לעילוי נשמת';
  if (!photo && !ner) return '';
  return `<div class="memo">${photo ? `<img class="memo-img" src="${esc(photo)}" alt="${esc(c.names)}">` : ''}${ner ? `<span class="memo-ner">${NER}<small>נר זיכרון</small></span>` : ''}</div>`;
}

// ---------------- תזכורת ביומן ----------------
function calRemind(units, c, link) {
  const open = units.filter((x) => x.s === 'mine' && x.exp);
  if (!open.length) return '';
  const exp = Math.min(...open.map((x) => x.exp));
  let at = exp - 3 * 3600000;
  if (at < Date.now() + 20 * 60000) at = Date.now() + 20 * 60000;
  const f = (t) => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const url = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(`לסיים תהילים: ${c.title}`)}&dates=${f(at)}/${f(at + 15 * 60000)}&details=${encodeURIComponent(`${c.dedication_type} ${c.names}\nהחלקים שלי: ${link}`)}`;
  return `<p class="cal"><a class="btn line sm" target="_blank" rel="noopener" href="${esc(url)}">${I.clock} תזכורת ביומן</a><small class="muted">${esc(timeLeft(exp))} עד שהחלק חוזר למאגר</small></p>`;
}

// ---------------- ערכת שיתוף: תמונה וקוד סריקה ----------------
export function sharePage(c, base) {
  const link = `${base}/c/${c.slug}`;
  return `${dedBar(c)}
  <section class="sky slim"><div class="wrap"><p class="eyebrow">${I.share} ערכת שיתוף</p><h1>שיתוף הגיוס</h1>
    <p class="lead">תמונה מוכנה לוואטסאפ ומודעה עם קוד סריקה לתלייה.</p></div></section>
  <section class="band lift"><div class="panel narrow">
    <h2 class="h">תמונה לשיתוף</h2>
    <p class="muted">ההקדשה, ההתקדמות וקוד סריקה בתמונה אחת. מתאימה לקבוצות ולסטטוס.</p>
    <div class="shimg"><canvas id="shcv" width="1080" height="1350" aria-label="תמונת השיתוף"></canvas></div>
    <div class="row center-row">
      <button class="btn gold" data-shimg-send>${I.share} שליחת התמונה</button>
      <button class="btn line" data-shimg-dl>הורדה לטלפון</button>
    </div>
    <h2 class="h" style="margin-top:30px">מודעה להדפסה</h2>
    <p class="muted">לתלייה בבית הכנסת, בעבודה או בבית. סורקים עם מצלמת הטלפון ומגיעים ישר לגיוס.</p>
    <div class="poster" id="poster">
      <div class="po-ded">${esc(c.dedication_type)}</div>
      <div class="po-names">${esc(c.names)}</div>
      ${c.dedication_type === 'לרפואת' ? '<div class="po-sub">בתוך שאר חולי ישראל</div>' : c.dedication_type === 'לעילוי נשמת' ? '<div class="po-sub">ת.נ.צ.ב.ה</div>' : ''}
      <div class="po-title">${esc(c.title)}</div>
      <div id="qr-slot" class="qr-slot"></div>
      <div class="po-cta">סרקו, קחו פרק תהילים והצטרפו</div>
      <div class="po-link">${esc(link)}</div>
    </div>
    <p class="center"><button class="btn" data-print>הדפסת המודעה</button></p>
    <h2 class="h" style="margin-top:30px">קישור</h2>
    ${shareBox(link, `${c.dedication_type} ${c.names} – ${c.title}. הצטרפו לגיוס תהילים:`)}
    <p class="center" style="margin-top:18px"><a class="btn line" href="#/c/${esc(c.slug)}">לדף הגיוס</a></p>
  </div></section>`;
}

// ---------------- ניהול ומעקב (לפותח הגיוס, ולכל שגריר על החלק שלו) ----------------
const ago = (t) => {
  if (!t) return '';
  const m = Math.max(0, Date.now() - t) / 60000;
  if (m < 2) return 'עכשיו';
  if (m < 60) return `לפני ${Math.floor(m)} דקות`;
  const h = m / 60;
  if (h < 24) return Math.floor(h) === 1 ? 'לפני שעה' : `לפני ${Math.floor(h)} שעות`;
  const d = Math.floor(h / 24);
  return d === 1 ? 'אתמול' : `לפני ${d} ימים`;
};

function weekChart(readers, stats) {
  const day = 86400000;
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const days = Array.from({ length: 7 }, (_, i) => {
    const from = start.getTime() - (6 - i) * day;
    const n = readers.filter((r) => r.joined >= from && r.joined < from + day).length;
    const dt = new Date(from);
    const vk = `d${dt.getFullYear()}${String(dt.getMonth() + 1).padStart(2, '0')}${String(dt.getDate()).padStart(2, '0')}`;
    const vis = Math.max(stats?.[vk] || 0, n);
    const label = i === 6 ? 'היום' : dt.toLocaleDateString('he-IL', { weekday: 'short' }).replace(/^יום /, '');
    return { n, vis, label };
  });
  const max = Math.max(1, ...days.map((d) => d.vis));
  return `<div class="wk" role="img" aria-label="כניסות והצטרפויות בשבוע האחרון">${days.map((d) =>
    `<div class="wk-c"><b>${d.n || ''}</b><span class="wk-bars"><i class="wv" style="height:${Math.round((d.vis / max) * 100)}%" title="${d.vis} כניסות"></i><i style="height:${Math.round((d.n / max) * 100)}%" title="${d.n} הצטרפו"></i></span><span class="wk-l">${esc(d.label)}</span></div>`).join('')}</div>
    <div class="legend"><span><i class="wv-k"></i>נכנסו לדף</span><span><i class="done"></i>לקחו חלק</span></div>`;
}

export function managePage({ c, holders, readers, amb, base, stats = {} }) {
  const s = scheme(c.scheme);
  const now = Date.now();
  const scopeH = amb ? holders.filter((h) => h.id === amb.id) : holders;
  const size = scopeH.reduce((a, h) => a + (h.size || 0), 0);
  let free = 0;
  for (const h of scopeH) for (const u of holderUnits(h)) { const st = unitState(h, u, now).s; if (st === 'free' || st === 'expired') free++; }
  const taken = readers.reduce((a, r) => a + r.units.length, 0);
  const done = readers.reduce((a, r) => a + r.done, 0);
  const late = readers.reduce((a, r) => a + r.late, 0);
  const cnt = { all: readers.length, reading: readers.filter((r) => r.state === 'reading').length, done: readers.filter((r) => r.state === 'done').length, late: readers.filter((r) => r.state === 'late').length };

  const tiles = `<div class="kpis">
    <div class="kpi">${I.people}<b>${readers.length}</b><span>קוראים</span></div>
    <div class="kpi">${I.book}<b>${taken}</b><span>${esc(s.many)} נלקחו</span></div>
    <div class="kpi gold">${I.star}<b>${done}</b><span>${esc(s.many)} נאמרו</span></div>
    <div class="kpi${late ? ' warn' : ''}">${I.clock}<b>${late}</b><span>עברו 24 שעות</span></div>
    ${amb ? `<div class="kpi">${I.flag}<b>${free}</b><span>עוד פנויים אצלך</span></div>` : ''}
  </div>`;

  const sources = amb ? '' : (() => {
    const rows = holders.slice().sort((a, b) => (a.kind === 'open' ? -1 : b.kind === 'open' ? 1 : (b.people || 0) - (a.people || 0))).map((h) => {
      const rs = readers.filter((r) => r.holder === h.id);
      const d = rs.reduce((a, r) => a + r.done, 0);
      const tk = rs.reduce((a, r) => a + r.units.length, 0);
      const lt = rs.reduce((a, r) => a + r.late, 0);
      const open = h.kind === 'open';
      const name = open ? 'ישירות מדף הגיוס' : h.name;
      let fr = 0; let tkNow = 0; let dn = 0;
      for (const u of holderUnits(h)) { const x = unitState(h, u, now).s; if (x === 'free' || x === 'expired') fr++; else if (x === 'taken') tkNow++; else dn++; }
      const visits = stats[`au_${h.id}`] || 0; const joined = stats[`aj_${h.id}`] || 0;
      const fc = open ? null : forecast(c, h, dn, tkNow, fr, rs);
      return `<div class="src${open ? '' : ' amb'}">
        <div class="src-top"><b>${esc(name)}</b>${open ? '' : `<span class="src-p">${pct(dn, h.size)}%</span>`}</div>
        ${bar(d, tk, open ? Math.max(tk, 1) : h.size)}
        <small>${rs.length} קוראים · ${tk} ${esc(s.many)} נלקחו${open ? '' : ` מתוך ${h.size}`} · ${d} נאמרו${lt ? ` · <span class="hot">${lt} באיחור</span>` : ''}${open ? '' : ` · ${fr} פנויים`}</small>
        ${open ? '' : `<small>פתחו את הקישור: ${visits} · לקחו: ${joined}${visits ? ` (${pct(joined, visits)}%)` : ''}</small>`}
        ${fc ? `<small class="src-fc">${I.clock} ${fc.html}</small>` : ''}
        <div class="row src-act">
          ${rs.length ? `<button class="btn line sm" data-srcf="${esc(h.id)}">הקוראים ${open ? 'הישירים' : `של ${esc(h.name)}`}</button>` : ''}
          ${open ? '' : `<a class="linkbtn" href="#/c/${esc(c.slug)}/a/${esc(h.id)}">לדף השגריר ›</a>`}
        </div>
      </div>`;
    }).join('');
    return `<h2 class="h">${I.share} איך הגיעו ומה המצב אצל כל שגריר</h2><div class="srcs">${rows || '<p class="muted">עדיין אין מצטרפים.</p>'}</div>`;
  })();

  const rrows = readers.map((r) => {
    let lastB = 0;
    const chips = r.units.slice(0, 10).map((x) => {
      const info = unitInfo(c.scheme, x.u);
      const head = c.goal_books > 1 && info.book !== lastB ? `<span class="ub">ספר ${info.book}</span>` : '';
      lastB = info.book;
      return `${head}<span class="uc ${x.st}">${esc(info.name.replace(/^פרק /, ''))}</span>`;
    }).join('') + (r.units.length > 10 ? `<span class="uc">+${r.units.length - 10}</span>` : '');
    const status = r.state === 'done' ? `<span class="rs ok">✓ סיים/ה${r.lastDone ? ` · ${esc(ago(r.lastDone))}` : ''}</span>`
      : r.state === 'late' ? `<span class="rs late">${r.late} ${r.late === 1 ? 'חלק עבר' : 'חלקים עברו'} 24 שעות בלי סימון</span>`
        : `<span class="rs">${r.done}/${r.units.length} נאמרו · ${esc(timeLeft(r.exp))}</span>`;
    return `<li data-st="${r.state}" data-h="${esc(r.holder)}">
      <div class="rr-top"><b>${esc(r.name)}</b>${amb ? '' : `<span class="tag">${r.holderName ? `דרך ${esc(r.holderName)}` : 'ישירות'}</span>`}<small class="muted">${esc(ago(r.joined))}</small></div>
      <div class="rr-u">${chips}</div>${status}
    </li>`;
  }).join('');

  const back = amb ? `#/c/${esc(c.slug)}/a/${esc(amb.id)}` : `#/c/${esc(c.slug)}`;
  const link = amb ? `${base}/c/${c.slug}/a/${amb.id}` : `${base}/c/${c.slug}`;
  return `${dedBar(c)}
  <section class="sky slim"><div class="wrap">
    <p class="eyebrow">${I.people} ${amb ? 'דף הניהול של השגריר' : 'ניהול ומעקב'}</p>
    <h1>${esc(amb ? amb.name : c.title)}</h1>
    ${amb ? `<p class="lead">לקח/ה ${esc(amountLabel(c.scheme, size))}. כאן רואים מי לקח ממך, מה כבר נאמר ומה עוד מחכה.</p>` : '<p class="lead">מי הצטרף, דרך מי, ומה המצב של כל אחד.</p>'}
  </div></section>
  <section class="band lift"><div class="panel">
    ${tiles}
    ${amb ? `<div class="me-prog"><div class="me-top"><b>${pct(done, size)}%</b><span>מהחלק שלך נאמר</span></div>${bar(done, taken, size)}</div>` : ''}
    ${amb ? '' : funnel(stats)}
    <h2 class="h">השבוע האחרון</h2>
    ${weekChart(readers, stats)}
    ${sources}
    <h2 class="h">${I.people} הקוראים</h2>
    <div class="chips tabs fl" role="tablist">
      ${[['all', 'הכול'], ['reading', 'קוראים עכשיו'], ['done', 'סיימו'], ['late', 'באיחור']].map(([k, t], i) => `<button class="tab${i ? '' : ' on'}" data-filter="${k}">${t} <small>${cnt[k]}</small></button>`).join('')}
    </div>
    <p class="srcf-on" hidden>מוצגים רק הקוראים של <b></b> · <button class="linkbtn" data-srcf="">להציג את כולם</button></p>
    ${rrows ? `<ul class="rlist" data-f="all">${rrows}</ul>` : `<p class="muted">עדיין אף אחד לא לקח${amb ? ' ממך' : ''}. שלחו את הקישור לחברים.</p>`}
    <p class="muted small">חלק שעבר 24 שעות בלי סימון חוזר למאגר, ומישהו אחר יכול לקחת אותו. בדף "החלקים שלי" כל קורא רואה כמה זמן נשאר לו.</p>
    <div class="row" style="margin-top:14px">
      ${readers.length ? '<button class="btn line sm" data-csv>הורדת הרשימה לגיליון</button>' : ''}
      <a class="btn line sm" href="${back}">${amb ? 'לדף השגריר' : 'לדף הגיוס'}</a>
    </div>
    <h2 class="h" style="margin-top:26px">${I.share} הקישור ${amb ? 'שלך' : 'לגיוס'}</h2>
    ${shareBox(link, amb ? `${c.dedication_type} ${c.names}. קחו פרק תהילים מהחלק שלי:` : `${c.dedication_type} ${c.names} – ${c.title}. הצטרפו לגיוס תהילים:`)}
    ${amb ? `<div class="linkbox small" style="margin-top:14px">שמרו לעצמכם את הקישור לדף הניהול הזה (לא לשלוח לחברים): <code>${esc(`${base}/c/${c.slug}/a/${amb.id}/m`)}</code> <button class="btn line sm" data-copy="${esc(`${base}/c/${c.slug}/a/${amb.id}/m`)}">העתקה</button></div>` : ''}
  </div></section>`;
}

// כמה נכנסו, כמה לקחו, וכמה נכנסו ולא לקחו
function funnel(st) {
  const u = st.u || 0; const j = Math.min(st.j || 0, u);
  if (!u) return `<div class="funnel empty"><p class="muted small">${ICONS.people} מכאן והלאה נספור כמה נכנסו לדף הגיוס וכמה מהם לקחו חלק.</p></div>`;
  return `<div class="funnel">
    <div class="fn"><b>${u}</b><span>נכנסו לדף</span></div>
    <div class="fn-arrow" aria-hidden="true">‹</div>
    <div class="fn gold"><b>${j}</b><span>לקחו חלק</span></div>
    <div class="fn-arrow" aria-hidden="true">‹</div>
    <div class="fn warn"><b>${u - j}</b><span>נכנסו ולא לקחו</span></div>
    <p class="fn-note">${pct(j, u)}% מהנכנסים לקחו חלק. נספרים טלפונים ומחשבים, לא אנשים: מי שנכנס משני מכשירים נספר פעמיים, ושמות של מי שלא לקח אינם ידועים.</p>
  </div>`;
}

export function remindHtml(pending = []) {
  const p = pending[0];
  return p ? `<a class="remind" href="#/${p.open.length === 1 ? `r/${esc(p.cm.token)}/${p.open[0].u}` : `t/${esc(p.cm.token)}`}">
    <span class="remind-i">${I.book}</span>
    <span class="grow"><b>${isAnon(p.cm.name) ? '' : `${esc(p.cm.name)}, `}${p.open.length === 1 ? 'מחכה לך חלק' : `מחכים לך ${p.open.length} חלקים`}</b>
    <small>${esc(unitsSummary(p.cm.c.scheme, p.open.map((x) => x.u)))} · ${esc(p.cm.c.title)}${Number.isFinite(p.exp) ? ` · ${esc(timeLeft(p.exp))} לסמן` : ''}</small></span>
    <span class="btn sm gold">להמשיך</span></a>` : '';
}
