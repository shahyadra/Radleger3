/* ============================================================
   RadLedger — سمت کلاینتِ لایسنس (امضای ECDSA، حالت آفلاین، پروفایل)
   ============================================================ */
'use strict';

const RLC = window.RL || {};
const API = (RLC.api || '').replace(/\/+$/, '');
const PUB = RLC.pub || null;
const GRACE = 14 * DAY_MS;         // حداکثر مدت کار آفلاین بدون تأیید سرور
const RECHECK = 30 * 60 * 1000;    // بررسی دوره‌ای هنگامی که اپ باز و فعال است
const FETCH_TIMEOUT = 12000;
const VER = '3.3.0';
const SUP = 'https://t.me/RadOriginal';
const BUY = String(RLC.buy || SUP);   // لینک دکمهٔ «خرید اشتراک» (کانال/پشتیبانی تلگرام)
const FREE_MAX = { w: 5, p: 5 };      // سقف نسخهٔ رایگان: نیرو / محل کار

let L = {}, PV = null, busy = false, poll = 0, recheckTimer = 0;
const lsave = () => lsSet('rl', JSON.stringify(L));
const b64d = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const phoneClean = (s) => String(s).replace(/[۰-۹]/g, (d) => FA.indexOf(d)).replace(/[٠-٩]/g, (d) => AR.indexOf(d)).replace(/[^\d+]/g, '');

async function loadLicense() {
  try { L = JSON.parse(localStorage.getItem('rl') || 'null') || {}; } catch (e) { L = {}; }
  if (!L.name && !L.code) {
    const m = await recover('rl');
    if (m) { try { L = JSON.parse(m) || {}; } catch (e) { L = {}; } }
  }
  if (typeof L != 'object' || Array.isArray(L)) L = {};
}

// کد دستگاه: هش پایدار از شناسهٔ دستگاه (بعد از نصب مجدد/پاک‌شدن داده تغییر نمی‌کند)
async function devCode() {
  if (L.code) return L.code;
  let id = '';
  try { const P = plug('Device'); if (P) { const r = await P.getId(); id = r.identifier || r.uuid || ''; } } catch (e) { /* ignore */ }
  if (!id) id = uid() + uid() + uid();
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('RadLedger|' + id)));
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  L.code = 'RL-' + Array.from(h.slice(0, 8), (b) => A[b % 32]).join('');
  lsave();
  return L.code;
}

async function vfy(r, n) {
  try {
    if (!PUB || !r || !r.p || !r.s) return null;
    const k = await crypto.subtle.importKey('jwk', PUB, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    if (!(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, k, b64d(r.s), new TextEncoder().encode(r.p)))) return null;
    const p = JSON.parse(r.p);
    if (p.c !== L.code || (n && p.n !== n)) return null;
    return p;
  } catch (e) { return null; }
}

async function api(url, opt) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), FETCH_TIMEOUT);
  try { const res = await fetch(url, { ...opt, signal: ac.signal, cache: 'no-store' }); return await res.json(); }
  finally { clearTimeout(t); }
}

// reg=true → ثبت‌نام/به‌روزرسانی پروفایل؛ وگرنه فقط استعلام وضعیت
async function sync(reg) {
  if (!API) return 'cfg';
  await devCode();
  const n = uid() + uid();
  try {
    const r = reg
      ? await api(API + '/api/register', { method: 'POST', body: JSON.stringify({ c: L.code, n, name: L.name, phone: L.phone, biz: L.biz || '', email: L.email || '', ver: VER, ms: L.ms || 0 }) })
      : await api(API + '/api/status?c=' + encodeURIComponent(L.code) + '&n=' + n + '&v=' + VER + '&ms=' + (L.ms || 0));
    if (r && r.error === 'rate limited') return 'rate';
    const p = await vfy(r, n);
    if (!p) return 'bad';
    L.lic = { p: r.p, s: r.s };
    L.seen = Math.max(L.seen || 0, Date.now());
    lsave(); PV = p;
    if (!reg && p.st == 'none' && L.name) return sync(true); // رکورد روی سرور نیست → ثبت خودکار
    return 'ok';
  } catch (e) { return 'net'; }
}

function lstate() {
  if (!API) return { st: 'cfg' };
  if (!L.name || !L.phone) return { st: 'new' };
  const now = Math.max(Date.now(), L.seen || 0); // جلوگیری از عقب‌بردن ساعت
  if (!PV) return { st: 'offline' };
  if (PV.st != 'active') return { st: PV.st, exp: PV.exp };
  if (PV.exp && PV.exp < now) return { st: 'expired', exp: PV.exp };
  if (now - PV.iat > GRACE) return { st: 'recheck' };
  return { st: 'active', exp: PV.exp, plan: PV.plan, graceLeft: GRACE - (now - PV.iat) };
}

/* ---------- نسخهٔ رایگان / اشتراک ---------- */
const isPro = () => lstate().st == 'active';
// ثبت‌نام اجباری است (حالت new)؛ تأیید مدیر لازم نیست. خطای پیکربندی و حساب مسدود هم قفل می‌شوند؛ بقیهٔ حالت‌ها = نسخهٔ رایگان
const needLock = () => ['cfg', 'blocked', 'new'].includes(lstate().st);
const UP = {
  w: ['به سقف نسخهٔ رایگان رسیدید', `در نسخهٔ رایگان می‌توانید حداکثر ${FREE_MAX.w} نیرو ثبت کنید. برای ثبت نیروهای بیشتر، اشتراک تهیه کنید.`],
  p: ['به سقف نسخهٔ رایگان رسیدید', `در نسخهٔ رایگان می‌توانید حداکثر ${FREE_MAX.p} محل کار ثبت کنید. برای ثبت محل‌های بیشتر، اشتراک تهیه کنید.`],
  x: ['خروجی گزارش، ویژهٔ مشترکین است', 'تهیهٔ خروجی PDF و Excel با اشتراک فعال می‌شود. گزارش‌ها را همیشه می‌توانید داخل برنامه مشاهده کنید.'],
};
function upsell(k) {
  const [t, d] = UP[k] || UP.x;
  sheet(`<h3>${fa(t)}</h3><p style="line-height:1.9">${fa(d)}</p><a class="btn pri buy" href="${esc(BUY)}" target=_blank rel=noopener>تهیهٔ اشتراک</a><button class="pri ghost" onclick="sheet()">فعلاً نه</button>`);
}
const freeCnt = () => `نیرو ${fa(db.workers.length)} از ${fa(FREE_MAX.w)} · محل کار ${fa(db.places.length)} از ${fa(FREE_MAX.p)}`;
function vFreeProf() {
  const s = lstate(), st = s.st, reg = !!(L.name && L.phone);
  const msg = st == 'expired' ? 'اشتراک شما به پایان رسیده است. برای تمدید، کد دستگاه را برای پشتیبانی ارسال کنید.' : st == 'recheck' || st == 'offline' ? 'برای به‌روزرسانی وضعیت اشتراک، یک بار به اینترنت متصل شوید.' : 'برای فعال‌سازی اشتراک، کد دستگاه را برای پشتیبانی ارسال کنید.';
  return `<div class=card><b>نسخهٔ رایگان</b><small style="margin-top:6px">${freeCnt()}<br>خروجی PDF و Excel در این نسخه فعال نیست.</small><div class=wr><small>${msg}</small>${reg ? `<small style="margin-top:6px">کد دستگاه (برای فعال‌سازی اشتراک به پشتیبانی بدهید)</small><div class=cd style="font-size:18px">${esc(L.code)}</div>` : ''}</div><a class="btn pri buy" href="${esc(BUY)}" target=_blank rel=noopener>تهیهٔ اشتراک</a>${reg ? `<div class=seg><button onclick="pEdit()">ویرایش مشخصات</button><button onclick="cpCode()">کپی کد</button><button class=on2 onclick="chk()">به‌روزرسانی</button></div>` : `<button class="pri ghost" onclick="pEdit()">تکمیل ثبت‌نام</button>`}</div>`;
}

/* ---------- رابط کاربری لایسنس ---------- */
function pForm(sheetMode) {
  return `<div class=card><b>${L.name ? 'ویرایش مشخصات' : 'ثبت‌نام'}</b><small style="margin-top:6px">${L.name ? 'مشخصات شما برای پشتیبانی ارسال می‌شود.' : 'برای شروع، مشخصات خود را وارد کنید. پس از ثبت‌نام بلافاصله می‌توانید از نسخهٔ رایگان استفاده کنید و نیازی به تأیید نیست.'}</small>
${!L.name && typeof gdSignupBtn == 'function' ? gdSignupBtn() : ''}<label class=fl><span>نام و نام خانوادگی${!L.name && L.pre && L.pre.email ? ' (از حساب گوگل — قابل ویرایش)' : ''}</span><input id=pn placeholder="مثلاً علی رضایی" value="${esc(L.name || (L.pre && L.pre.name) || '')}" autocomplete=name></label><label class=fl><span>شمارهٔ تلفن همراه</span><input id=pp placeholder="مثلاً ۰۹۱۲۱۲۳۴۵۶۷" inputmode=tel value="${esc(L.phone || (L.pre && L.pre.phone) || '')}" autocomplete=tel></label><label class=fl><span>نام شرکت یا کارگاه (اختیاری)</span><input id=pb placeholder="مثلاً گروه برق نیلوفر" value="${esc(L.biz || (L.pre && L.pre.biz) || '')}"></label>
<button class=pri onclick="pSave(${sheetMode ? 1 : 0})">${L.name ? 'ذخیره' : 'ثبت‌نام و ورود'}</button>${sheetMode ? '<button class="pri ghost" onclick="sheet()">انصراف</button>' : ''}${L.name && !sheetMode ? '<button class="pri ghost" onclick="L.edit=0;R()">انصراف</button>' : ''}</div>`;
}
async function pSave(sheetMode) {
  const n = $('#pn').value.trim(), p = phoneClean($('#pp').value), b = $('#pb').value.trim();
  const gEmail = !L.name && L.pre && L.pre.email ? L.pre.email : '';
  const nm = n.length >= 3 || !gEmail ? n : (typeof gdNameFrom == 'function' ? gdNameFrom(n || L.pre.name, gEmail) : n);
  if (nm.length < (gEmail ? 2 : 3)) return toast('لطفاً نام و نام خانوادگی را کامل وارد کنید');
  if (p.replace(/\D/g, '').length < 7) return toast('شمارهٔ تلفن واردشده معتبر نیست');
  Object.assign(L, { name: nm, phone: p, biz: b, edit: 0 }); if (L.pre && L.pre.email) L.email = L.pre.email; delete L.pre; lsave();
  if (sheetMode) sheet();
  toast('در حال ثبت مشخصات…');
  const r = await sync(true);
  toast(r == 'ok' ? 'مشخصات شما ثبت شد' : r == 'net' ? 'اتصال اینترنت برقرار نیست؛ بعداً وضعیت را به‌روزرسانی کنید' : r == 'rate' ? 'تعداد درخواست‌ها زیاد است؛ کمی بعد دوباره تلاش کنید' : 'ارتباط با سرور برقرار نشد');
  R(); startPoll();
}
const pEdit = () => sheet('<h3>ویرایش مشخصات</h3>' + pForm(1));
function cpCode() {
  const c = L.code || '';
  (navigator.clipboard ? navigator.clipboard.writeText(c) : Promise.reject()).then(() => toast('کد دستگاه کپی شد'), () => toast(c));
}
async function chk() {
  if (busy) return;
  busy = true; toast('در حال بررسی وضعیت…');
  const r = await sync(false);
  busy = false;
  toast(r == 'net' ? 'اتصال اینترنت برقرار نیست' : r == 'bad' ? 'پاسخ دریافتی از سرور معتبر نیست' : r == 'ok' ? 'وضعیت اشتراک به‌روز شد' : 'ارتباط با سرور برقرار نشد');
  R();
}
function lockView() {
  const s = lstate(), head = `<div class=lk><img class=logo src=icon.png alt=""><h2>RadLedger</h2>`;
  const big = (i, tone, t, d) => `<div class="big ${tone}">${ic(i)}</div><p class=ttl><b>${t}</b></p><p><small>${d}</small></p>`;
  if (s.st == 'cfg') return head + big('alert', 'bad', 'تنظیمات سرور کامل نیست', 'آدرس سرور اشتراک در فایل www/config.js وارد نشده است. پس از تکمیل آن، نسخهٔ جدید را بسازید.') + '</div>';
  if (s.st == 'new' || L.edit) return head + pForm(0) + '</div>';
  const M = {
    pending: ['clock', '', 'در انتظار تأیید', 'درخواست شما برای پشتیبانی ارسال شد. پس از تأیید، برنامه به‌صورت خودکار باز می‌شود.'],
    blocked: ['block', 'bad', 'دسترسی شما مسدود شده است', 'برای دریافت اطلاعات بیشتر با پشتیبانی تماس بگیرید.'],
    expired: ['clock', 'o', 'اشتراک شما به پایان رسیده است', 'برای تمدید، کد دستگاه را برای پشتیبانی ارسال کنید. اطلاعات شما در برنامه محفوظ است.'],
    recheck: ['wifi', 'o', 'نیاز به اتصال اینترنت', 'برای تأیید اشتراک، یک بار به اینترنت متصل شوید.'],
    offline: ['wifi', 'o', 'ارتباط با سرور برقرار نشد', 'اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.'],
    none: ['alert', 'o', 'ثبت‌نام تکمیل نشد', 'اتصال اینترنت را بررسی کنید و «بررسی وضعیت» را بزنید.'],
  }[s.st] || ['alert', 'o', '', ''];
  return head + big(M[0], M[1], M[2], M[3]) + `<div class=card><small>کد دستگاه (برای پشتیبانی ارسال کنید)</small><div class=cd>${esc(L.code)}</div><button class=pri onclick="cpCode()">کپی کد دستگاه</button><button class="pri grn" onclick="chk()">بررسی وضعیت</button><a class=btn href="${SUP}" target=_blank rel=noopener>ارتباط با پشتیبانی در تلگرام</a><button class="pri ghost" onclick="L.edit=1;R()">ویرایش مشخصات</button></div><p><small>${esc(L.name)} — ${esc(L.phone)}</small></p></div>`;
}
function licDays(s) { return s.exp ? Math.max(0, Math.ceil((s.exp - Date.now()) / DAY_MS)) : null; }
function vProf() {
  if (!isPro()) return vFreeProf();
  const s = lstate(), left = licDays(s);
  const ex = s.plan == 'life' ? 'دائمی ♾' : s.exp ? jd(iso(new Date(s.exp))) + ' (' + fa(left) + ' روز مانده)' : '—';
  return `<div class=card><b>مشخصات و اشتراک</b><div class=wr><small>نام</small>${esc(L.name)}<small style="margin-top:6px">تلفن</small>${esc(L.phone)}${L.biz ? `<small style="margin-top:6px">کارگاه</small>${esc(L.biz)}` : ''}</div><div class=wr><small>کد دستگاه</small><div class=cd style="font-size:18px">${esc(L.code)}</div><small style="margin-top:8px">وضعیت اشتراک: <b style="color:var(--g)">فعال</b> · اعتبار تا ${ex}</small></div><div class=seg><button onclick="pEdit()">ویرایش مشخصات</button><button onclick="cpCode()">کپی کد</button><button class=on2 onclick="chk()">به‌روزرسانی</button></div></div>`;
}
// هشدار نزدیک‌بودن انقضا
function licBanner() {
  const s = lstate();
  if (s.st != 'active') {
    if (needLock() || !['wk', 'rep'].includes(S.tab)) return '';
    return `<div class="card warn"><b>نسخهٔ رایگان</b><small>${freeCnt()} · بدون خروجی PDF و Excel</small><a class="btn pri buy" href="${esc(BUY)}" target=_blank rel=noopener>تهیهٔ اشتراک</a></div>`;
  }
  const left = licDays(s);
  if (s.plan != 'life' && left != null && left <= 7) return `<div class="card warn"><b>اشتراک شما ${left ? fa(left) + ' روز دیگر' : 'امروز'} به پایان می‌رسد</b><a class=btn href="${SUP}" target=_blank rel=noopener>تمدید از طریق تلگرام</a></div>`;
  if (s.graceLeft < 3 * DAY_MS) return `<div class="card warn"><b>لطفاً به‌زودی به اینترنت متصل شوید</b><small>اشتراک باید هر چند روز یک‌بار با سرور تأیید شود.</small></div>`;
  return '';
}

/* ---------- بررسی خودکار ---------- */
const sigOf = () => JSON.stringify(lstate().st + '|' + (lstate().exp || 0));
async function syncAndRefresh() {
  if (!API || !L.name || busy) return;
  busy = true;
  const b = sigOf();
  await sync(false);
  busy = false;
  if (sigOf() != b) { if (lstate().st == 'active') toast('وضعیت اشتراک به‌روز شد'); R(); }
  msgMaybe();
}
function startPoll() {
  clearInterval(poll);
  poll = setInterval(async () => {
    if (!API || !L.name || busy || L.edit || document.hidden) return;
    if (lstate().st == 'active') return; // حالت فعال را تایمر آهسته بررسی می‌کند
    busy = true;
    const b = lstate().st;
    await sync(false);
    busy = false;
    if (lstate().st != b) { if (lstate().st == 'active') toast('اشتراک شما فعال شد ✓'); R(); }
  }, 10000);
  clearInterval(recheckTimer);
  recheckTimer = setInterval(() => { if (!document.hidden && lstate().st == 'active') syncAndRefresh(); }, RECHECK);
}
