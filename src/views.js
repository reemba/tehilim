// תבניות העמודים. כל ערך שמגיע מהמשתמשים עובר esc.
import { scheme, perBook, unitInfo, amountLabel, fmtBooks, hebNum, MAX_AMB_BOOKS } from './units.js';
import { unitState, holderUnits, OPEN } from './data.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pct = (a, b) => (b > 0 ? Math.min(100, Math.round((a / b) * 100)) : 0);

export const DEDICATIONS = ['לרפואת', 'לעילוי נשמת', 'להצלחת', 'לזיווג הגון עבור', 'לזרע של קיימא עבור', 'לישועת', 'להודיה על', 'לזכות'];

export const dedBar = (c) => `<div class="ded">${esc(c.dedication_type)} <b>${esc(c.names)}</b>
  ${c.dedication_type === 'לרפואת' ? '<small>בתוך שאר חולי ישראל</small>' : ''}</div>`;

const shareBox = (link, text) => `
  <div class="share">
    <div class="linkbox"><code>${esc(link)}</code></div>
    <div class="row">
      <button class="btn line sm" data-copy="${esc(link)}">העתקת קישור</button>
      <a class="btn line sm" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`${text}\n${link}`)}">שליחה בוואטסאפ</a>
    </div>
  </div>`;

const daysLeft = (c) => {
  if (!c.end_date) return '';
  const d = Math.ceil((new Date(`${c.end_date}T23:59:59`) - Date.now()) / 86400000);
  return d >= 0 ? `<div><b>${d}</b><span>ימים ליעד</span></div>` : '';
};

const bar = (done, taken, total) => `<div class="bar"><span class="tk" style="width:${pct(taken, total)}%"></span><span class="dn" style="width:${pct(done, total)}%"></span></div>`;

function gridCols(U) { return U === 150 ? 15 : U === 30 ? 6 : U === 7 ? 4 : 5; }
function cellLabel(key, k) {
  if (key === 'chapters') return '';
  if (key === 'week') return ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש״ק'][k];
  return hebNum(k + 1).replace(/["']/g, '');
}

// ---------------- דף הבית ----------------
export function home(campaigns) {
  const cards = campaigns.map((c) => {
    const U = perBook(c.scheme); const goal = c.goal_books * U;
    return `<a class="camp" href="#/c/${esc(c.slug)}">
      <div class="camp-ded">${esc(c.dedication_type)} ${esc(c.names)}</div>
      <h3>${esc(c.title)}</h3>
      ${bar(c.done_units, c.next_unit, goal)}
      <div class="meta"><span>${fmtBooks(c.done_units, U)} מתוך ${c.goal_books} ספרים נאמרו</span><span>${c.people} משתתפים</span></div>
    </a>`;
  }).join('');
  return `
  <section class="band intro">
    <div class="wrap hero">
      <div>
        <h1>מסיימים ספרי תהילים, יחד</h1>
        <p class="lead">פותחים גיוס לרפואה, להצלחה או לעילוי נשמה. שגרירים לוקחים ספר, יום או פרק ומחלקים אותו בין חבריהם, וכל אחד קורא את חלקו כאן באתר, עם ניקוד מלא.</p>
        <a class="btn gold big" href="#/new">פתיחת גיוס תהילים</a>
      </div>
      <ol class="steps">
        <li><b>פותחים גיוס</b><span>בוחרים הקדשה, שם, יעד ושיטת חלוקה.</span></li>
        <li><b>שגרירים מצטרפים</b><span>כל שגריר לוקח חלק ומקבל דף וקישור משלו.</span></li>
        <li><b>קוראים ומסמנים</b><span>כל פרק שנאמר נספר, וכל ספר שנסגר נחגג.</span></li>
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

// ---------------- פתיחת גיוס ----------------
export function newCampaign(err = '', v = {}) {
  const ded = DEDICATIONS.map((d) => `<option ${v.dedication_type === d ? 'selected' : ''}>${d}</option>`).join('');
  const sch = ['chapters', 'month', 'week', 'books'].map((k) => {
    const s = scheme(k);
    const checked = (v.scheme || 'chapters') === k;
    return `<label class="opt"><input type="radio" name="scheme" value="${k}" ${checked ? 'checked' : ''}><span><b>${s.title}</b><small>${s.hint}</small></span></label>`;
  }).join('');
  return `
  <section class="band"><div class="page narrow">
    <h1 class="t">פתיחת גיוס תהילים</h1>
    ${err ? `<p class="error">${esc(err)}</p>` : ''}
    <form class="form" data-action="new">
      <div class="row2">
        <label>מטרה<select name="dedication_type">${ded}</select></label>
        <label class="grow">שם (ושם האם)<input name="names" required maxlength="200" value="${esc(v.names)}" placeholder="פלוני בן פלונית"></label>
      </div>
      <label>כותרת הגיוס<input name="title" required maxlength="100" value="${esc(v.title)}" placeholder="למשל: מאה ספרי תהילים לרפואה שלמה"></label>
      <fieldset><legend>איך מחלקים?</legend><div class="opts">${sch}</div></fieldset>
      <div class="row2">
        <label>יעד: כמה ספרים שלמים?<input name="goal_books" type="number" inputmode="numeric" min="1" max="1000" required value="${esc(v.goal_books || 10)}"></label>
        <label>תאריך יעד (לא חובה)<input name="end_date" type="date" value="${esc(v.end_date)}"></label>
      </div>
      <label>כמה מילים (לא חובה)<textarea name="description" rows="3" maxlength="2000">${esc(v.description)}</textarea></label>
      <button class="btn gold big">פתיחת הגיוס</button>
    </form>
  </div></section>`;
}

export function created(c, base) {
  const link = `${base}/c/${c.slug}`;
  return `${dedBar(c)}
  <section class="band"><div class="page narrow center">
    <h1 class="t">הגיוס נפתח בשעה טובה</h1>
    <p>שלחו את הקישור לשגרירים ולחברים. בדף הגיוס כל אחד יכול להיות שגריר או לקחת חלק בעצמו.</p>
    ${shareBox(link, `${c.dedication_type} ${c.names} – ${c.title}. הצטרפו לגיוס תהילים:`)}
    <p><a class="btn big" href="#/c/${esc(c.slug)}">לדף הגיוס</a></p>
  </div></section>`;
}

// ---------------- רשת היחידות של ספר ----------------
function bookGrid(c, book, stateOf) {
  const U = perBook(c.scheme);
  const cells = Array.from({ length: U }, (_, k) => {
    const u = (book - 1) * U + k;
    const st = stateOf(u);
    const info = unitInfo(c.scheme, u);
    return `<span class="cell ${st}" title="${esc(`${info.name} · ${info.range}`)}">${cellLabel(c.scheme, k)}</span>`;
  }).join('');
  return `<div class="grid" style="--cols:${gridCols(U)}" data-u="${U}">${cells}</div>`;
}

const legend = `<div class="legend"><span><i class="done"></i>נאמר</span><span><i class="taken"></i>נלקח</span><span><i></i>פנוי</span></div>`;

// ---------------- דף גיוס ----------------
export function campaignPage({ c, recent, base, flash, book }) {
  const s = scheme(c.scheme); const U = s.units.length;
  const goal = c.goal_books * U;
  const books = Math.max(1, Math.ceil(c.next_unit / U));
  const dstr = (b) => c.dmap?.[`b${b - 1}`] || '';
  const firstOpen = Array.from({ length: books }, (_, i) => i + 1).find((b) => dstr(b).length !== U || dstr(b).includes('0')) || books;
  const cur = Math.min(Math.max(1, book || firstOpen), books);
  const stateOf = (u) => (dstr(Math.floor(u / U) + 1)[u % U] === '1' ? 'done' : u < c.next_unit ? 'taken' : '');
  const link = `${base}/c/${c.slug}`;
  const ambs = Object.entries(c.hs || {}).filter(([, h]) => h.kind === 'amb')
    .sort(([, a], [, b]) => b.done - a.done || b.size - a.size);

  const ambRows = ambs.map(([id, h], i) => `
    <a class="amb" href="#/c/${esc(c.slug)}/a/${esc(id)}">
      <span class="rank">${i + 1}</span>
      <span class="grow"><b>${esc(h.name)}</b><small>לקח/ה ${esc(amountLabel(c.scheme, h.size))} · ${h.people} קוראים</small>
      ${bar(h.done, h.done, h.size)}</span>
      <span class="pc">${pct(h.done, h.size)}%</span>
    </a>`).join('');

  const recentRows = recent.map((r) => `<li><b>${esc(r.name)}</b> לקח/ה ${esc(amountLabel(c.scheme, r.n))}${r.holder_name ? ` <small>דרך ${esc(r.holder_name)}</small>` : ''}</li>`).join('');

  const ambOpts = [
    ...[1, 2, 3, 5, 10].map((b) => `<option value="b${b}">${b === 1 ? 'ספר שלם' : `${b} ספרים שלמים`}</option>`),
    ...s.ambUnitCounts.filter((n) => n < U).map((n) => `<option value="u${n}">${amountLabel(c.scheme, n)}</option>`),
  ].join('');

  return `${dedBar(c)}
  ${flash ? `<p class="flash">${esc(flash)}</p>` : ''}
  <section class="band">
    <div class="wrap hero">
      <div>
        <h1>${esc(c.title)}</h1>
        ${c.description ? `<p class="lead">${esc(c.description).replace(/\n/g, '<br>')}</p>` : ''}
        <div class="goal">${bar(c.done_units, c.next_unit, goal)}
          <small>${pct(c.done_units, goal)}% מהיעד · ${s.title}</small></div>
        <div class="nums">
          <div><b>${fmtBooks(c.done_units, U)}</b><span>ספרים נאמרו מתוך ${c.goal_books}</span></div>
          <div><b>${fmtBooks(c.next_unit, U)}</b><span>ספרים חולקו</span></div>
          <div><b>${c.people}</b><span>קוראים</span></div>
          <div><b>${c.ambassadors_count}</b><span>שגרירים</span></div>
          ${daysLeft(c)}
        </div>
        <div class="row">
          <a class="btn gold" href="#amb-form" data-scroll>אני רוצה להיות שגריר</a>
          <a class="btn line" href="#take" data-scroll>לקחת חלק בעצמי</a>
        </div>
      </div>
      <div class="arch">
        <div class="crown">
          ${cur > 1 ? `<a class="nav" href="#/c/${esc(c.slug)}/b/${cur - 1}" aria-label="הספר הקודם">›</a>` : '<span class="nav"></span>'}
          <span>ספר מס׳ ${cur}</span>
          ${cur < books ? `<a class="nav" href="#/c/${esc(c.slug)}/b/${cur + 1}" aria-label="הספר הבא">‹</a>` : '<span class="nav"></span>'}
        </div>
        ${bookGrid(c, cur, stateOf)}
        ${legend}
      </div>
    </div>
  </section>

  <section class="band tint">
    <div class="wrap two">
      <div class="card" id="take">
        <h2>לקחת חלק בעצמי</h2>
        <p class="muted">מקבלים את החלק הפנוי הבא וקוראים אותו כאן באתר.</p>
        ${takeForm(`take:${c.slug}:${OPEN}`, s)}
      </div>
      <div class="card" id="amb-form">
        <h2>להיות שגריר</h2>
        <p class="muted">לוקחים חלק מהגיוס ומקבלים דף וקישור משלכם. החברים שלכם לוקחים ממנו, ומה שלא נלקח נשאר עליכם.</p>
        <form class="form" data-action="amb:${esc(c.slug)}">
          <label>שם השגריר/ה<input name="name" required maxlength="80" placeholder="למשל: משפחת כהן"></label>
          <label>כמה לוקחים?<select name="amount">${ambOpts}</select></label>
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
        ${ambRows ? `<div class="ambs">${ambRows}</div>` : '<p class="muted">עדיין אין שגרירים. היו הראשונים.</p>'}
      </div>
      <div>
        <h2 class="sec">הצטרפו לאחרונה</h2>
        ${recentRows ? `<ul class="recent">${recentRows}</ul>` : '<p class="muted">עדיין אין קוראים.</p>'}
        <h2 class="sec" style="margin-top:28px">שיתוף הגיוס</h2>
        ${shareBox(link, `${c.dedication_type} ${c.names} – ${c.title}. הצטרפו לגיוס תהילים:`)}
      </div>
    </div>
  </section>`;
}

function takeForm(action, s) {
  const chips = s.readerCounts.map((n, i) =>
    `<label class="chip"><input type="radio" name="count" value="${n}" ${i === 0 ? 'checked' : ''}><span>${n === 1 ? `${s.one} אחד` : `${n} ${s.many}`}</span></label>`).join('');
  return `<form class="form" data-action="${esc(action)}">
    <label>השם שלי<input name="name" required maxlength="80" placeholder="יוצג ברשימת המצטרפים"></label>
    <fieldset><legend>כמה?</legend><div class="chips">${chips}</div></fieldset>
    <button class="btn">קבלת החלק שלי</button>
  </form>`;
}

// ---------------- דף שגריר ----------------
export function holderPage({ c, h, base, flash }) {
  const s = scheme(c.scheme); const U = s.units.length;
  const now = Date.now();
  const units = [...holderUnits(h)];
  const st = Object.fromEntries(units.map((u) => [u, unitState(h, u, now).s]));
  const done = units.filter((u) => st[u] === 'done').length;
  const taken = units.filter((u) => st[u] === 'taken').length;
  const free = units.length - done - taken;
  const link = `${base}/c/${c.slug}/a/${h.id}`;

  const byBook = {};
  for (const u of units) (byBook[Math.floor(u / U) + 1] ||= []).push(u);
  const grids = Object.entries(byBook).map(([b, us]) => `
    <div class="mini">
      <div class="mini-t">ספר מס׳ ${b}</div>
      <div class="grid small" style="--cols:${Math.min(gridCols(U), us.length)}">${us.map((u) => {
        const k = u % U; const info = unitInfo(c.scheme, u);
        const cls = st[u] === 'done' ? 'done' : st[u] === 'taken' ? 'taken' : '';
        return `<span class="cell ${cls}" title="${esc(`${info.name} · ${info.range}`)}">${c.scheme === 'chapters' ? hebNum(k + 1).replace(/["']/g, '') : cellLabel(c.scheme, k)}</span>`;
      }).join('')}</div>
    </div>`).join('');

  return `${dedBar(c)}
  ${flash ? `<p class="flash">${esc(flash)}</p>` : ''}
  <section class="band">
    <div class="wrap hero">
      <div>
        <p class="kicker"><a href="#/c/${esc(c.slug)}">${esc(c.title)}</a></p>
        <h1>${esc(h.name)}</h1>
        <p class="lead">${h.kind === 'amb' ? `לקח/ה ${esc(amountLabel(c.scheme, h.size))}` : 'המאגר הכללי של הגיוס'}${h.message ? `<br>${esc(h.message)}` : ''}</p>
        <div class="goal">${bar(done, done + taken, units.length)}<small>${pct(done, units.length)}% נאמר</small></div>
        <div class="nums">
          <div><b>${done}</b><span>${s.many} נאמרו</span></div>
          <div><b>${taken}</b><span>בקריאה עכשיו</span></div>
          <div><b>${free}</b><span>עוד פנויים</span></div>
          <div><b>${h.people}</b><span>קוראים</span></div>
        </div>
      </div>
      <div class="arch">
        <div class="crown"><span class="nav"></span><span>החלק של ${esc(h.name)}</span><span class="nav"></span></div>
        <div class="minis">${grids}</div>
        ${legend}
      </div>
    </div>
  </section>
  <section class="band tint">
    <div class="wrap two">
      <div class="card" id="take">
        <h2>לקחת חלק מ${esc(h.name)}</h2>
        ${free > 0 ? takeForm(`take:${c.slug}:${h.id}`, s)
          : `<p>כל החלק של ${esc(h.name)} כבר חולק. אפשר <a href="#/c/${esc(c.slug)}">לקחת חלק מהגיוס הכללי</a>.</p>`}
      </div>
      <div class="card">
        <h2>שיתוף הדף</h2>
        <p class="muted">כל מי שנכנס בקישור הזה לוקח מהחלק של ${esc(h.name)}.</p>
        ${shareBox(link, `${c.dedication_type} ${c.names}. קחו חלק בתהילים שלקחתי על עצמי:`)}
      </div>
    </div>
  </section>`;
}

// ---------------- העמוד האישי ----------------
export function minePage({ token, name, c, holder, units }, base) {
  const link = `${base}/t/${token}`;
  const rows = units.map(({ u, s }) => {
    const info = unitInfo(c.scheme, u);
    const status = {
      done: '<span class="ok">✓ נאמר</span>',
      mine: `<a class="btn sm" href="#/r/${esc(token)}/${u}">לקריאה</a>`,
      reclaim: `<a class="btn sm line" href="#/r/${esc(token)}/${u}">לקריאה</a><small class="muted">עברו 24 שעות, אבל עדיין אפשר לקרוא ולסמן</small>`,
      released: '<small class="muted">עברו 24 שעות והחלק עבר לקורא אחר</small>',
    }[s];
    return `<li class="${s}"><span class="grow"><b>${esc(info.name)}</b><small>${esc(info.range)} · ספר מס׳ ${info.book}</small></span><span class="st">${status}</span></li>`;
  }).join('');
  const left = units.filter((x) => x.s === 'mine' || x.s === 'reclaim').length;
  return `${dedBar(c)}
  <section class="band"><div class="page narrow">
    <p class="kicker"><a href="#/c/${esc(c.slug)}">${esc(c.title)}</a>${holder.kind === 'amb' ? ` · דרך ${esc(holder.name)}` : ''}</p>
    <h1 class="t">${esc(name)}, תודה שהצטרפת</h1>
    <p>${left ? 'אלה החלקים שלך. לחיצה על "לקריאה" פותחת את הטקסט, ובסופו מסמנים שסיימת.' : 'כל החלקים שלך נאמרו. תזכו למצוות!'}</p>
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
      : `<button class="btn big" data-done="${u}">סיימתי ✓</button>`;
  return `${dedBar(c)}
  <section class="band reader"><article class="page" style="--fs:${fs}px">
    <header class="center">
      <div class="muted">${esc(info.name)} · ספר מס׳ ${info.book}</div>
      <h1 class="t">${esc(info.range)}</h1>
      <div class="tools"><button data-fs="-2" aria-label="הקטנת הגופן">א-</button><button data-fs="2" aria-label="הגדלת הגופן">א+</button></div>
    </header>
    <div class="yr">יהי רצון שאמירת התהילים תעמוד ${esc(c.dedication_type)} ${esc(c.names)}</div>
    ${body}
    <div class="center done-row">${doneBtn}
      <div class="row center" style="margin-top:14px">
        ${others.length ? `<a class="btn line sm" href="#/r/${esc(cm.token)}/${others[0].u}">לחלק הבא שלי</a>` : ''}
        <a class="btn line sm" href="#/t/${esc(cm.token)}">לכל החלקים שלי</a>
      </div>
    </div>
    <p class="attrib">נוסח: Original work of the Open Scriptures Hebrew Bible available at
      <a href="https://github.com/openscriptures/morphhb" target="_blank" rel="noopener">github.com/openscriptures/morphhb</a>
      (על בסיס כתב יד לנינגרד, CC BY 4.0). הוסרו טעמי המקרא; הקרי בגוף הטקסט והכתיב בסוגריים.</p>
  </article></section>`;
}

export const notFound = () => `<section class="band"><div class="page narrow center"><h1 class="t">העמוד לא נמצא</h1><p><a class="btn" href="#/">לדף הבית</a></p></div></section>`;
export const loading = () => `<p class="loading">טוען…</p>`;
export const errorPage = (msg) => `<section class="band"><div class="page narrow center"><h1 class="t">משהו השתבש</h1><p>${esc(msg)}</p><p><a class="btn" href="#/">לדף הבית</a></p></div></section>`;

export { MAX_AMB_BOOKS };
