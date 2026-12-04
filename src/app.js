import * as v from './views.js';
import * as data from './data.js';
import { scheme, perBook, MAX_AMB_BOOKS, hebNum, unitInfo, amountLabel, dayOf } from './units.js';
import { COMMENTATORS, fetchCommentary, kabbalaFor } from './extras.js';
const shareMod = () => import('./share.js');
const idle = (f) => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: 3000 }) : setTimeout(f, 1500));

const app = document.getElementById('app');
const BASE = `${location.origin}${location.pathname}#`;
const clean = (s, m) => String(s ?? '').trim().slice(0, m);
const intIn = (x, a, b) => { const n = Number.parseInt(x, 10); return Number.isInteger(n) && n >= a && n <= b ? n : null; };

let flash = '';
let renderId = 0;
let shownUid = null;
const show = (html) => { app.innerHTML = html; };
function go(path, msg = '') {
  flash = msg;
  const h = `#${path}`;
  if (location.hash === h) render(); else location.hash = h;
  window.scrollTo(0, 0);
}

// ---------- טקסט התהילים (נטען פעם אחת) ----------
let textP = null;
const getText = () => (textP ||= fetch('tehillim.json').then((r) => { if (!r.ok) throw new Error('הטקסט לא נטען'); return r.json(); })
  .catch((e) => { textP = null; throw e; }));

// ---------- גודל גופן בקריאה ----------
const FS_KEY = 'tehillim-fs';
let fs = 26;
try { fs = Number(localStorage.getItem(FS_KEY)) || 26; } catch { /* אין אחסון */ }

// ---------- ניתוב ----------
// ---------- עדכונים חיים בדף הגיוס ----------
let unwatch = null;
let liveDone = null;
let livePeople = null;
function watch(slug) {
  unwatch?.();
  liveDone = null; livePeople = null;
  unwatch = data.watchCampaign(slug, (c) => {
    if (livePeople !== null && c.people > livePeople) livePop(slug, c);
    livePeople = c.people;
    if (liveDone !== null && c.done_units > liveDone) {
      const n = c.done_units - liveDone;
      const pr = document.querySelector('[data-prog]');
      if (pr) { pr.outerHTML = v.progressBlock(c); animateProgress(); tick(); }
      const dd = document.querySelector('.ded');
      if (dd) dd.outerHTML = v.dedBar(c);
      toast(n === 1 ? '✨ עוד פרק נאמר עכשיו!' : `✨ עוד ${n} פרקים נאמרו עכשיו!`);
    }
    liveDone = c.done_units;
  });
}
// ---------- הודעות קופצות: מי לוקח חלק (למי שעוד מתלבט) ----------
// מציגים רק אנשים אמיתיים מהגיוס: מי שלוקח עכשיו, ואם אין, את האחרונים שלקחו, עם הזמן האמיתי.
const POP_OFF = 'tehillim-pop-off';
let pop = null;
let campCtx = null;
function popsAllowed(slug) {
  try { if (sessionStorage.getItem(POP_OFF)) return false; } catch { /* אין אחסון */ }
  return !Object.keys(data.readLog()[slug]?.u || {}).length;
}
function stopPops() {
  if (pop) clearTimeout(pop.timer);
  pop = null;
  document.querySelector('.pop')?.remove();
}
function startPops(slug, c, readers) {
  stopPops();
  if (!popsAllowed(slug)) return;
  const queue = readers.filter((r) => r.units.length).slice(0, 6).map((r) => {
    const sum = v.unitsSummary(c.scheme, r.units.map((x) => x.u));
    const fin = r.done === r.units.length;
    return { name: r.noName ? 'אנונימי' : r.name, what: fin ? `סיים/ה לקרוא ${sum} ✓` : `לקח/ה ${sum}`, when: fin ? r.lastDone || r.joined : r.joined, via: r.holderName };
  });
  pop = { slug, c, queue, i: 0 };
  pop.timer = setTimeout(tickPop, 6000);
}
function tickPop() {
  if (!pop) return;
  if (!popsAllowed(pop.slug)) { stopPops(); return; }
  const busy = document.getElementById('pick')?.hidden === false || document.activeElement?.closest('form');
  if (!busy && pop.i < pop.queue.length) showPop(pop.queue[pop.i++]);
  if (pop.i < pop.queue.length) pop.timer = setTimeout(tickPop, 14000 + Math.random() * 8000);
}
function showPop(p) {
  document.querySelector('.pop')?.remove();
  const box = document.createElement('div'); box.innerHTML = v.popHtml(p);
  const el = box.firstElementChild; document.body.append(el);
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('in')));
  setTimeout(() => { el.classList.remove('in'); setTimeout(() => el.remove(), 450); }, p.live ? 8000 : 6500);
}
// מישהו לקח עכשיו: מראים מיד, גם אם ההודעות הרגילות כבר נגמרו
async function livePop(slug, c) {
  if (!pop || pop.slug !== slug || !popsAllowed(slug)) return;
  const j = await data.latestJoin(slug).catch(() => null);
  if (!j || !pop || pop.slug !== slug) return;
  showPop({ name: j.name, what: `לקח/ה ${amountLabel(c.scheme, j.n)}`, via: j.holder_name, live: true });
}

// שעון הספירה לאחור
function tick() {
  for (const el of document.querySelectorAll('.tick[data-end]')) {
    const left = Math.max(0, Number(el.dataset.end) - Date.now()) / 1000;
    const val = { d: Math.floor(left / 86400), h: Math.floor(left / 3600) % 24, m: Math.floor(left / 60) % 60, s: Math.floor(left) % 60 };
    for (const b of el.querySelectorAll('[data-t]')) b.textContent = b.dataset.t === 'd' ? String(val.d) : String(val[b.dataset.t]).padStart(2, '0');
  }
}
setInterval(tick, 1000);

function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = msg;
  document.body.append(t);
  requestAnimationFrame(() => t.classList.add('in'));
  setTimeout(() => { t.classList.remove('in'); setTimeout(() => t.remove(), 400); }, 3200);
}
// ספירה עולה של האחוז והטבעת
function animateProgress() {
  const b = document.querySelector('[data-count]');
  const ring = document.querySelector('[data-ring]');
  if (!b) return;
  const to = Number(b.dataset.count);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || to === 0) { ring?.classList.add('go'); return; }
  const t0 = performance.now(); const dur = 1100;
  requestAnimationFrame(() => ring?.classList.add('go'));
  (function step(t) {
    const k = Math.min(1, (t - t0) / dur); const e = 1 - (1 - k) ** 3;
    const x = to * e;
    b.textContent = `${x > 0 && x < 1 ? x.toFixed(1) : Math.floor(x)}%`;
    if (k < 1) requestAnimationFrame(step); else b.textContent = `${to > 0 && to < 1 ? to.toFixed(1) : Math.floor(to)}%`;
  })(t0);
}

// הכפתור הצף נעלם כשטופס הלקיחה כבר על המסך
let stickyObs = null;

// מטמון קצר בזיכרון, כדי שמעבר בין עמודים לא יקרא שוב את אותם נתונים מהמאגר
const cache = new Map();
function memo(key, ttl, fn) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < ttl) return hit.p;
  const p = fn();
  cache.set(key, { t: Date.now(), p });
  p.catch(() => cache.delete(key));
  return p;
}
const bust = () => cache.clear();
const MIN = 60000;
let shareCtx = null;
let lastReaders = null;

// ציור תמונת השיתוף בעמוד ערכת השיתוף
async function paintShare() {
  const cv = document.getElementById('shcv');
  if (!cv || !shareCtx) return;
  const { c, photo } = shareCtx;
  const U = perBook(c.scheme); const goal = c.goal_books * U;
  const pct = goal ? Math.min(100, (c.done_units / goal) * 100) : 0;
  const ms = v.nextMilestone(c); const cd = v.countdown(c);
  const line2 = c.done_units >= U ? `נאמרו ${Math.floor(c.done_units / U)} ספרים מתוך ${c.goal_books}` : ms ? ms.text : `יעד: ${c.goal_books} ספרי תהילים`;
  const { drawShareImage, qrSvg } = await shareMod();
  const slot = document.getElementById('qr-slot');
  if (slot) slot.innerHTML = qrSvg(`${BASE}/c/${c.slug}`);
  await drawShareImage(cv, { c, photo, link: `${BASE}/c/${c.slug}`, pct, line2, cd: cd && !cd.ended ? `⏳ ${cd.text}` : '' });
}
const shareText = (c) => `${c.dedication_type} ${c.names} – ${c.title}. הצטרפו לגיוס תהילים:\n${BASE}/c/${c.slug}`;
let ambObs = null;
function ambStickWatch() {
  ambObs?.disconnect(); ambObs = null;
  const st = document.querySelector('.amb-stick'); const pr = document.querySelector('.sky [data-prog]');
  if (!st || !pr || !('IntersectionObserver' in window)) return;
  const ded = document.querySelector('.ded');
  st.style.top = `${ded ? ded.offsetHeight : 0}px`;
  ambObs = new IntersectionObserver(([e]) => st.classList.toggle('on', !e.isIntersecting && e.boundingClientRect.top < 0));
  ambObs.observe(pr);
}
function stickyWatch() {
  ambStickWatch();
  stickyObs?.disconnect();
  const st = document.querySelector('.sticky-cta'); const tk = document.getElementById('take');
  if (!st || !tk || !('IntersectionObserver' in window)) return;
  stickyObs = new IntersectionObserver(([e]) => st.classList.toggle('away', e.isIntersecting), { threshold: 0.15 });
  stickyObs.observe(tk);
}

// השם של המצטרף: שם אמיתי, או "אנונימי" כשביקשו עילום שם. נזכר לפעם הבאה.
function joinName(f) {
  const anon = !!f.anon; const name = anon ? 'אנונימי' : clean(f.name, 80);
  if (!name) throw new data.UserError('נא למלא שם, או לסמן "בעילום שם".');
  data.saveMyPrefs(name, anon);
  return name;
}
// ממלאים את השם שנשמר במכשיר בשדות של "השם שלי"
function fillMe() {
  const p = data.myPrefs();
  for (const el of app.querySelectorAll('input[data-me]')) {
    if (el.type === 'checkbox') { if (p.a) el.checked = true; } else if (!el.value && p.n) el.value = p.n;
  }
}

async function render() {
  const id = ++renderId;
  const path = location.hash.replace(/^#/, '') || '/';
  const msg = flash; flash = '';
  let m;
  let after = null;
  const page = async () => {
    if (path === '/') {
      // התזכורת "מחכים לך חלקים" נטענת אחרי שהעמוד כבר מוצג
      after = async () => {
        const pending = await memo('pending', 2 * MIN, () => data.pendingMine().catch(() => []));
        if (id === renderId && pending.length && !document.querySelector('.remind')) app.insertAdjacentHTML('afterbegin', v.remindHtml(pending));
      };
      return v.home(await memo('home', 3 * MIN, data.listCampaigns));
    }
    if (path === '/reads') { document.title = 'מה קראתי · שותפים בתהילים'; return v.readsPage(data.readLog()); }
    if (path === '/new') {
      await data.needAuth();
      if (!data.currentUser()) return v.signInPage('פתיחת גיוס תהילים', 'כדי לפתוח גיוס צריך להתחבר עם חשבון גוגל. כך תוכלו לחזור לגיוס, לערוך אותו ולהגדיל את היעד מכל מכשיר.');
      return v.newCampaign();
    }
    if ((m = path.match(/^\/created\/([\w-]+)$/))) {
      const c = await data.getCampaign(m[1]);
      return c ? v.created(c, BASE) : v.notFound();
    }
    if (path === '/my') {
      await data.needAuth();
      const u = data.currentUser();
      if (!u) return v.signInPage('הגיוסים שלי', 'התחברו עם חשבון הגוגל שבו פתחתם את הגיוסים, כדי לראות ולנהל אותם.');
      return v.myPage(await data.myCampaigns(), u);
    }
    if (path === '/admin') {
      await data.needAuth();
      if (!data.currentUser()) return v.signInPage('ניהול האתר', 'הכניסה לניהול האתר היא עם חשבון הגוגל של מנהל האתר.');
      if (!data.isAdmin()) return v.errorPage('החשבון הזה אינו מנהל האתר.');
      return v.adminPage(await data.allCampaigns());
    }
    if ((m = path.match(/^\/edit\/([\w-]+)$/))) {
      const [c] = await Promise.all([data.getCampaign(m[1]), data.needAuth()]);
      if (!c) return v.notFound();
      if (!data.currentUser()) return v.signInPage('עריכת הגיוס', 'כדי לערוך צריך להתחבר עם חשבון הגוגל שבו נפתח הגיוס.');
      if (!data.canEdit(c)) return v.errorPage('רק מי שפתח את הגיוס יכול לערוך אותו. ודאו שהתחברתם עם אותו חשבון גוגל.');
      document.title = `עריכה · ${c.title}`;
      return v.editPage(c, '', c, await data.getPhoto(m[1]));
    }
    if ((m = path.match(/^\/c\/([\w-]+)(?:\/b\/(\d+))?$/))) {
      const s = m[1];
      const [c, recent, kabs, holders, photo] = await Promise.all([data.getCampaign(s), memo(`j:${s}`, MIN, () => data.recentJoins(s)),
        memo(`k:${s}`, 2 * MIN, () => data.listKabbalot(s).catch(() => [])), memo(`h:${s}`, MIN, () => data.listHolders(s)), memo(`p:${s}`, 5 * MIN, () => data.getPhoto(s))]);
      if (!c) return v.notFound();
      document.title = `${c.title} · שותפים בתהילים`;
      data.trackVisit(s);
      const readers = await data.campaignReaders(s, holders, null, { names: false });
      campCtx = { slug: s, c, readers };
      return v.campaignPage({ c, recent, kabs, holders, base: BASE, flash: msg, book: m[2] ? Number(m[2]) : 0, editable: data.canEdit(c), photo, my: data.readLog()[s], readers });
    }
    if ((m = path.match(/^\/share\/([\w-]+)$/))) {
      const [c, photo] = await Promise.all([data.getCampaign(m[1]), memo(`p:${m[1]}`, 5 * MIN, () => data.getPhoto(m[1]))]);
      if (!c) return v.notFound();
      document.title = `שיתוף · ${c.title}`;
      shareCtx = { c, photo };
      return v.sharePage(c, BASE);
    }
    if ((m = path.match(/^\/manage\/([\w-]+)$/))) {
      const [c] = await Promise.all([data.getCampaign(m[1]), data.needAuth()]);
      if (!c) return v.notFound();
      if (!data.currentUser()) return v.signInPage('ניהול ומעקב', 'כדי לראות מי הצטרף צריך להתחבר עם חשבון הגוגל שבו נפתח הגיוס.');
      if (!data.canEdit(c)) return v.errorPage('רק מי שפתח את הגיוס יכול לראות את דף הניהול. ודאו שהתחברתם עם אותו חשבון גוגל.');
      const [holders, stats] = await Promise.all([data.listHolders(m[1]), data.getStats(m[1])]);
      lastReaders = { c, readers: await data.campaignReaders(m[1], holders) };
      document.title = `ניהול · ${c.title}`;
      return v.managePage({ c, holders, readers: lastReaders.readers, stats, base: BASE });
    }
    if ((m = path.match(/^\/c\/([\w-]+)\/a\/([\w-]+)\/m$/))) { location.replace(`#/c/${m[1]}/a/${m[2]}`); return v.loading(); }
    if ((m = path.match(/^\/c\/([\w-]+)\/a\/([\w-]+)$/))) {
      const [c, h] = await Promise.all([data.getCampaign(m[1]), data.getHolder(m[1], m[2])]);
      if (!c || !h) return v.notFound();
      document.title = `${h.name} · ${c.title}`;
      const supporters = await data.campaignReaders(m[1], [h], h.id, { names: false });
      data.trackVisit(m[1], h.kind === 'amb' ? h.id : null);
      const args = { c, h, base: BASE, flash: msg, supporters, mine: data.isMyAmb(m[1], m[2]), my: data.readLog()[m[1]] };
      // שמות שחסרים ברשומות ישנות נטענים אחרי שהעמוד כבר מוצג
      if (supporters.some((x) => x.noName)) {
        after = async () => {
          const full = await data.campaignReaders(m[1], [h], h.id);
          if (id === renderId) { const y = scrollY; show(v.holderPage({ ...args, flash: '', supporters: full })); scrollTo(0, y); }
        };
      }
      return v.holderPage(args);
    }
    if ((m = path.match(/^\/t\/([\w.-]+)$/))) {
      const cm = await data.getCommitment(m[1]);
      if (cm) data.rememberToken(m[1]);
      return cm ? v.minePage(cm, BASE) : v.notFound();
    }
    if ((m = path.match(/^\/r\/([\w.-]+)\/(\d+)$/))) {
      const [cm, text] = await Promise.all([data.getCommitment(m[1]), getText()]);
      const u = Number(m[2]);
      if (!cm || !cm.units.some((x) => x.u === u)) return v.notFound();
      data.rememberToken(m[1]);
      return v.readPage({ cm, u, text, fs });
    }
    return v.notFound();
  };
  if (!app.firstElementChild || app.querySelector('.loading')) show(v.loading());
  try {
    const html = await page();
    if (id === renderId) {
      show(html);
      fillMe(); tick();
      drawTop(data.currentUser());
      shownUid = data.currentUser()?.uid || null;
      const cm = path.match(/^\/c\/([\w-]+)(?:\/b\/\d+)?$/);
      if (cm) {
        watch(cm[1]); animateProgress();
        if (campCtx?.slug === cm[1] && pop?.slug !== cm[1]) startPops(cm[1], campCtx.c, campCtx.readers);
      } else { unwatch?.(); unwatch = null; stopPops(); }
      if (path.startsWith('/share/')) paintShare();
      if (after) after().catch(() => {});
      if (path.startsWith('/t/')) idle(() => getText().catch(() => {}));
      stickyWatch();
    }
  } catch (e) {
    console.error(e);
    if (id === renderId) show(v.errorPage(describeError(e)));
  }
}

function describeError(e) {
  if (e instanceof data.UserError) return e.message;
  const code = e?.code || '';
  if (code === 'permission-denied') return `אין הרשאה לקרוא מהמאגר. כנראה שכללי האבטחה עוד לא פורסמו ב-Firebase. (${code})`;
  if (code === 'resource-exhausted') return 'האתר עמוס מאוד היום והגענו למכסה היומית של המאגר. הכול שמור, ושום פרק לא אבד. נסו שוב מחר בבוקר, אחרי 10:00.';
  if (code === 'unavailable') return `אין חיבור למאגר הנתונים. בדקו את החיבור לאינטרנט ונסו שוב. (${code})`;
  if (code === 'failed-precondition') return `המאגר עדיין לא מוכן. (${code}: ${e.message})`;
  return `לא הצלחנו לטעון את העמוד. (${code || e?.message || 'unknown'})`;
}

// ---------- טפסים ----------
async function submit(action, f) {
  let m;
  const details = () => ({
    title: clean(f.title, 100),
    dedication_type: v.DEDICATIONS.includes(f.dedication_type) ? f.dedication_type : v.DEDICATIONS[0],
    names: clean(f.names, 200),
    description: clean(f.description, 2000),
    goal_books: intIn(f.goal_books, 1, 1000),
    end_date: /^\d{4}-\d{2}-\d{2}$/.test(f.end_date || '') ? f.end_date : null,
  });
  const MISSING = 'נא למלא שם, כותרת ויעד בין 1 ל־1000 ספרים.';
  if (action === 'new') {
    const val = { ...details(), scheme: ['chapters', 'month', 'week', 'books'].includes(f.scheme) ? f.scheme : 'chapters' };
    if (!val.title || !val.names || !val.goal_books) return show(v.newCampaign(MISSING, f));
    return go(`/created/${await data.createCampaign(val)}`);
  }
  if ((m = action.match(/^edit:([\w-]+)$/))) {
    const val = details();
    if (!val.title || !val.names || !val.goal_books) throw new data.UserError(MISSING);
    await data.updateCampaign(m[1], val);
    return go(`/c/${m[1]}`, 'השינויים נשמרו.');
  }
  if ((m = action.match(/^kab:([\w-]+)$/))) {
    const text = clean(f.text, 200);
    if (text.length < 2) throw new data.UserError('נא לכתוב את הקבלה.');
    const name = f.anon ? null : (clean(f.name, 80) || null);
    await data.addKabbala(m[1], { text, name });
    const form = document.querySelector(`form[data-action="${action}"]`);
    if (form) form.outerHTML = `<div class="kabbala"><h3>✓ יישר כוח!</h3><p class="center">קיבלת על עצמך: <b>${v.esc(text)}</b><br>שתזכו לקיים בשמחה.</p>
      ${location.hash.startsWith('#/c/') ? '' : `<p class="center"><a class="btn line sm" href="#/c/${m[1]}#kabbalot">לכל הקבלות בגיוס</a></p>`}</div>`;
    confetti(110);
    if (location.hash.startsWith('#/c/')) setTimeout(render, 1600);
    return;
  }
  if ((m = action.match(/^amb:([\w-]+)$/))) {
    const c = await data.getCampaign(m[1]);
    const U = perBook(c.scheme);
    const name = clean(f.name, 80);
    const am = f.amount === 'other' ? ['', 'u', String(intIn(f.amount_other, 1, U * MAX_AMB_BOOKS) || 0)] : /^([bu])(\d+)$/.exec(f.amount || '');
    const n = am ? (am[1] === 'b' ? Number(am[2]) * U : Number(am[2])) : 0;
    if (!name || !n || n > U * MAX_AMB_BOOKS) return go(`/c/${m[1]}`, 'נא למלא שם ולבחור כמות.');
    const id = await data.createAmbassador(m[1], { name, message: clean(f.message, 300), n, wholeBooks: am[1] === 'b' });
    data.rememberAmb(m[1], id);
    return go(`/c/${m[1]}/a/${id}`, 'הדף שלכם מוכן! שלחו אותו לחברים, וכאן תראו את ההתקדמות ומי הצטרף דרככם.');
  }
  if ((m = action.match(/^grow:([\w-]+):([\w-]+)$/))) {
    const c = await data.getCampaign(m[1]);
    const U = perBook(c.scheme);
    const am = f.amount === 'other' ? ['', 'u', String(intIn(f.amount_other, 1, U * MAX_AMB_BOOKS) || 0)] : /^([bu])(\d+)$/.exec(f.amount || '');
    const n = am ? (am[1] === 'b' ? Number(am[2]) * U : Number(am[2])) : 0;
    if (!n || n > U * MAX_AMB_BOOKS) throw new data.UserError(`נא לבחור כמות בין 1 ל־${U * MAX_AMB_BOOKS}.`);
    await data.growAmbassador(m[1], m[2], { n, wholeBooks: am[1] === 'b' });
    confetti(120);
    return go(`/c/${m[1]}/a/${m[2]}`, `יישר כוח! הוספת ${amountLabel(c.scheme, n)} לחלק שלך. ממשיכים לשתף.`);
  }
  if ((m = action.match(/^take:([\w-]+):([\w-]+):(\d+)$/))) {
    const name = joinName(f);
    const { token } = await data.take(m[1], m[2], { name, count: 1, want: Number(m[3]) });
    data.rememberToken(token); data.trackJoin(m[1], m[2]);
    return go(`/r/${token}/${m[3]}`);
  }
  if ((m = action.match(/^take:([\w-]+):([\w-]+)$/))) {
    const c = await data.getCampaign(m[1]);
    const U = perBook(c.scheme);
    if (f.count === 'day' && c.scheme === 'chapters') {
      const dd = dayOf(intIn(f.day, 1, 7) || 1);
      const name = joinName(f);
      const { token } = await data.take(m[1], m[2], { name, day: dd.chs });
      data.rememberToken(token); data.trackJoin(m[1], m[2]);
      return go(`/t/${token}`);
    }
    const count = f.count === 'other' ? intIn(f.count_other, 1, U) : intIn(f.count, 1, U);
    const name = joinName(f);
    if (!count) throw new data.UserError(`נא לבחור כמות בין 1 ל־${U}.`);
    const { token } = await data.take(m[1], m[2], { name, count });
    data.rememberToken(token); data.trackJoin(m[1], m[2]);
    return go(`/t/${token}`);
  }
}

document.addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  const btn = form.querySelector('button:not([type=button])');
  form.querySelector('.error')?.remove();
  if (btn) { btn.disabled = true; btn.dataset.t = btn.textContent; btn.textContent = 'רגע…'; }
  try {
    bust();
    await submit(form.dataset.action, Object.fromEntries(new FormData(form)));
  } catch (err) {
    console.error(err);
    if (btn) { btn.disabled = false; btn.textContent = btn.dataset.t; }
    const msg = describeError(err);
    form.insertAdjacentHTML('afterbegin', `<p class="error">${v.esc(msg)}</p>`);
  }
});

// ---------- תמונה לגיוס ----------
const photoStatus = (t) => { const el = document.querySelector('.ph-st'); if (el) el.textContent = t; };
document.addEventListener('change', async (e) => {
  const inp = e.target.closest('[data-photo]');
  if (!inp || !inp.files?.[0]) return;
  photoStatus('מעלה…');
  try {
    const img = await (await shareMod()).shrinkPhoto(inp.files[0]);
    bust();
    await data.setPhoto(inp.dataset.photo, img);
    photoStatus('✓ התמונה נשמרה');
    setTimeout(render, 700);
  } catch (err) {
    console.error(err);
    photoStatus(err instanceof data.UserError ? err.message : 'לא הצלחנו לקרוא את התמונה. נסו תמונה אחרת.');
  }
});

document.addEventListener('input', (e) => {
  if (!e.target.matches('[data-asearch]')) return;
  const q = e.target.value.trim().toLowerCase();
  document.querySelectorAll('#alist .arow').forEach((r) => { r.hidden = q && !r.dataset.q.includes(q); });
});

// ---------- לחיצות ----------
document.addEventListener('click', async (e) => {
  if (e.target.closest('[data-print]')) { window.print(); return; }
  const am = e.target.closest('[data-amball]');
  if (am) { document.querySelectorAll('.ambc.more').forEach((x) => x.classList.remove('more')); am.remove(); return; }
  if (e.target.closest('[data-pop-x]')) {
    try { sessionStorage.setItem(POP_OFF, '1'); } catch { /* אין אחסון */ }
    stopPops(); return;
  }
  if (e.target.closest('[data-done], [data-mdone], [data-swap], [data-kdel], [data-photo-del], [data-hide], [data-del], [data-signin], [data-signout]')) bust();
  const so = e.target.closest('[data-asort]');
  if (so) {
    so.parentElement.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t === so));
    const box = document.getElementById('alist'); const k = so.dataset.asort;
    [...box.children].sort((x, y) => Number(y.dataset[k]) - Number(x.dataset[k])).forEach((n) => box.append(n));
    return;
  }
  const fl = e.target.closest('[data-filter], [data-srcf]');
  if (fl) {
    const ul = document.querySelector('.rlist');
    if (!ul) return;
    if (fl.dataset.filter !== undefined) {
      fl.parentElement.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t === fl));
      ul.dataset.f = fl.dataset.filter;
    } else {
      ul.dataset.src = fl.dataset.srcf;
      const note = document.querySelector('.srcf-on');
      if (note) {
        note.hidden = !fl.dataset.srcf;
        note.querySelector('b').textContent = fl.dataset.srcf ? fl.closest('.src')?.querySelector('.src-top b')?.textContent || '' : '';
      }
      if (fl.dataset.srcf) document.querySelector('.fl')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    const f = ul.dataset.f || 'all'; const src = ul.dataset.src || '';
    ul.querySelectorAll('li').forEach((li) => { li.hidden = (f !== 'all' && li.dataset.st !== f) || (src && li.dataset.h !== src); });
    return;
  }
  if (e.target.closest('[data-csv]') && lastReaders) {
    const { c, readers } = lastReaders;
    const st = { done: 'סיים', reading: 'בקריאה', late: 'עברו 24 שעות' };
    const q = (x) => `"${String(x ?? '').replace(/"/g, '""')}"`;
    const rows = [['שם', 'דרך', 'הצטרף', 'חלקים', 'נאמרו', 'מצב'],
      ...readers.map((r) => [r.name, r.holderName || 'ישירות', r.joined ? new Date(r.joined).toLocaleString('he-IL') : '',
        r.units.map((x) => unitInfo(c.scheme, x.u).name).join(' | '), `${r.done}/${r.units.length}`, st[r.state]])];
    const blob = new Blob(['\ufeff' + rows.map((r) => r.map(q).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `קוראים-${c.slug}.csv`;
    document.body.append(a); a.click(); a.remove();
    return;
  }
  const km = e.target.closest('[data-kmore]');
  if (km) {
    const slug = location.hash.match(/^#\/c\/([\w-]+)/)?.[1];
    if (!slug) return;
    km.disabled = true;
    const [c, kabs] = await Promise.all([data.getCampaign(slug), data.listKabbalot(slug, 40)]);
    await data.authReady;
    const sec = document.getElementById('kabbalot');
    if (sec) sec.outerHTML = v.kabbalaWall(c, kabs, data.canEdit(c));
    return;
  }
  const sh = e.target.closest('[data-shimg-send], [data-shimg-dl]');
  if (sh && shareCtx) {
    const cv = document.getElementById('shcv');
    const blob = await (await shareMod()).canvasBlob(cv);
    const file = new File([blob], `tehilim-${shareCtx.c.slug}.png`, { type: 'image/png' });
    if (sh.dataset.shimgSend !== undefined && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], text: shareText(shareCtx.c) }); } catch { /* בוטל */ }
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = file.name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    if (sh.dataset.shimgSend !== undefined) toast('התמונה ירדה לטלפון. אפשר לצרף אותה בוואטסאפ.');
    return;
  }
  const pd = e.target.closest('[data-photo-del]');
  if (pd) {
    if (!confirm('להסיר את התמונה?')) return;
    try { await data.setPhoto(pd.dataset.photoDel, null); render(); } catch (err) { photoStatus(describeError(err)); }
    return;
  }
  const cp = e.target.closest('[data-copy]');
  if (cp) {
    try {
      await navigator.clipboard.writeText(cp.dataset.copy);
      const t = cp.textContent; cp.textContent = 'הועתק ✓';
      setTimeout(() => { cp.textContent = t; }, 1800);
    } catch { /* אין הרשאה להעתקה */ }
    return;
  }
  const sw = e.target.closest('[data-swap]');
  if (sw) {
    const m = location.hash.match(/^#\/[rt]\/([\w.-]+)/);
    if (!m || !confirm('להחליף את החלק הזה בחלק פנוי אחר? החלק הנוכחי יחזור למאגר.')) return;
    sw.disabled = true; sw.textContent = 'מחליף…';
    try {
      const nu = await data.swapUnit(m[1], Number(sw.dataset.swap));
      go(`/r/${m[1]}/${nu}`);
    } catch (err) {
      sw.disabled = false; sw.textContent = 'החלפה לחלק אחר';
      sw.insertAdjacentHTML('afterend', `<p class="error">${v.esc(err instanceof data.UserError ? err.message : 'ההחלפה לא הצליחה. נסו שוב.')}</p>`);
    }
    return;
  }
  const pk = e.target.closest('[data-pick]');
  if (pk) {
    const sh = document.getElementById('pick');
    const slug = location.hash.match(/^#\/c\/([\w-]+)/)?.[1];
    if (!sh || !slug) return;
    const c = await data.getCampaign(slug);
    const info = unitInfo(c.scheme, Number(pk.dataset.pick));
    sh.querySelector('.pick-what').innerHTML = `<b>${v.esc(info.name)}</b><br><span class="muted">${info.name !== info.range ? `${v.esc(info.range)} · ` : ''}ספר מס׳ ${info.book}</span>`;
    const form = sh.querySelector('form');
    form.dataset.action = `take:${slug}:${pk.dataset.h}:${pk.dataset.pick}`;
    form.querySelector('.error')?.remove();
    sh.hidden = false; document.body.classList.add('noscroll');
    setTimeout(() => form.querySelector('[name=name]').focus(), 60);
    return;
  }
  if (e.target.closest('[data-comm]')) { openSheet(); return; }
  if (e.target.closest('[data-sheet-close]') || e.target.classList?.contains('sheet')) { closeSheet(); return; }
  const tb = e.target.closest('[data-cm],[data-cch]');
  if (tb) {
    tb.parentElement.querySelectorAll('.tab').forEach((x) => x.classList.toggle('on', x === tb));
    if (tb.dataset.cm) sheetState.key = tb.dataset.cm; else sheetState.ch = Number(tb.dataset.cch);
    loadComm();
    return;
  }
  const kb = e.target.closest('[data-knext],[data-kown]');
  if (kb) {
    const box = kb.closest('.kabbala');
    const ta = box.querySelector('textarea');
    if (kb.dataset.kown !== undefined) { ta.value = ''; ta.placeholder = 'כתבו כאן את הקבלה שלכם'; ta.focus(); return; }
    box.dataset.shift = String(Number(box.dataset.shift || 0) + 1);
    ta.value = kabbalaFor(Number(box.dataset.kseed), Number(box.dataset.shift));
    return;
  }
  const kd = e.target.closest('[data-kdel]');
  if (kd) {
    const m = location.hash.match(/^#\/c\/([\w-]+)/);
    if (!m || !confirm('למחוק את הקבלה הזו?')) return;
    try { await data.deleteKabbala(m[1], kd.dataset.kdel); kd.closest('li').remove(); } catch (err) { alert(err.message); }
    return;
  }
  const si = e.target.closest('[data-signin]');
  if (si) {
    si.disabled = true;
    try { await data.signIn(); } catch (err) {
      si.insertAdjacentHTML('afterend', `<p class="error" style="margin-top:12px">${v.esc(err.message)}</p>`);
    }
    si.disabled = false;
    return;
  }
  if (e.target.closest('[data-signout]')) { await data.signOut(); go('/'); return; }
  const ga = e.target.closest('[data-goal-add]');
  if (ga) {
    const inp = document.querySelector('[name=goal_books]');
    inp.value = Math.min(1000, (Number(inp.value) || 0) + Number(ga.dataset.goalAdd));
    return;
  }
  const hd = e.target.closest('[data-hide]');
  if (hd) {
    hd.disabled = true;
    try { await data.setHidden(hd.dataset.hide, hd.dataset.v === '1'); render(); } catch (err) { hd.disabled = false; alert(err.message); }
    return;
  }
  const dl = e.target.closest('[data-del]');
  if (dl) {
    if (!confirm(`למחוק לגמרי את הגיוס "${dl.dataset.title}"? אי אפשר לבטל את המחיקה.`)) return;
    dl.disabled = true; dl.textContent = 'מוחק…';
    try { await data.deleteCampaign(dl.dataset.del); render(); } catch (err) { dl.disabled = false; dl.textContent = 'מחיקה'; alert(err.message); }
    return;
  }
  const sc = e.target.closest('[data-scroll]');
  if (sc) {
    e.preventDefault();
    document.querySelector(sc.getAttribute('href'))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  const f = e.target.closest('[data-fs]');
  if (f) {
    fs = Math.max(18, Math.min(44, fs + Number(f.dataset.fs)));
    document.querySelector('.reader .page')?.style.setProperty('--fs', `${fs}px`);
    try { localStorage.setItem(FS_KEY, String(fs)); } catch { /* אין אחסון */ }
    return;
  }
  // סימון "קראתי" מהעמוד האישי, למי שקורא מספר משלו
  const md = e.target.closest('[data-mdone]');
  if (md) {
    const m = location.hash.match(/^#\/t\/([\w.-]+)$/);
    if (!m) return;
    const all = md.dataset.mdone === 'all'; const n = Number(md.dataset.n || 1);
    if (all && n > 1 && !confirm(`לסמן שכל ה־${n} נאמרו?`)) return;
    const was = md.textContent; md.disabled = true; md.textContent = 'רגע…';
    try {
      const res = await data.markDone(m[1], all ? undefined : Number(md.dataset.mdone));
      const cm = await data.getCommitment(m[1]);
      confetti(res?.goalReached || res?.booksCompleted?.length ? 320 : 160);
      celebrate(res, cm.c);
      const y = scrollY; await render(); scrollTo(0, y);
    } catch (err) {
      console.error(err);
      md.disabled = false; md.textContent = was;
      md.insertAdjacentHTML('afterend', '<p class="error">הסימון לא נשמר. נסו שוב.</p>');
    }
    return;
  }
  const d = e.target.closest('[data-done]');
  if (d) {
    const m = location.hash.match(/^#\/r\/([\w.-]+)\/(\d+)$/);
    if (!m) return;
    d.disabled = true; d.textContent = 'רגע…';
    try {
      const res = await data.markDone(m[1], Number(d.dataset.done));
      const cm = await data.getCommitment(m[1]);
      confetti(res?.goalReached || res?.booksCompleted?.length ? 320 : 160);
      celebrate(res, cm.c);
      render();
    } catch (err) {
      console.error(err);
      d.disabled = false; d.textContent = 'סיימתי ✓';
      d.insertAdjacentHTML('afterend', '<p class="error">הסימון לא נשמר. נסו שוב.</p>');
    }
  }
  if (e.target.closest('[data-close]') || e.target.id === 'modal') closeModal();
});

// ---------- פרשנים ----------
const sheetState = { key: COMMENTATORS[0].key, ch: 0, parts: [] };
function openSheet() {
  const sh = document.getElementById('sheet');
  if (!sh) return;
  sheetState.parts = JSON.parse(sh.dataset.parts);
  sheetState.ch = sheetState.parts[0].ch;
  sheetState.key = sh.querySelector('[data-cm].on')?.dataset.cm || COMMENTATORS[0].key;
  sh.hidden = false; document.body.classList.add('noscroll');
  loadComm();
}
function closeSheet() {
  document.querySelectorAll('.sheet').forEach((sh) => { sh.hidden = true; });
  document.body.classList.remove('noscroll');
}
async function loadComm() {
  const body = document.getElementById('sheet-body');
  const { key, ch } = sheetState;
  const part = sheetState.parts.find((p) => p.ch === ch);
  body.innerHTML = '<p class="loading" style="padding:30px">טוען פירוש…</p>';
  try {
    const verses = await fetchCommentary(key, ch);
    if (sheetState.key !== key || sheetState.ch !== ch) return;
    const from = part.from || 1; const to = part.to || verses.length;
    const html = verses.slice(from - 1, to).map((cs, i) => (cs.length
      ? `<div class="cv"><span class="cv-n">${hebNum(from + i).replace(/["']/g, '')}</span><div>${cs.map((x) => `<p>${x}</p>`).join('')}</div></div>` : '')).join('');
    body.innerHTML = html || '<p class="muted center">לפרשן הזה אין פירוש על הפסוקים האלה. נסו פרשן אחר.</p>';
    body.scrollTop = 0;
  } catch {
    body.innerHTML = '<p class="error">לא הצלחנו לטעון את הפירוש. בדקו את החיבור ונסו שוב.</p>';
  }
}

// ---------- חגיגות ----------
const modal = document.getElementById('modal');
function openModal(title, text, btn = 'אמן') {
  modal.querySelector('h2').textContent = title;
  modal.querySelector('p').textContent = text;
  modal.querySelector('button').textContent = btn;
  modal.classList.add('open');
  setTimeout(() => modal.querySelector('button').focus(), 50);
}
function closeModal() { modal.classList.remove('open'); }
addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeModal(); closeSheet(); } });

function celebrate(res, c) {
  if (!res || !res.n) return;
  const ded = `${c.dedication_type} ${c.names}`;
  let msg = null;
  if (res.goalReached) msg = ['הגיוס הושלם!', `הושלמו כל ${c.goal_books} ספרי התהילים ${ded}. יהי רצון שהתפילות יתקבלו ברחמים.`];
  else if (res.booksCompleted?.length) msg = ['נסגר ספר תהילים שלם!', `ספר מס׳ ${res.booksCompleted.join(', ')} הושלם ${ded}. תודה שהיית חלק.`];
  else if (res.holderComplete) msg = [`החלק של ${res.holderName} הושלם!`, `כל מה שלקח/ה ${res.holderName} נאמר ${ded}. יישר כוח!`];
  else if (res.readerComplete) msg = ['תזכו למצוות!', `סיימת את כל מה שלקחת. יהי רצון שתפילתך תתקבל ברחמים ${ded}.`];
  if (msg) {
    const U = perBook(c.scheme); const r = Math.min(100, (c.done_units / (c.goal_books * U)) * 100);
    const ms = v.nextMilestone(c);
    msg[1] += `\n\nהגיוס עומד עכשיו על ${v.pctTxt(r)}%.${ms ? ` ${ms.text}!` : ''}`;
    setTimeout(() => openModal(...msg), 900);
  }
}

const cv = document.getElementById('cf');
const ctx = cv.getContext('2d');
function confetti(count = 160) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const dpr = devicePixelRatio || 1;
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const colors = ['#d9b56a', '#b0862f', '#24477f', '#8fb0e6', '#ffffff'];
  const ps = Array.from({ length: count }, () => ({
    x: innerWidth / 2 + (Math.random() - 0.5) * 160, y: innerHeight * 0.6,
    vx: (Math.random() - 0.5) * 15, vy: -Math.random() * 17 - 6,
    r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3,
    w: 6 + Math.random() * 6, h: 4 + Math.random() * 6, c: colors[(Math.random() * colors.length) | 0],
  }));
  let t = 0;
  (function frame() {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of ps) {
      p.vy += 0.35; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.restore();
    }
    if (++t < 160) requestAnimationFrame(frame); else ctx.clearRect(0, 0, innerWidth, innerHeight);
  })();
}

const top = document.getElementById('top');
const drawTop = (u) => { const h = v.topBar(u, data.isAdmin(u), data.hasLog()); if (top.innerHTML !== h) top.innerHTML = h; };
drawTop(null);
// כשמצב ההתחברות מתברר או משתנה, מציירים מחדש רק אם העמוד צויר למשתמש אחר
data.onUser((u) => {
  drawTop(u);
  if ((u?.uid || null) !== shownUid) render();
});

window.addEventListener('hashchange', () => { closeModal(); closeSheet(); render(); });
render();
