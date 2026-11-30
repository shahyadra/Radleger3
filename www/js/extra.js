/* ============================================================
   RadLedger — قفل پین ۴ رقمی و راهنمای اولیه (onboarding)
   پین فقط به‌صورت هش (SHA-256 + salt) روی دستگاه نگه‌داری می‌شود و
   در فایل بک‌آپ قرار نمی‌گیرد.
   ============================================================ */
'use strict';

const AWAY_MS = 10000;       // بعد از این مدت دوری از اپ، پین دوباره پرسیده می‌شود
const MAX_TRIES = 5, COOL_MS = 30000;
let PIN = null, pinLock = false, awayAt = 0, extN = 0, pinTries = 0, pinWait = 0, pinBuf = '', pinMode = 'unlock';

// اجرای کاری که اپ را موقتاً ترک می‌کند (اشتراک‌گذاری فایل، انتخاب حساب گوگل) بدون قفل‌شدن هنگام بازگشت
async function ext(fn) {
  extN++;
  try { return await fn(); } finally { setTimeout(() => { extN = Math.max(0, extN - 1); }, 2500); }
}

async function hashPin(p, salt) {
  const data = new TextEncoder().encode(salt + ':' + p);
  if (window.crypto && crypto.subtle) {
    const b = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
    return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  }
  let h = 2166136261; // جایگزین ساده در محیط ناامن
  data.forEach((c) => { h = Math.imul(h ^ c, 16777619) >>> 0; });
  return 'f' + h.toString(16);
}
async function pinLoad() {
  let raw = null;
  try { raw = localStorage.getItem('pin'); } catch (e) { raw = null; }
  if (!raw) raw = await recover('pin');
  try { const p = JSON.parse(raw || 'null'); PIN = p && p.s && p.h ? p : null; } catch (e) { PIN = null; }
}
const pinLocked = () => pinLock;
function pinBoot() {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { awayAt = Date.now(); return; }
    if (PIN && !pinLock && !extN && awayAt && Date.now() - awayAt >= AWAY_MS) lockNow();
  });
  if (PIN) lockNow();
}
function lockNow() {
  if (!PIN) return;
  pinLock = true; pinBuf = ''; sheet();
  pinDraw();
}
function pinDraw(msg) {
  let el = $('#pinov');
  if (!pinLock) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'pinov'; document.body.appendChild(el); }
  const dots = [0, 1, 2, 3].map((i) => `<i class="${i < pinBuf.length ? 'f' : ''}"></i>`).join('');
  const keys = [1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map((k) => (k === '' ? '<span></span>' : `<button onclick="pinKey('${k}')" aria-label="${k}">${typeof k == 'number' ? fa(k) : k}</button>`)).join('');
  el.innerHTML = `<div class=pn><img src=icon.png alt=""><h2>رمز ورود</h2><small>پین ۴ رقمی را وارد کنید</small><div class=dots>${dots}</div><div class=pm>${esc(msg || '')}</div><div class=kpd>${keys}</div>${pinTries >= MAX_TRIES ? '<button class="pri ghost dng" onclick="pinForgot()">پین را فراموش کرده‌ام</button>' : ''}</div>`;
}
async function pinKey(k) {
  if (Date.now() < pinWait) return pinDraw('کمی صبر کنید (' + fa(Math.ceil((pinWait - Date.now()) / 1000)) + ' ثانیه)');
  if (k == '⌫') pinBuf = pinBuf.slice(0, -1); else if (pinBuf.length < 4) pinBuf += k;
  pinDraw();
  if (pinBuf.length < 4) return;
  const ok = (await hashPin(pinBuf, PIN.s)) === PIN.h;
  pinBuf = '';
  if (ok) { pinLock = false; pinTries = 0; pinDraw(); R(); return; }
  pinTries++;
  if (pinTries % MAX_TRIES == 0) pinWait = Date.now() + COOL_MS;
  if (navigator.vibrate) navigator.vibrate(120);
  pinDraw(pinTries % MAX_TRIES == 0 ? 'چند بار اشتباه بود؛ ۳۰ ثانیه صبر کنید' : 'پین اشتباه است');
}
async function pinForgot() {
  if (!confirm('برای حذف پین باید همهٔ اطلاعات برنامه پاک شود (می‌توانید بعداً از بک‌آپ بازیابی کنید). ادامه می‌دهید؟')) return;
  if (!confirm('مطمئن هستید؟ این کار قابل بازگشت نیست.')) return;
  try { localStorage.removeItem('pin'); } catch (e) { /* ignore */ }
  const P = plug('Preferences');
  if (P) { try { await P.remove({ key: 'pin' }); } catch (e) { /* ignore */ } }
  PIN = null; pinLock = false; pinDraw();
  wipeAll(true);
}

/* ---------- تنظیم پین در تنظیمات ---------- */
const vPin = () => `<div class=card><b>قفل برنامه (پین ۴ رقمی)</b><small style="margin-top:6px">${PIN ? 'پین فعال است؛ اگر بیش از ۱۰ ثانیه از اپ خارج شوید، هنگام بازگشت پین پرسیده می‌شود.' : 'با فعال‌کردن پین، ورود به اپ و بازگشت بعد از ۱۰ ثانیه دوری، رمز می‌خواهد.'}</small>${PIN ? `<button class=pri onclick="pinForm('chg')">تغییر پین</button><button class="pri ghost dng" onclick="pinForm('off')">غیرفعال‌کردن پین</button>` : `<button class=pri onclick="pinForm('new')">فعال‌کردن پین</button>`}</div>`;
const pinIn = (id, ph) => `<input id=${id} type=password inputmode=numeric maxlength=4 autocomplete=off placeholder="${ph}" style="text-align:center;letter-spacing:8px">`;
function pinForm(mode) {
  sheet(`<h3>${{ new: 'فعال‌کردن پین', chg: 'تغییر پین', off: 'غیرفعال‌کردن پین' }[mode]}</h3>${mode != 'new' ? pinIn('pc', 'پین فعلی') : ''}${mode != 'off' ? pinIn('pn', 'پین جدید (۴ رقم)') + pinIn('pr', 'تکرار پین جدید') : ''}<button class=pri onclick="pinApply('${mode}')">تأیید</button>`);
}
async function pinApply(mode) {
  const v = (id) => { const e = $('#' + id); return e ? String(e.value).replace(/[۰-۹]/g, (d) => FA.indexOf(d)).replace(/[٠-٩]/g, (d) => AR.indexOf(d)).trim() : ''; };
  if (mode != 'new' && (await hashPin(v('pc'), PIN.s)) !== PIN.h) return toast('پین فعلی اشتباه است');
  if (mode == 'off') {
    try { localStorage.removeItem('pin'); } catch (e) { /* ignore */ }
    const P = plug('Preferences'); if (P) { try { await P.remove({ key: 'pin' }); } catch (e) { /* ignore */ } }
    PIN = null; sheet(); R(); return toast('پین غیرفعال شد');
  }
  const p = v('pn');
  if (!/^\d{4}$/.test(p)) return toast('پین باید دقیقاً ۴ رقم باشد');
  if (p !== v('pr')) return toast('تکرار پین مطابقت ندارد');
  const s = uid() + uid();
  PIN = { s, h: await hashPin(p, s) };
  lsSet('pin', JSON.stringify(PIN));
  sheet(); R(); toast('پین ذخیره شد');
}

/* ---------- راهنمای اولیه ---------- */
let onbOpen = false;
const ONB = [
  { t: 'به RadLedger خوش آمدید', d: 'حضور و غیاب، حقوق، مساعده، کرایه و تسویهٔ نیروهای کارگاه شما در یک جا. ابتدا واحد پولتان را انتخاب کنید:', cur: 1 },
  { t: '۱. نیرو و محل کار را ثبت کنید', d: 'از بخش «نیروها»، نام و دستمزد روزانهٔ هر نفر را وارد کنید. محل کار (پروژه) اختیاری است و برای گزارش هزینهٔ هر پروژه به کار می‌آید.' },
  { t: '۲. هر روز حضور بزنید', d: 'در «تقویم» روز را انتخاب کنید و وضعیت هر نیرو را بزنید. تاخیر، اضافه‌کار و کرایهٔ همان روز را هم همان‌جا بنویسید. اگر نیرو در یک روز چند جا کار کرده، «محل دیگر در همین روز» را بزنید.' },
  { t: '۳. مالی و گزارش', d: 'مساعده و پرداخت‌ها را در «مالی» ثبت کنید؛ مانده حساب هر نیرو به ماه بعد منتقل می‌شود. در «گزارش» می‌توانید بر اساس نیرو یا محل کار، PDF و Excel بگیرید.' },
  { t: '۴. اطلاعاتتان را امن نگه دارید', d: 'از «تنظیمات» می‌توانید پین ۴ رقمی بگذارید و بک‌آپ را در Google Drive خودتان ذخیره کنید تا روی گوشی جدید به‌راحتی برگردد.' },
];
function onbMaybe() {
  if (onbOpen || pinLock || typeof lstate != 'function' || needLock()) return;
  if (db.set.onb || db.workers.length) return;
  onbOpen = true; onbDraw(0);
}
function onbDraw(i) {
  let el = $('#onb');
  if (!el) { el = document.createElement('div'); el.id = 'onb'; document.body.appendChild(el); }
  const x = ONB[i], last = i == ONB.length - 1;
  el.innerHTML = `<div class=ob><img src=icon.png alt=""><h2>${x.t}</h2><p>${x.d}</p>${x.cur ? `<div class=seg>${Object.keys(CURS).map((k) => `<button class="${db.set.cur == k ? 'on2' : ''}" onclick="onbCur('${k}',${i})">${CURS[k].l}</button>`).join('')}</div>` : ''}<div class=dots>${ONB.map((_, j) => `<i class="${j == i ? 'f' : ''}"></i>`).join('')}</div><button class=pri onclick="${last ? 'onbEnd()' : `onbDraw(${i + 1})`}">${last ? 'شروع کنید' : 'بعدی'}</button>${last ? '' : '<button class="pri ghost" onclick="onbEnd()">رد کردن</button>'}</div>`;
}
function onbCur(k, i) { db.set.cur = k; setCur(k); save(); onbDraw(i); }
function onbEnd() {
  db.set.onb = 1; save(); onbOpen = false;
  const el = $('#onb'); if (el) el.remove();
  go('wk');
}

/* ---------- پیام مدیر (پاپ‌آپ) ----------
   پیام‌ها داخل پاسخ امضاشدهٔ سرور می‌آیند (PV.m)؛ بعد از بستن، شناسهٔ آخرین پیام ذخیره می‌شود. */
const safeUrl = (u) => (/^https?:\/\/[^\s"'<>]+$/i.test(String(u || '')) ? u : '');
function msgMaybe() {
  if (pinLock || onbOpen || $('#msgov') || typeof lstate != 'function' || lstate().st != 'active') return;
  const list = ((typeof PV != 'undefined' && PV && PV.m) || []).filter((m) => m && m.id > (L.ms || 0)).sort((a, b) => a.id - b.id);
  if (!list.length) return;
  const m = list[0], u = safeUrl(m.l), el = document.createElement('div');
  el.id = 'msgov';
  el.innerHTML = `<div class=mp role=dialog aria-modal=true><div class=mh>${ic('msg')}<b>پیام از مدیریت</b></div><div class=mt>${esc(m.t)}</div>${u ? `<a class="btn mb" href="${esc(u)}" target=_blank rel=noopener>${esc(m.lb || 'مشاهده')}</a>` : ''}<button class=pri onclick="msgClose(${+m.id})">متوجه شدم</button></div>`;
  document.body.appendChild(el);
}
function msgClose(id) {
  L.ms = Math.max(L.ms || 0, id); lsave();
  const el = $('#msgov'); if (el) el.remove();
  setTimeout(msgMaybe, 150); // پیام بعدی (اگر هست)
}
