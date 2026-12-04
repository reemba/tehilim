// שכבת הנתונים מול Firestore.
//
// campaigns/{c}                 גיוס: הגדרות, מונים, dmap (מה נאמר בכל ספר), hs (סיכום מחזיקים)
// campaigns/{c}/holders/{h}     "מחזיק" = שגריר, או 'open' = המאגר הכללי למצטרפים ישירות.
//                               ranges = טווחי היחידות שלו; u = מצב כל יחידה שנלקחה ע"י קורא
// campaigns/{c}/commitments/{t} עמוד אישי של קורא (נקרא רק לפי מזהה)
// campaigns/{c}/joins/{id}      רשימה ציבורית של מי שהצטרף
import { initializeApp } from 'firebase/app';
import {
  getFirestore, connectFirestoreEmulator, doc, getDoc, collection, getDocs,
  query, orderBy, limit, runTransaction, increment, serverTimestamp, writeBatch, where, updateDoc, setDoc, deleteField, deleteDoc, onSnapshot,
} from 'firebase/firestore';
import { firebaseConfig } from './config.js';
import { perBook, MAX_AMB_BOOKS } from './units.js';
import { T } from './i18n.js';

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') {
  connectFirestoreEmulator(db, location.hostname, 8080);
}

// ---------- התחברות (רק למי שפותח ומנהל גיוסים) ----------
// מנהל האתר. אותה כתובת מופיעה גם בכללי האבטחה, ושם נעשית הבדיקה האמיתית.
// טביעת אצבע (SHA-256) של כתובות המנהלים, ולא הכתובות עצמן. אותה רשימה בכללי האבטחה, ושם נעשית הבדיקה האמיתית.
const ADMIN_HASHES = ['fcaba896fd201ff37163d7a8113ca95203c939688a7f1a5dfc0008f8018ecf9e', '8105e3ddb51bc162f9450b2e3ccf160c480a7057dffe7e1cc86781ba94978fbe'];
let adminNow = false;
async function checkAdmin(u) {
  if (!u?.email || !u.emailVerified || !crypto?.subtle) return false;
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(u.email.toLowerCase()));
  return ADMIN_HASHES.includes([...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join(''));
}
const LOCAL = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
const SIGNED_KEY = 'tehillim-signed';
let user = null;
let authMod = null;
let authP = null;
const listeners = new Set();
function loadAuth() {
  return (authP ||= import('./auth.js').then(async (m) => {
    await m.init(app, LOCAL, async (u) => {
      adminNow = await checkAdmin(u).catch(() => false);
      user = u;
      try { if (u) localStorage.setItem(SIGNED_KEY, '1'); else localStorage.removeItem(SIGNED_KEY); } catch { /* אין אחסון */ }
      listeners.forEach((f) => f(u));
    });
    authMod = m;
    return m;
  }));
}
// מכשיר שלא התחבר אף פעם לא טוען את ההתחברות בכלל, עד שצריך אותה
let signedBefore = false;
try { signedBefore = !!localStorage.getItem(SIGNED_KEY); } catch { /* אין אחסון */ }
if (signedBefore || (LOCAL && !location.search.includes('lazy'))) loadAuth();
// מחכה למצב ההתחברות רק אם המכשיר כבר התחבר בעבר
export const authReady = signedBefore ? loadAuth().then(() => {}, () => {}) : Promise.resolve();
// עמודים שדורשים התחברות: טוענים ומחכים
export const needAuth = () => loadAuth().then(() => {}, () => {});
export const onUser = (f) => listeners.add(f);
export const currentUser = () => user;
export const isAdmin = (u = user) => !!u && u === user && adminNow;
export const canEdit = (c, u = user) => !!u && (c.owner === u.uid || isAdmin(u));

export async function signIn() {
  const m = authMod || await loadAuth();
  try {
    await m.popup();
  } catch (e) {
    if (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request') return;
    if (e.code === 'auth/popup-blocked') throw new UserError(`${T("הדפדפן חסם את חלון ההתחברות. אפשרו חלונות קופצים ונסו שוב.")}`);
    if (e.code === 'auth/unauthorized-domain') throw new UserError(`${T("ההתחברות עוד לא הופעלה לכתובת הזו של האתר (auth/unauthorized-domain).")}`);
    if (e.code === 'auth/operation-not-allowed' || e.code === 'auth/configuration-not-found') throw new UserError(`${T("ההתחברות עם גוגל עוד לא הופעלה ב-Firebase ({0}).", [e.code])}`);
    throw new UserError(`${T("ההתחברות לא הצליחה ({0}). אם פתחתם מתוך וואטסאפ, נסו לפתוח את האתר בדפדפן רגיל.", [e.code || e.message])}`);
  }
}
export const signOut = async () => { const m = authMod || await loadAuth(); return m.out(); };

export const HOLD_MS = 24 * 60 * 60 * 1000; // יחידה שלא סומנה חוזרת למאגר אחרי 24 שעות
export const OPEN = 'open';

const ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789';
const rid = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => ALPHABET[b % 32]).join('');

const campRef = (slug) => doc(db, 'campaigns', slug);
const holderRef = (slug, h) => doc(db, 'campaigns', slug, 'holders', h);

async function withRetry(fn, attempts = 8) {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (e) {
      const retryable = ['permission-denied', 'aborted', 'failed-precondition', 'unavailable'].includes(e.code);
      if (!retryable || i >= attempts - 1) throw e;
      await new Promise((r) => setTimeout(r, 100 * 2 ** Math.min(i, 4) * (0.5 + Math.random())));
    }
  }
}

export class UserError extends Error {}

// ---------- מצב יחידה ----------
const ms = (ts) => (ts && typeof ts.toMillis === 'function' ? ts.toMillis() : Date.now());
export function unitState(holder, u, now = Date.now()) {
  const e = holder.u?.[u];
  if (!e) return { s: 'free' };
  if (e.s === 'd') return { s: 'done', c: e.c };
  if (now - ms(e.at) > HOLD_MS) return { s: 'expired', c: e.c };
  return { s: 'taken', c: e.c };
}
export function* holderUnits(holder) {
  for (const r of holder.ranges || []) for (let i = 0; i < r.n; i++) yield r.s + i;
}

// ---------- קריאה ----------
export async function getCampaign(slug) {
  const s = await getDoc(campRef(slug));
  return s.exists() ? { ...s.data(), slug: s.id } : null;
}

// עדכונים חיים של הגיוס (כשמישהו מסיים פרק)
export const watchCampaign = (slug, cb) => onSnapshot(campRef(slug), (d) => { if (d.exists()) cb({ ...d.data(), slug: d.id }); }, () => {});

export async function listCampaigns() {
  const s = await getDocs(query(collection(db, 'campaigns'), orderBy('created_at', 'desc'), limit(24)));
  return s.docs.map((d) => ({ ...d.data(), slug: d.id })).filter((c) => !c.hidden).slice(0, 20);
}

export async function listHolders(slug) {
  const s = await getDocs(collection(campRef(slug), 'holders'));
  return s.docs.map((d) => ({ ...d.data(), id: d.id }));
}

export async function getHolder(slug, h) {
  const s = await getDoc(holderRef(slug, h));
  return s.exists() ? { ...s.data(), id: s.id } : null;
}

// ההצטרפות האחרונה (להודעה קופצת כשמישהו לוקח עכשיו)
export async function latestJoin(slug) {
  const s = await getDocs(query(collection(campRef(slug), 'joins'), orderBy('created_at', 'desc'), limit(1)));
  return s.docs[0]?.data() || null;
}
export async function recentJoins(slug) {
  const s = await getDocs(query(collection(campRef(slug), 'joins'), orderBy('created_at', 'desc'), limit(8)));
  return s.docs.map((d) => d.data());
}

// ---------- יצירה וניהול ----------
export async function createCampaign(f) {
  if (!user) throw new UserError(`${T("כדי לפתוח גיוס צריך להתחבר.")}`);
  const slug = rid(7);
  await setDoc(campRef(slug), {
    title: f.title, dedication_type: f.dedication_type, names: f.names, description: f.description,
    goal_books: f.goal_books, end_date: f.end_date, scheme: f.scheme,
    next_unit: 0, done_units: 0, people: 0, ambassadors_count: 0, dmap: {}, hs: {},
    owner: user.uid, hidden: false,
    created_at: serverTimestamp(),
  });
  return slug;
}

export const EDITABLE = ['title', 'dedication_type', 'names', 'description', 'goal_books', 'end_date'];

const denied = (e, msg) => { if (e.code === 'permission-denied') throw new UserError(msg); throw e; };

export async function updateCampaign(slug, fields) {
  await updateDoc(campRef(slug), Object.fromEntries(EDITABLE.map((k) => [k, fields[k]])))
    .catch((e) => denied(e, 'אין לכם הרשאה לערוך את הגיוס הזה.'));
}

export async function myCampaigns() {
  await needAuth();
  if (!user) return [];
  const s = await getDocs(query(collection(db, 'campaigns'), where('owner', '==', user.uid)));
  return s.docs.map((d) => ({ ...d.data(), slug: d.id }))
    .sort((a, b) => ms(b.created_at) - ms(a.created_at));
}

// ---------- קבלות טובות ----------
export async function addKabbala(slug, { text, name }) {
  await setDoc(doc(collection(campRef(slug), 'kabbalot')), { text, name, created_at: serverTimestamp() })
    .catch((e) => denied(e, 'השמירה נחסמה במאגר: כנראה שכללי האבטחה החדשים (עם הקבלות הטובות) עוד לא פורסמו ב-Firebase.'));
}
export const KAB_FIRST = 8;
export async function listKabbalot(slug, n = KAB_FIRST) {
  const s = await getDocs(query(collection(campRef(slug), 'kabbalot'), orderBy('created_at', 'desc'), limit(n)));
  return s.docs.map((d) => ({ ...d.data(), id: d.id }));
}
export async function deleteKabbala(slug, id) {
  await deleteDoc(doc(campRef(slug), 'kabbalot', id)).catch((e) => denied(e, 'אין הרשאה למחוק.'));
}

// ---------- מנהל האתר ----------
export async function allCampaigns() {
  const s = await getDocs(query(collection(db, 'campaigns'), orderBy('created_at', 'desc'), limit(300)));
  return s.docs.map((d) => ({ ...d.data(), slug: d.id }));
}

export async function setHidden(slug, hidden) {
  await updateDoc(campRef(slug), { hidden }).catch((e) => denied(e, 'רק מנהל האתר יכול להסתיר גיוס.'));
}

// מחיקה מלאה: הגיוס וכל מה שבתוכו
export async function deleteCampaign(slug) {
  try {
    const refs = [];
    for (const sub of ['holders', 'commitments', 'joins', 'kabbalot']) {
      const s = await getDocs(collection(campRef(slug), sub));
      s.docs.forEach((d) => refs.push(d.ref));
    }
    refs.push(doc(campRef(slug), 'media', 'photo'), doc(campRef(slug), 'stats', 'v'), campRef(slug));
    for (let i = 0; i < refs.length; i += 450) {
      const b = writeBatch(db);
      refs.slice(i, i + 450).forEach((r) => b.delete(r));
      await b.commit();
    }
  } catch (e) { denied(e, 'רק מנהל האתר יכול למחוק גיוס.'); }
}

const newHolder = (kind, name, message, ranges, size) => ({
  kind, name, message, ranges, size, u: {}, done: 0, people: 0, created_at: serverTimestamp(),
});

// שגריר לוקח n יחידות. כשלוקחים ספרים שלמים — מתחילים בתחילת ספר,
// והיחידות שדולגו עוברות למאגר הכללי כדי שלא ייווצרו חורים.
export async function createAmbassador(slug, { name, message, n, wholeBooks }) {
  const id = rid(5);
  await withRetry(() => runTransaction(db, async (t) => {
    const cref = campRef(slug);
    const cs = await t.get(cref);
    if (!cs.exists()) throw new UserError(`${T("הגיוס לא נמצא")}`);
    const c = cs.data();
    const U = perBook(c.scheme);
    if (n < 1 || n > U * MAX_AMB_BOOKS) throw new UserError(`${T("כמות לא תקינה")}`);
    let start = c.next_unit;
    const gap = wholeBooks && start % U ? U - (start % U) : 0;
    const campUpdate = {};
    if (gap) {
      const open = await t.get(holderRef(slug, OPEN));
      const range = { s: start, n: gap };
      if (open.exists()) {
        t.update(holderRef(slug, OPEN), { ranges: [...open.data().ranges, range], size: increment(gap) });
        campUpdate[`hs.${OPEN}.size`] = increment(gap);
      } else {
        t.set(holderRef(slug, OPEN), newHolder('open', 'המאגר הכללי', '', [range], gap));
        campUpdate[`hs.${OPEN}`] = { name: 'המאגר הכללי', kind: 'open', size: gap, done: 0, people: 0 };
      }
      start += gap;
    }
    t.set(holderRef(slug, id), newHolder('amb', name, message, [{ s: start, n }], n));
    t.update(cref, {
      ...campUpdate,
      next_unit: start + n,
      ambassadors_count: increment(1),
      [`hs.${id}`]: { name, kind: 'amb', size: n, done: 0, people: 0 },
    });
  }));
  return id;
}

// שגריר מגדיל את החלק שלו: מקבל עוד יחידות מהסוף של הגיוס (כמו הגדלת יעד בגיוס כספים)
export async function growAmbassador(slug, id, { n, wholeBooks }) {
  let range = null;
  await withRetry(() => runTransaction(db, async (t) => {
    const cref = campRef(slug); const href = holderRef(slug, id);
    const [cs, hs] = [await t.get(cref), await t.get(href)];
    if (!cs.exists() || !hs.exists() || hs.data().kind !== 'amb') throw new UserError(`${T("השגריר לא נמצא")}`);
    const c = cs.data(); const h = hs.data();
    const U = perBook(c.scheme);
    if (n < 1 || n > U * MAX_AMB_BOOKS) throw new UserError(`${T("כמות לא תקינה")}`);
    let start = c.next_unit;
    const gap = wholeBooks && start % U ? U - (start % U) : 0;
    const open = gap ? await t.get(holderRef(slug, OPEN)) : null;
    const campUpdate = {};
    if (gap) {
      const g = { s: start, n: gap };
      if (open.exists()) {
        t.update(holderRef(slug, OPEN), { ranges: [...open.data().ranges, g], size: increment(gap) });
        campUpdate[`hs.${OPEN}.size`] = increment(gap);
      } else {
        t.set(holderRef(slug, OPEN), newHolder('open', 'המאגר הכללי', '', [g], gap));
        campUpdate[`hs.${OPEN}`] = { name: 'המאגר הכללי', kind: 'open', size: gap, done: 0, people: 0 };
      }
      start += gap;
    }
    range = { s: start, n };
    t.update(href, { ranges: [...h.ranges, range], size: increment(n) });
    t.update(cref, { ...campUpdate, next_unit: start + n, [`hs.${id}.size`]: increment(n) });
  }));
  return range;
}

// קורא לוקח count יחידות מתוך מחזיק (שגריר או המאגר הכללי)
export async function take(slug, h, { name, count, want, day }) {
  const token = rid(12);
  let got = 0;
  await withRetry(() => runTransaction(db, async (t) => {
    const cref = campRef(slug);
    const href = holderRef(slug, h);
    const [cs, hs] = [await t.get(cref), await t.get(href)];
    if (!cs.exists()) throw new UserError(`${T("הגיוס לא נמצא")}`);
    const c = cs.data();
    if (!hs.exists() && h !== OPEN) throw new UserError(`${T("השגריר לא נמצא")}`);
    const holder = hs.exists() ? hs.data() : null;
    const now = Date.now();

    const picked = [];
    let grow = null;
    if (day) {
      // יום שלם מהחודש: הספר הראשון שכל הפרקים של היום פנויים בו במאגר הכללי
      const U = perBook(c.scheme);
      const ok = (u) => {
        if (u >= c.next_unit) return h === OPEN;
        if (!holder || !holder.ranges.some((r) => u >= r.s && u < r.s + r.n)) return false;
        const st = unitState(holder, u, now).s;
        return st === 'free' || st === 'expired';
      };
      let units = null;
      for (let b = 0; b < c.goal_books && !units; b++) {
        const us = day.map((ch) => b * U + ch - 1);
        if (us.every(ok)) units = us;
      }
      if (!units) throw new UserError(`${T("היום הזה כבר נלקח בכל הספרים של הגיוס. אפשר לבחור יום אחר.")}`);
      const max = Math.max(...units);
      if (max >= c.next_unit) grow = { s: c.next_unit, n: max - c.next_unit + 1 };
      picked.push(...units);
    }
    if (want !== undefined) {
      // פרק מסוים שנבחר מהרשת
      if (want < c.next_unit) {
        const mine = holder && holder.ranges.some((r) => want >= r.s && want < r.s + r.n);
        if (!mine) throw new UserError(`${T("הפרק הזה כבר לא פנוי. בחרו פרק אחר.")}`);
        const st = unitState(holder, want, now);
        if (st.s !== 'free' && st.s !== 'expired') throw new UserError(`${T("מישהו כבר לקח את הפרק הזה ממש עכשיו. בחרו פרק אחר.")}`);
      } else {
        if (h !== OPEN) throw new UserError(`${T("הפרק הזה כבר לא פנוי. בחרו פרק אחר.")}`);
        // הפרקים שבדרך עוברים למאגר הכללי, כדי שלא יישארו חורים
        grow = { s: c.next_unit, n: want - c.next_unit + 1 };
      }
      picked.push(want);
    }
    if (!day && want === undefined && holder) {
      for (const u of holderUnits(holder)) {
        const st = unitState(holder, u, now);
        if (st.s === 'free' || st.s === 'expired') picked.push(u);
        if (picked.length === count) break;
      }
    }
    if (!day && want === undefined && picked.length < count) {
      if (h !== OPEN) {
        if (!picked.length) throw new UserError(`${T("כל החלק של השגריר כבר חולק. אפשר לקחת מהגיוס הכללי.")}`);
      } else {
        const need = count - picked.length;
        grow = { s: c.next_unit, n: need };
        for (let i = 0; i < need; i++) picked.push(c.next_unit + i);
      }
    }
    got = picked.length;

    const entries = Object.fromEntries(picked.map((u) => [`u.${u}`, { s: 't', c: token, n: name, at: serverTimestamp() }]));
    if (holder) {
      t.update(href, {
        ...entries, people: increment(1),
        ...(grow ? { ranges: [...holder.ranges, grow], size: increment(grow.n) } : {}),
      });
    } else {
      const fresh = newHolder('open', 'המאגר הכללי', '', [grow], grow.n);
      fresh.people = 1;
      fresh.u = Object.fromEntries(picked.map((u) => [u, { s: 't', c: token, n: name, at: serverTimestamp() }]));
      t.set(href, fresh);
    }
    t.set(doc(campRef(slug), 'commitments', token), { name, holder: h, units: picked, created_at: serverTimestamp() });
    t.set(doc(collection(cref, 'joins')), {
      name, n: picked.length, holder_name: h === OPEN ? null : holder.name, created_at: serverTimestamp(),
    });
    t.update(cref, {
      people: increment(1),
      ...(grow ? { next_unit: grow.s + grow.n } : {}),
      ...(holder
        ? { [`hs.${h}.people`]: increment(1), ...(grow ? { [`hs.${h}.size`]: increment(grow.n) } : {}) }
        : { [`hs.${h}`]: { name: 'המאגר הכללי', kind: 'open', size: grow.n, done: 0, people: 1 } }),
    });
  }));
  return { token: `${slug}.${token}`, got };
}

// החלפת יחידה: משחררים את היחידה ומקבלים במקומה את הפנויה הבאה מאותו מחזיק
export async function swapUnit(full, old) {
  const [slug, token] = splitToken(full);
  let fresh = null;
  await withRetry(() => runTransaction(db, async (t) => {
    const cref = campRef(slug);
    const mref = doc(cref, 'commitments', token);
    const ms_ = await t.get(mref);
    if (!ms_.exists()) throw new UserError(`${T("לא נמצא")}`);
    const cm = ms_.data();
    const href = holderRef(slug, cm.holder);
    const [cs, hs] = [await t.get(cref), await t.get(href)];
    const c = cs.data(); const holder = hs.data();
    const e = holder.u?.[old];
    if (!cm.units.includes(old) || !e || e.c !== token || e.s === 'd') throw new UserError(`${T("אפשר להחליף רק חלק שעוד לא סומן.")}`);
    const now = Date.now();
    let pick = null;
    for (const u of holderUnits(holder)) {
      if (cm.units.includes(u)) continue;
      const st = unitState(holder, u, now);
      if (st.s === 'free' || st.s === 'expired') { pick = u; break; }
    }
    let grow = null;
    if (pick === null) {
      if (holder.kind !== 'open') throw new UserError(`${T("אין עוד חלק פנוי אצל השגריר להחלפה.")}`);
      grow = { s: c.next_unit, n: 1 };
      pick = c.next_unit;
    }
    t.update(href, {
      [`u.${old}`]: deleteField(),
      [`u.${pick}`]: { s: 't', c: token, n: cm.name, at: serverTimestamp() },
      ...(grow ? { ranges: [...holder.ranges, grow], size: increment(1) } : {}),
    });
    t.update(mref, { units: cm.units.map((x) => (x === old ? pick : x)) });
    if (grow) t.update(cref, { next_unit: c.next_unit + 1, [`hs.${cm.holder}.size`]: increment(1) });
    fresh = pick;
  }));
  return fresh;
}

function splitToken(full) {
  const i = String(full).indexOf('.');
  return i > 0 ? [full.slice(0, i), full.slice(i + 1)] : [null, null];
}

// העמוד האישי: היחידות שלי ומצב כל אחת
export async function getCommitment(full) {
  const [slug, token] = splitToken(full);
  if (!slug) return null;
  const ms_ = await getDoc(doc(campRef(slug), 'commitments', token));
  if (!ms_.exists()) return null;
  const cm = ms_.data();
  const [c, holder] = await Promise.all([getCampaign(slug), getHolder(slug, cm.holder)]);
  if (!c || !holder) return null;
  const now = Date.now();
  const units = cm.units.map((u) => {
    const st = unitState(holder, u, now);
    let s;
    if (st.c !== token) s = st.s === 'done' || st.s === 'taken' ? 'released' : 'reclaim';
    else s = st.s === 'done' ? 'done' : st.s === 'expired' ? 'reclaim' : 'mine';
    return { u, s, exp: s === 'mine' ? ms(holder.u[u].at) + HOLD_MS : 0 };
  });
  const out = { token: full, name: cm.name, c, holder, units };
  logUnits(out);
  return out;
}

// סימון יחידה (או את כל היחידות שלי) כנאמרה. מחזיר מה הושלם, בשביל החגיגות.
export async function markDone(full, only) {
  const [slug, token] = splitToken(full);
  let res = null;
  await withRetry(() => runTransaction(db, async (t) => {
    const cref = campRef(slug);
    const mref = doc(cref, 'commitments', token);
    const ms_ = await t.get(mref);
    if (!ms_.exists()) throw new UserError(`${T("לא נמצא")}`);
    const cm = ms_.data();
    const href = holderRef(slug, cm.holder);
    const [cs, hs] = [await t.get(cref), await t.get(href)];
    const c = cs.data(); const holder = hs.data();
    const U = perBook(c.scheme);
    const now = Date.now();

    const mark = [];
    let mineLeft = 0;
    for (const u of cm.units) {
      const st = unitState(holder, u, now);
      const mine = st.c === token;
      const markable = (mine && st.s !== 'done') || (!mine && (st.s === 'expired' || st.s === 'free'));
      if (markable && (only === undefined || only === u)) mark.push(u);
      else if (markable) mineLeft++;
    }
    if (!mark.length) { res = { n: 0 }; return; }

    const dm = {};
    for (const u of mark) {
      const b = Math.floor(u / U);
      const key = `b${b}`;
      const cur = dm[key] ?? (c.dmap?.[key] || '0'.repeat(U));
      const k = u % U;
      dm[key] = cur.slice(0, k) + '1' + cur.slice(k + 1);
    }
    const booksCompleted = Object.entries(dm)
      .filter(([k, v]) => !v.includes('0') && (c.dmap?.[k] || '0').includes('0'))
      .map(([k]) => Number(k.slice(1)) + 1);

    t.update(href, {
      ...Object.fromEntries(mark.map((u) => [`u.${u}`, { s: 'd', c: token, n: cm.name, ...(holder.u?.[u]?.c === token && holder.u[u].at ? { t0: holder.u[u].at } : {}), at: serverTimestamp() }])),
      done: increment(mark.length),
    });
    t.update(cref, {
      done_units: increment(mark.length),
      [`hs.${cm.holder}.done`]: increment(mark.length),
      ...Object.fromEntries(Object.entries(dm).map(([k, v]) => [`dmap.${k}`, v])),
    });

    const goal = c.goal_books * U;
    res = {
      n: mark.length,
      readerComplete: mineLeft === 0,
      holderComplete: holder.kind === 'amb' && holder.done + mark.length >= holder.size,
      holderName: holder.name,
      booksCompleted,
      goalReached: c.done_units < goal && c.done_units + mark.length >= goal,
    };
  }));
  return res;
}

// ---------- תמונה לגיוס (נשמרת כתמונה קטנה בתוך המאגר) ----------
const photoRef = (slug) => doc(campRef(slug), 'media', 'photo');
export async function getPhoto(slug) {
  try { const d = await getDoc(photoRef(slug)); return d.exists() ? d.data().img : null; } catch { return null; }
}
export async function setPhoto(slug, img) {
  try {
    if (img) await setDoc(photoRef(slug), { img, updated_at: serverTimestamp() });
    else await deleteDoc(photoRef(slug));
  } catch (e) {
    if (e?.code === 'permission-denied') throw new UserError(`${T("שמירת התמונה נחסמה. כנראה שכללי האבטחה החדשים עוד לא פורסמו.")}`);
    throw e;
  }
}

// ---------- הקישורים האישיים של המכשיר הזה (בשביל תזכורת בדף הבית) ----------
// כאן נשמרים רק קישורים שעוד יש בהם חלקים פתוחים. מה שכבר נקרא נשמר ביומן שלמטה.
const MINE_KEY = 'tehillim-mine';
export function rememberToken(full) {
  try {
    const list = JSON.parse(localStorage.getItem(MINE_KEY) || '[]').filter((t) => t !== full);
    list.unshift(full);
    localStorage.setItem(MINE_KEY, JSON.stringify(list.slice(0, 12)));
  } catch { /* אין אחסון */ }
}
export function forgetToken(full) {
  try {
    const list = JSON.parse(localStorage.getItem(MINE_KEY) || '[]').filter((t) => t !== full);
    localStorage.setItem(MINE_KEY, JSON.stringify(list));
  } catch { /* אין אחסון */ }
}
// החלקים שעוד מחכים לקריאה, מכל הקישורים ששמורים במכשיר
export async function pendingMine() {
  let list = [];
  try { list = JSON.parse(localStorage.getItem(MINE_KEY) || '[]').slice(0, 4); } catch { return []; }
  const out = await Promise.all(list.map((t) => getCommitment(t).catch(() => null)));
  return out.filter(Boolean).map((cm) => {
    const open = cm.units.filter((x) => x.s === 'mine' || x.s === 'reclaim');
    if (!open.length) forgetToken(cm.token);
    return { cm, open, exp: Math.min(...open.map((x) => x.exp || Infinity)) };
  }).filter((x) => x.open.length);
}

// ---------- יומן "מה קראתי" (נשמר רק במכשיר, בלי קריאות למאגר) ----------
// { [slug]: { t: כותרת, d: הקדשה, s: שיטה, at, u: { [יחידה]: [קישור, נאמר 0/1, מתי] } } }
const LOG_KEY = 'tehillim-log';
export function readLog() {
  try { return JSON.parse(localStorage.getItem(LOG_KEY) || '{}') || {}; } catch { return {}; }
}
export const hasLog = () => Object.values(readLog()).some((e) => Object.keys(e.u || {}).length);
function logUnits(cm) {
  try {
    const log = readLog(); const { c } = cm; const now = Date.now();
    const e = log[c.slug] ||= { u: {} };
    Object.assign(e, { t: c.title, d: `${c.dedication_type} ${c.names}`, s: c.scheme, at: now });
    for (const x of cm.units) {
      const prev = e.u[x.u];
      if (x.s === 'released') { if (prev && prev[0] === cm.token && !prev[1]) delete e.u[x.u]; continue; }
      if (prev?.[1] && prev[0] !== cm.token) continue;
      const d = x.s === 'done' ? 1 : 0;
      e.u[x.u] = [cm.token, d, d && !prev?.[1] ? now : prev?.[2] || now];
    }
    // שומרים עד 40 גיוסים אחרונים
    const keep = Object.entries(log).sort(([, a], [, b]) => (b.at || 0) - (a.at || 0)).slice(0, 40);
    localStorage.setItem(LOG_KEY, JSON.stringify(Object.fromEntries(keep)));
  } catch { /* אין אחסון */ }
}

// ניקוי היומן במכשיר: מה שכבר לא שייך לקורא בגיוס (למשל אחרי איפוס או ניקוי בידי מי שפתח את הגיוס) יורד.
// לא נוגעים ברשומות מהדקות האחרונות, כי רשימת המחזיקים עלולה להיות שמורה מלפני הלקיחה.
export function pruneLog(slug, holders) {
  try {
    const log = readLog(); const e = log[slug]; if (!e?.u) return;
    const held = new Map();
    for (const h of holders) for (const [k, x] of Object.entries(h.u || {})) if (x?.c) held.set(Number(k), x.c);
    const fresh = Date.now() - 5 * 60 * 1000;
    let changed = false;
    for (const [k, [tok, , at]] of Object.entries(e.u)) {
      if ((at || 0) > fresh) continue;
      if (held.get(Number(k)) !== tok) { delete e.u[k]; changed = true; }
    }
    if (!changed) return;
    if (!Object.keys(e.u).length) delete log[slug];
    localStorage.setItem(LOG_KEY, JSON.stringify(log));
  } catch { /* אין אחסון */ }
}

// ---------- השם שלי (כדי לא להקליד שוב) ----------
const ME_KEY = 'tehillim-me';
export function myPrefs() { try { return JSON.parse(localStorage.getItem(ME_KEY) || '{}') || {}; } catch { return {}; } }
export function saveMyPrefs(name, anon) {
  try { localStorage.setItem(ME_KEY, JSON.stringify({ n: anon ? (myPrefs().n || '') : name, a: anon ? 1 : 0 })); } catch { /* אין אחסון */ }
}

// ---------- ניהול: מי הצטרף, דרך מי, ומה המצב של כל אחד ----------
// הכול נבנה מהמחזיקים (ובהם מצב כל יחידה). שמות שחסרים ברשומות ישנות נקראים מהעמוד האישי.
export async function campaignReaders(slug, holders, only, { names = true } = {}) {
  const now = Date.now();
  const byTok = new Map();
  for (const h of holders) {
    if (only && h.id !== only) continue;
    for (const [k, e] of Object.entries(h.u || {})) {
      if (!e?.c) continue;
      let r = byTok.get(e.c);
      if (!r) { r = { token: e.c, name: e.n || '', holder: h.id, holderName: h.kind === 'open' ? null : h.name, units: [] }; byTok.set(e.c, r); }
      const at = ms(e.at);
      const st = e.s === 'd' ? 'done' : now - at > HOLD_MS ? 'late' : 'reading';
      r.units.push({ u: Number(k), st, at, t0: e.t0 ? ms(e.t0) : (e.s === 'd' ? null : at) });
    }
  }
  const missing = names ? [...byTok.values()].filter((r) => !r.name).slice(0, 300) : [];
  await Promise.all(missing.map(async (r) => {
    try { const d = await getDoc(doc(campRef(slug), 'commitments', r.token)); if (d.exists()) { r.name = d.data().name; r.joined = ms(d.data().created_at); } } catch { /* לא נורא */ }
  }));
  const list = [...byTok.values()].map((r) => {
    r.units.sort((a, b) => a.u - b.u);
    const times = r.units.map((x) => x.t0 || x.at).filter(Boolean);
    r.joined ||= times.length ? Math.min(...times) : 0;
    r.done = r.units.filter((x) => x.st === 'done').length;
    r.late = r.units.filter((x) => x.st === 'late').length;
    r.lastDone = Math.max(0, ...r.units.filter((x) => x.st === 'done').map((x) => x.at));
    r.exp = Math.min(...r.units.filter((x) => x.st === 'reading').map((x) => x.at + HOLD_MS), Infinity);
    r.state = r.done === r.units.length ? 'done' : r.late ? 'late' : 'reading';
    r.noName = !r.name;
    r.name ||= 'ללא שם';
    return r;
  });
  return list.sort((a, b) => b.joined - a.joined);
}

// השגרירים שנפתחו מהמכשיר הזה
const AMB_KEY = 'tehillim-amb';
export function rememberAmb(slug, id) {
  try { const l = JSON.parse(localStorage.getItem(AMB_KEY) || '[]'); if (!l.includes(`${slug}/${id}`)) l.unshift(`${slug}/${id}`); localStorage.setItem(AMB_KEY, JSON.stringify(l.slice(0, 30))); } catch { /* אין אחסון */ }
}
export function isMyAmb(slug, id) {
  try { return JSON.parse(localStorage.getItem(AMB_KEY) || '[]').includes(`${slug}/${id}`); } catch { return false; }
}

// ---------- מדידת כניסות: כמה מכשירים נכנסו, וכמה מהם לקחו ----------
// סופרים מכשירים ולא אנשים: אותו אדם משני טלפונים נספר פעמיים. אין כאן שמות.
const statsRef = (slug) => doc(campRef(slug), 'stats', 'v');
const dayKey = () => { const d = new Date(); return `d${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`; };
const flag = (k) => { try { if (localStorage.getItem(k)) return true; localStorage.setItem(k, '1'); return false; } catch { return true; } };
const hasJoinedHere = (slug) => { try { return JSON.parse(localStorage.getItem(MINE_KEY) || '[]').some((t) => t.startsWith(`${slug}.`)); } catch { return false; } };
export function trackVisit(slug, amb) {
  const upd = {};
  if (!flag(`seen:${slug}`)) {
    upd.u = increment(1);
    if (hasJoinedHere(slug) && !flag(`joined:${slug}`)) upd.j = increment(1);
  }
  if (amb && !flag(`seen:${slug}:${amb}`)) upd[`au_${amb}`] = increment(1);
  if (!flag(`seen:${slug}:${dayKey()}`)) upd[dayKey()] = increment(1);
  if (Object.keys(upd).length) setDoc(statsRef(slug), upd, { merge: true }).catch(() => {});
}
export function trackJoin(slug, holder) {
  const upd = {};
  if (!flag(`joined:${slug}`)) upd.j = increment(1);
  if (holder !== OPEN && !flag(`joined:${slug}:${holder}`)) upd[`aj_${holder}`] = increment(1);
  if (Object.keys(upd).length) setDoc(statsRef(slug), upd, { merge: true }).catch(() => {});
}
export async function getStats(slug) {
  try { const d = await getDoc(statsRef(slug)); return d.exists() ? d.data() : {}; } catch { return {}; }
}

// ---------- ניהול הגיוס: איפוס וניקוי (רק מי שפתח את הגיוס, או מנהל האתר) ----------
// איפוס יחידות: היחידה חוזרת להיות פנויה. אם כבר נאמרה, היא יורדת מהספירה.
// הקורא שלקח אותה מאבד אותה מהעמוד האישי; קורא שלא נשאר לו כלום יורד ממספר הקוראים.
const noPerm = (e) => denied(e, T('אין הרשאה. כנראה שכללי האבטחה החדשים (עם האיפוס) עוד לא פורסמו ב-Firebase.'));
// הורדה במונה. בלי "מינוס אפס", שנשמר כשבר ולא כמספר שלם
const dec = (x) => increment(x > 0 ? -x : 0);
export async function resetUnits(slug, units, { dropToken = null } = {}) {
  const holders = await listHolders(slug);
  const owner = (u) => holders.find((h) => (h.ranges || []).some((r) => u >= r.s && u < r.s + r.n));
  const byH = new Map();
  for (const u of new Set(units)) { const h = owner(u); if (h) { if (!byH.has(h.id)) byH.set(h.id, []); byH.get(h.id).push(u); } }
  let count = 0;
  await withRetry(() => runTransaction(db, async (t) => {
    const cref = campRef(slug);
    const cs = await t.get(cref);
    if (!cs.exists()) throw new UserError(`${T("הגיוס לא נמצא")}`);
    const c = cs.data(); const U = perBook(c.scheme);
    const hdocs = new Map();
    for (const id of byH.keys()) { const d = await t.get(holderRef(slug, id)); if (d.exists()) hdocs.set(id, d.data()); }
    // מי הקוראים שנוגעים בדבר
    const toks = new Set(dropToken ? [dropToken] : []);
    for (const [id, us] of byH) for (const u of us) { const e = hdocs.get(id)?.u?.[u]; if (e?.c) toks.add(e.c); }
    const cms = new Map();
    for (const tok of toks) { const d = await t.get(doc(cref, 'commitments', tok)); if (d.exists()) cms.set(tok, d.data()); }
    const gone = new Set(units);
    const camp = {}; let doneAll = 0; let peopleAll = 0; const dm = {};
    count = 0;
    for (const [id, us] of byH) {
      const h = hdocs.get(id); if (!h) continue;
      const upd = {}; let dn = 0;
      for (const u of us) {
        const e = h.u?.[u]; if (!e) continue;
        upd[`u.${u}`] = deleteField(); count++;
        if (e.s === 'd') {
          dn++;
          const key = `b${Math.floor(u / U)}`; const k = u % U;
          const cur = dm[key] ?? (c.dmap?.[key] || '0'.repeat(U));
          dm[key] = cur.slice(0, k) + '0' + cur.slice(k + 1);
        }
      }
      // קוראים של המחזיק הזה שלא נשאר להם כלום
      let pp = 0;
      for (const [tok, cm] of cms) {
        if (cm.holder !== id) continue;
        const left = tok === dropToken ? [] : cm.units.filter((x) => !gone.has(x));
        if (!left.length) pp++;
      }
      if (!Object.keys(upd).length && !pp) continue;
      t.update(holderRef(slug, id), { ...upd, done: dec(dn), people: dec(Math.min(pp, h.people || 0)) });
      camp[`hs.${id}.done`] = dec(dn);
      camp[`hs.${id}.people`] = dec(Math.min(pp, c.hs?.[id]?.people || 0));
      doneAll += dn; peopleAll += Math.min(pp, h.people || 0);
    }
    for (const [tok, cm] of cms) {
      const left = tok === dropToken ? [] : cm.units.filter((x) => !gone.has(x));
      if (!left.length) t.delete(doc(cref, 'commitments', tok));
      else if (left.length !== cm.units.length) t.update(doc(cref, 'commitments', tok), { units: left });
    }
    if (dropToken && !cms.has(dropToken)) { /* אין עמוד אישי: רק היחידות */ }
    t.update(cref, {
      ...camp,
      done_units: dec(Math.min(doneAll, c.done_units || 0)),
      people: dec(Math.min(peopleAll, c.people || 0)),
      ...Object.fromEntries(Object.entries(dm).map(([k, v]) => [`dmap.${k}`, v])),
    });
  })).catch(noPerm);
  return count;
}
// איפוס ספר שלם (מספר ספר מ-1)
export async function resetBook(slug, book) {
  const c = await getCampaign(slug); const U = perBook(c.scheme);
  return resetUnits(slug, Array.from({ length: U }, (_, i) => (book - 1) * U + i));
}
// איפוס כל מה שקורא אחד לקח
export async function resetReader(slug, token) {
  const holders = await listHolders(slug);
  const units = [];
  for (const h of holders) for (const [k, e] of Object.entries(h.u || {})) if (e?.c === token) units.push(Number(k));
  return resetUnits(slug, units, { dropToken: token });
}
// ניקוי מלא: הגיוס חוזר להתחלה, עם אותם פרטים ואותו קישור
export async function resetCampaign(slug) {
  try {
    const refs = [];
    for (const sub of ['holders', 'commitments', 'joins', 'kabbalot']) {
      const s = await getDocs(collection(campRef(slug), sub));
      s.docs.forEach((d) => refs.push(d.ref));
    }
    refs.push(doc(campRef(slug), 'stats', 'v'));
    for (let i = 0; i < refs.length; i += 450) {
      const b = writeBatch(db);
      refs.slice(i, i + 450).forEach((r) => b.delete(r));
      await b.commit();
    }
    await updateDoc(campRef(slug), { next_unit: 0, done_units: 0, people: 0, ambassadors_count: 0, dmap: {}, hs: {} });
  } catch (e) { noPerm(e); }
}
