// קוד סריקה ותמונת שיתוף לגיוס
import qrcode from 'qrcode-generator';
import { T, LANG } from './i18n.js';

function makeQr(text) {
  const q = qrcode(0, 'M');
  q.addData(text);
  q.make();
  return q;
}

// קוד סריקה כ־SVG (להדפסה ולמסך)
export function qrSvg(text) {
  const q = makeQr(text); const n = q.getModuleCount();
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + 4} ${r + 4}h1v1h-1z`;
  return `<svg class="qr" viewBox="0 0 ${n + 8} ${n + 8}" role="img" aria-label="${T("קוד סריקה לגיוס")}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#173a74"/></svg>`;
}

function drawQr(ctx, text, x, y, size) {
  const q = makeQr(text); const n = q.getModuleCount();
  const pad = 4; const cell = size / (n + pad * 2);
  ctx.fillStyle = '#fff';
  ctx.fillRect(x, y, size, size);
  ctx.fillStyle = '#173a74';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (q.isDark(r, c)) ctx.fillRect(Math.floor(x + (c + pad) * cell), Math.floor(y + (r + pad) * cell), Math.ceil(cell), Math.ceil(cell));
  }
}

// שבירת טקסט לשורות לפי רוחב
function lines(ctx, text, maxW, max = 3) {
  const words = String(text).split(/\s+/); const out = []; let cur = '';
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(t).width > maxW && cur) { out.push(cur); cur = w; } else cur = t;
  }
  if (cur) out.push(cur);
  if (out.length > max) { out.length = max; out[max - 1] += '…'; }
  return out;
}

const loadImg = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

function candle(ctx, x, y, s) {
  // גוף הנר
  const g = ctx.createLinearGradient(x - 14 * s, 0, x + 14 * s, 0);
  g.addColorStop(0, '#efe4c8'); g.addColorStop(0.5, '#fffaf0'); g.addColorStop(1, '#e4d5b0');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.roundRect(x - 14 * s, y, 28 * s, 70 * s, 4 * s); ctx.fill();
  ctx.fillStyle = '#3a2a10'; ctx.fillRect(x - 1.5 * s, y - 8 * s, 3 * s, 9 * s);
  // הילה
  const h = ctx.createRadialGradient(x, y - 26 * s, 2, x, y - 26 * s, 60 * s);
  h.addColorStop(0, '#ffd77a99'); h.addColorStop(1, '#ffd77a00');
  ctx.fillStyle = h; ctx.beginPath(); ctx.arc(x, y - 26 * s, 60 * s, 0, Math.PI * 2); ctx.fill();
  // להבה
  const f = ctx.createLinearGradient(0, y - 50 * s, 0, y - 6 * s);
  f.addColorStop(0, '#ffcf4d'); f.addColorStop(0.6, '#ff9d2e'); f.addColorStop(1, '#d4541c');
  ctx.fillStyle = f;
  ctx.beginPath();
  ctx.moveTo(x, y - 52 * s);
  ctx.bezierCurveTo(x + 14 * s, y - 32 * s, x + 11 * s, y - 8 * s, x, y - 7 * s);
  ctx.bezierCurveTo(x - 11 * s, y - 8 * s, x - 14 * s, y - 32 * s, x, y - 52 * s);
  ctx.fill();
}

// תמונת שיתוף 1080×1350: הקדשה, כותרת, התקדמות וקוד סריקה
export async function drawShareImage(cv, { c, photo, link, pct, line2, cd }) {
  const ctx = cv.getContext('2d');
  const W = 1080; const H = 1350;
  cv.width = W; cv.height = H;
  try { await document.fonts.load('900 60px "Frank Ruhl Libre"'); await document.fonts.load('700 30px "Assistant"'); } catch { /* בלי גופן */ }
  const serif = '"Frank Ruhl Libre", serif'; const sans = '"Assistant", sans-serif';
  ctx.direction = LANG === 'he' ? 'rtl' : 'ltr'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';

  // רקע: שמיים חמים
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#2459a8'); bg.addColorStop(0.55, '#3f7bc8'); bg.addColorStop(1, '#faf6ee');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  // כוכבים
  ctx.fillStyle = '#ffffff22';
  for (let i = 0; i < 70; i++) { const sx = (i * 397) % W; const sy = (i * 211) % 700; ctx.beginPath(); ctx.arc(sx, sy, (i % 3) + 1.2, 0, Math.PI * 2); ctx.fill(); }

  // כרטיס
  const cx = 70; const cy = 90; const cw = W - 140; const ch = H - 160;
  ctx.shadowColor = '#0b1f4466'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 14;
  ctx.fillStyle = '#fffdf8';
  ctx.beginPath(); ctx.roundRect(cx, cy, cw, ch, 48); ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = '#e3c27a'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.roundRect(cx + 18, cy + 18, cw - 36, ch - 36, 34); ctx.stroke();

  let y = cy + 90;
  const mid = W / 2;
  const ner = c.dedication_type === 'לעילוי נשמת';
  const img = photo ? await loadImg(photo) : null;
  if (img || ner) {
    const r = 92;
    const px = img && ner ? mid + 70 : mid;
    if (img) {
      ctx.save(); ctx.beginPath(); ctx.arc(px, y + r, r, 0, Math.PI * 2); ctx.clip();
      const k = Math.max((2 * r) / img.width, (2 * r) / img.height);
      ctx.drawImage(img, px - (img.width * k) / 2, y + r - (img.height * k) / 2, img.width * k, img.height * k);
      ctx.restore();
      ctx.strokeStyle = '#c99a35'; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(px, y + r, r + 3, 0, Math.PI * 2); ctx.stroke();
    }
    if (ner) candle(ctx, img ? mid - 110 : mid, y + 80, 1.6);
    y += 2 * r + 70;
  } else y += 10;

  // הקדשה
  ctx.fillStyle = '#9f7419'; ctx.font = `700 40px ${sans}`;
  ctx.fillText(T(c.dedication_type), mid, y); y += 74;
  ctx.fillStyle = '#173a74'; ctx.font = `900 68px ${serif}`;
  for (const l of lines(ctx, c.names, cw - 140, 2)) { ctx.fillText(l, mid, y); y += 80; }
  if (c.dedication_type === 'לרפואת') { ctx.fillStyle = '#9f7419'; ctx.font = `600 32px ${sans}`; ctx.fillText(`${T("בתוך שאר חולי ישראל")}`, mid, y - 18); y += 30; }
  if (ner) { ctx.fillStyle = '#9f7419'; ctx.font = `600 32px ${sans}`; ctx.fillText(`${T("ת.נ.צ.ב.ה")}`, mid, y - 18); y += 30; }

  // כותרת
  ctx.fillStyle = '#2b2a26'; ctx.font = `700 42px ${serif}`;
  for (const l of lines(ctx, c.title, cw - 160, 2)) { ctx.fillText(l, mid, y + 10); y += 54; }
  y += 26;

  // התקדמות
  const bw = cw - 200; const bx = mid - bw / 2;
  ctx.fillStyle = '#ead9aa'; ctx.beginPath(); ctx.roundRect(bx, y, bw, 26, 13); ctx.fill();
  const fw = Math.max(pct > 0 ? 26 : 0, (bw * Math.min(100, pct)) / 100);
  if (fw) {
    const gg = ctx.createLinearGradient(bx + bw - fw, 0, bx + bw, 0);
    gg.addColorStop(0, '#f0cf7a'); gg.addColorStop(1, '#d8a93f');
    ctx.fillStyle = gg; ctx.beginPath(); ctx.roundRect(bx + bw - fw, y, fw, 26, 13); ctx.fill();
  }
  y += 82;
  ctx.fillStyle = '#9f7419'; ctx.font = `900 64px ${serif}`;
  ctx.fillText(`${pct > 0 && pct < 1 ? pct.toFixed(1) : Math.floor(pct)}${T("% מהיעד")}`, mid, y); y += 52;
  ctx.fillStyle = '#5d5a52'; ctx.font = `600 32px ${sans}`;
  if (line2) { ctx.fillText(line2, mid, y); y += 44; }
  if (cd) { ctx.fillStyle = '#b4441e'; ctx.font = `700 32px ${sans}`; ctx.fillText(cd, mid, y); y += 44; }

  // קוד סריקה
  const qs = 250; const qy = cy + ch - qs - 92;
  drawQr(ctx, link, mid - qs / 2, qy, qs);
  ctx.strokeStyle = '#e3c27a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(mid - qs / 2 - 8, qy - 8, qs + 16, qs + 16, 18); ctx.stroke();
  ctx.fillStyle = '#173a74'; ctx.font = `800 36px ${sans}`;
  ctx.fillText(`${T("סרקו, קחו פרק והצטרפו")}`, mid, qy + qs + 56);
  return cv;
}

export const canvasBlob = (cv) => new Promise((ok) => cv.toBlob(ok, 'image/png'));

// הקטנת תמונה שנבחרה מהטלפון לתמונה קטנה לשמירה
export async function shrinkPhoto(file, max = 560) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImg(url);
    if (!img) throw new Error('bad image');
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const cv = document.createElement('canvas');
    cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    let q = 0.85; let out = cv.toDataURL('image/jpeg', q);
    while (out.length > 300000 && q > 0.4) { q -= 0.1; out = cv.toDataURL('image/jpeg', q); }
    return out;
  } finally { URL.revokeObjectURL(url); }
}
