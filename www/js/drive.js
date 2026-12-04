/* ============================================================
   RadLedger — بک‌آپ در Google Drive کاربر
   • ورود: افزونهٔ native «@capgo/capacitor-social-login» (پنجرهٔ انتخاب حساب گوگل)
   • دسترسی: فقط scope «drive.file» (فقط فایل‌هایی که خود اپ ساخته)
   • پوشه: «RadLedger Backups»؛ فایل‌ها JSON همان بک‌آپ معمولی‌اند
   ============================================================ */
'use strict';

const GD_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const GD_FOLDER = 'RadLedger Backups';
const GD_API = 'https://www.googleapis.com/drive/v3/files';
let GD = {}, gdTok = null, gdExp = 0, gdInit = false, gdBusy = false;
try { GD = JSON.parse(localStorage.getItem('gd') || '{}') || {}; } catch (e) { GD = {}; }
const gdSave = () => lsSet('gd', JSON.stringify(GD));
const gdCid = () => String((window.RL && window.RL.googleWebClientId) || '').trim();

async function gdLogin(force) {
  const SL = plug('SocialLogin');
  if (!SL) throw new Error('اتصال به Google Drive فقط در نسخهٔ اندروید اپ ممکن است');
  if (!gdCid()) throw new Error('شناسهٔ کلاینت Google در config.js تنظیم نشده است');
  if (!gdInit) { await SL.initialize({ google: { webClientId: gdCid(), mode: 'online' } }); gdInit = true; }
  if (gdTok && Date.now() < gdExp && !force) return gdTok;
  const r = await ext(() => SL.login({ provider: 'google', options: { scopes: [GD_SCOPE] } }));
  const res = (r && r.result) || {}, at = res.accessToken, tok = typeof at == 'string' ? at : at && at.token;
  if (!tok) throw new Error('توکن دسترسی دریافت نشد؛ دسترسی به Drive را تأیید کنید');
  gdTok = tok; gdExp = Date.now() + 50 * 60 * 1000;
  const p = res.profile || {};
  GD.email = p.email || GD.email || ''; GD.name = p.name || GD.name || '';
  gdSave();
  return tok;
}

async function gdFetch(url, opt, again) {
  const tok = await gdLogin(false);
  const r = await fetch(url, { ...opt, headers: { ...((opt && opt.headers) || {}), Authorization: 'Bearer ' + tok } });
  if (r.status == 401 && !again) { gdTok = null; await gdLogin(true); return gdFetch(url, opt, true); }
  if (!r.ok) {
    let m = '';
    try { const j = await r.json(); m = j && j.error && j.error.message; } catch (e) { /* ignore */ }
    throw new Error('Drive: ' + (m || 'خطای ' + r.status));
  }
  return r;
}

async function gdFolderId(create) {
  const q = encodeURIComponent(`name='${GD_FOLDER}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
  const j = await (await gdFetch(`${GD_API}?q=${q}&fields=files(id)&pageSize=1&spaces=drive`)).json();
  if (j.files && j.files[0]) return j.files[0].id;
  if (!create) return null;
  const c = await (await gdFetch(`${GD_API}?fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: GD_FOLDER, mimeType: 'application/vnd.google-apps.folder' }) })).json();
  return c.id;
}

async function gdUpload() {
  const fid = await gdFolderId(true), t = new Date(), j = J(todayIso());
  const name = `radledger-backup-${j.y}-${pad(j.m)}-${pad(j.d)}-${pad(t.getHours())}${pad(t.getMinutes())}.json`;
  const B = 'rl' + Date.now().toString(36);
  const body = `--${B}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, parents: [fid], mimeType: 'application/json' })}\r\n--${B}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${await bkFull()}\r\n--${B}--`;
  await gdFetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name', { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + B }, body });
  return name;
}

async function gdList() {
  const fid = await gdFolderId(false);
  if (!fid) return [];
  const q = encodeURIComponent(`'${fid}' in parents and trashed=false`);
  const j = await (await gdFetch(`${GD_API}?q=${q}&orderBy=createdTime%20desc&pageSize=50&fields=files(id,name,createdTime,size)`)).json();
  return j.files || [];
}

/* ---------- رابط کاربری ---------- */
const gdWhen = (iso) => { const d = new Date(iso); if (isNaN(d)) return ''; const g = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); return jd(g) + ' ' + fa(pad(d.getHours()) + ':' + pad(d.getMinutes())); };
async function gdRun(label, fn) {
  if (gdBusy) return;
  gdBusy = true; toast(label);
  try { await fn(); } catch (e) {
    const m = String((e && e.message) || e);
    toast(/cancel|dismiss|12501/i.test(m) ? 'لغو شد' : m);
  }
  gdBusy = false;
}
const gdConnect = () => gdRun('در حال اتصال…', async () => { await gdLogin(true); R(); toast('اتصال به Google Drive برقرار شد'); });
const gdBackupNow = () => gdRun('در حال ذخیرهٔ نسخهٔ پشتیبان در Drive…', async () => {
  await gdUpload();
  GD.last = Date.now(); GD.dirty = 0; gdSave(); db.set.lastBackup = Date.now(); save(); R();
  toast('نسخهٔ پشتیبان در Drive ذخیره شد');
});
const gdRestoreList = () => gdRun('در حال دریافت فهرست نسخه‌ها…', async () => {
  const fs = await gdList();
  if (!fs.length) return toast('هنوز نسخهٔ پشتیبانی در Drive وجود ندارد');
  sheet(`<h3>بازیابی از Google Drive</h3><small>یکی از نسخه‌های پشتیبان را انتخاب کنید (جدیدترین در بالا):</small>${fs.map((f) => `<div class=row style="margin-top:8px"><div><b>${esc(gdWhen(f.createdTime))}</b><small>${esc(f.name)}${f.size ? ' · ' + fa(Math.max(1, Math.round(f.size / 1024))) + ' کیلوبایت' : ''}</small></div><button onclick="gdRestore('${esc(f.id)}')">بازیابی</button></div>`).join('')}`);
});
const gdRestore = (id) => gdRun('در حال دریافت نسخهٔ پشتیبان…', async () => {
  const t = await (await gdFetch(`${GD_API}/${encodeURIComponent(id)}?alt=media`)).text();
  applyBackup(t);
});
async function gdOut() {
  if (!confirm('اتصال به Google Drive قطع شود؟\nنسخه‌های پشتیبان موجود در Drive حذف نمی‌شوند.')) return;
  try { const SL = plug('SocialLogin'); if (SL) await SL.logout({ provider: 'google' }); } catch (e) { /* ignore */ }
  GD = {}; gdTok = null; gdSave(); R();
}
function vDrive() {
  const ok = gdCid() && NATIVE();
  const h = '<div class=card><b>Google Drive</b>';
  if (!gdCid()) return h + '<small style="margin-top:6px">اتصال به Google Drive در این نسخه راه‌اندازی نشده است.</small></div>';
  if (!ok) return h + '<small style="margin-top:6px">اتصال به Google Drive فقط در نسخهٔ اندروید برنامه در دسترس است.</small></div>';
  if (!GD.email) return h + '<small style="margin-top:6px">نسخهٔ پشتیبان را در Google Drive خودتان (پوشهٔ «RadLedger Backups») ذخیره کنید. برنامه فقط به فایل‌هایی که خودش ساخته دسترسی دارد، نه به کل Drive.</small><button class=pri onclick="gdConnect()">اتصال به Google Drive</button></div>';
  return h + `<small style="margin-top:6px">متصل به: <b dir=ltr>${esc(GD.email)}</b>${GD.last ? '<br>آخرین بک‌آپ در Drive: ' + fa(Math.floor((Date.now() - GD.last) / DAY_MS)) + ' روز پیش' : ''}</small><small style="margin-top:10px">پشتیبان‌گیری خودکار</small><select onchange="gdAuto(this.value)"><option value="" ${GD.auto ? '' : 'selected'}>خاموش</option><option value=week ${GD.auto == 'week' ? 'selected' : ''}>هفتگی</option><option value=change ${GD.auto == 'change' ? 'selected' : ''}>پس از تغییرات (حداکثر ساعتی یک‌بار)</option></select>${GD.auto ? '<small>در صورت تغییر اطلاعات، نسخهٔ پشتیبان هنگام باز بودن برنامه به‌صورت خودکار در Drive ذخیره می‌شود.</small>' : ''}${GD.autoErr ? `<small class=bad>آخرین تلاش ناموفق بود: ${esc(GD.autoErr)}</small>` : ''}<button class=pri onclick="gdBackupNow()">${ic('save')} ذخیرهٔ پشتیبان در Drive</button><button class="pri grn" onclick="gdRestoreList()">${ic('up')} بازیابی از Drive</button><button class="pri ghost" onclick="gdConnect()">تغییر حساب</button><button class="pri ghost dng" onclick="gdOut()">قطع اتصال</button></div>`;
}

/* ---------- ثبت‌نام / ورود با گوگل ----------
   جریان: انتخاب حساب گوگل ← بررسی وجود حساب قبلی (نسخهٔ پشتیبان در Drive همان حساب)
   • پیدا شد: پیشنهاد بازیابی آخرین نسخه (با رضایت کاربر) و سپس ادامه
   • پیدا نشد: ایجاد حساب جدید؛ نام از حساب گوگل پر می‌شود و فقط شمارهٔ تلفن اجباری است */
// نام نمایشی: نام حساب گوگل؛ اگر نبود از بخش اول ایمیل ساخته می‌شود (ali.rezaei@x → «ali rezaei»)
function gdNameFrom(name, email) {
  const n = String(name || '').trim();
  if (n.length >= 2) return n;
  const loc = String(email || '').split('@')[0].replace(/[._\-+\d]+/g, ' ').trim();
  return loc.length >= 2 ? loc : String(email || '').split('@')[0] || '';
}
// دکمهٔ گوگل فقط وقتی نشان داده می‌شود که ورود گوگل در این نسخه فعال باشد (اندروید + شناسهٔ کلاینت)
function gdSignupBtn() {
  if (!gdCid() || !NATIVE()) return '';
  const e = L.pre && L.pre.email;
  if (e) return `<div class=wr><small>حساب گوگل: <b dir=ltr>${esc(e)}</b><br>نام از حساب گوگل پر شد؛ فقط شمارهٔ تلفن را وارد کنید.</small><button type=button class="pri ghost" onclick="gdSignup()">تغییر حساب گوگل</button></div>`;
  return `<button type=button class=pri onclick="gdSignup()">ورود / ثبت‌نام با گوگل</button><small style="margin:8px 0">اگر قبلاً نسخهٔ پشتیبان داشته‌اید بازیابی می‌شود؛ وگرنه حساب جدید با نام گوگل شما ساخته می‌شود و فقط شمارهٔ تلفن را می‌پرسیم.<br>یا مشخصات را دستی وارد کنید:</small>`;
}
const gdFocusPhone = () => setTimeout(() => { const el = $('#pp'); if (el && !el.value) el.focus(); }, 150);
const gdSignup = () => gdRun('در حال ورود با گوگل…', async () => {
  const keep = (id) => ($(id) ? $(id).value : '');
  const old = L.pre || {};
  await gdLogin(true);
  const typed = keep('#pn').trim();
  L.pre = { ...old, email: GD.email || '', name: gdNameFrom(typed.length >= 3 ? typed : GD.name || old.name, GD.email), phone: keep('#pp') || old.phone || '', biz: keep('#pb') || old.biz || '' };
  lsave(); R();
  // بررسی حساب قبلی: آیا این حساب گوگل نسخهٔ پشتیبانی در Drive دارد؟
  let fs = null;
  try { fs = await gdList(); } catch (e) { fs = null; }
  if (fs && fs.length) {
    const f = fs[0];
    sheet(`<h3>حساب قبلی شما پیدا شد</h3><small>در Google Drive حساب <b dir=ltr>${esc(GD.email)}</b> ${fa(fs.length)} نسخهٔ پشتیبان وجود دارد.<br>آخرین نسخه: <b>${esc(gdWhen(f.createdTime))}</b></small><button class=pri onclick="gdRestoreSignup('${esc(f.id)}')">بازیابی آخرین نسخه</button>${fs.length > 1 ? '<button class="pri ghost" onclick="gdRestoreList()">انتخاب نسخهٔ دیگر</button>' : ''}<button class="pri ghost" onclick="sheet();gdFocusPhone()">ادامه بدون بازیابی</button>`);
    return;
  }
  toast(fs ? 'حسابی با این ایمیل پیدا نشد؛ حساب جدید ایجاد می‌شود' : 'وارد شدید؛ شمارهٔ تلفن را وارد کنید');
  gdFocusPhone();
});
// بازیابی آخرین نسخه هنگام ثبت‌نام؛ پس از بازیابی (یا انصراف) کاربر به تکمیل شمارهٔ تلفن می‌رود
const gdRestoreSignup = async (id) => { await gdRestore(id); gdFocusPhone(); };

/* ---------- بک‌آپ خودکار ---------- */
let gdAutoT = null;
const gdEvery = () => (GD.auto == 'week' ? 7 * DAY_MS : 60 * 60 * 1000);
function autoBackupSoon() {
  if (!GD.auto || !GD.email) return;
  if (!GD.dirty) { GD.dirty = 1; gdSave(); }
  clearTimeout(gdAutoT); gdAutoT = setTimeout(gdAutoRun, 3 * 60 * 1000);
}
async function gdAutoRun() {
  if (!GD.auto || !GD.email || !GD.dirty || gdBusy || !NATIVE() || !gdCid() || document.hidden) return;
  const age = Date.now() - (GD.last || 0);
  if (age < gdEvery()) { clearTimeout(gdAutoT); gdAutoT = setTimeout(gdAutoRun, 15 * 60 * 1000); return; }
  // اگر توکن معتبر نیست، حداکثر روزی یک‌بار تلاش می‌کنیم (ورود ممکن است پنجرهٔ گوگل نشان دهد)
  if (!(gdTok && Date.now() < gdExp)) {
    if (Date.now() - (GD.tryAt || 0) < 20 * 3600 * 1000) return;
    GD.tryAt = Date.now(); gdSave();
  }
  gdBusy = true;
  try {
    await gdUpload();
    GD.last = Date.now(); GD.dirty = 0; GD.autoErr = ''; gdSave();
    db.set.lastBackup = GD.last; lsSet('wf', JSON.stringify(db));
  } catch (e) {
    GD.autoErr = (/cancel|dismiss|12501/i.test(String((e && e.message) || e)) ? 'ورود به حساب گوگل انجام نشد' : String((e && e.message) || e)).slice(0, 120); gdSave();
  }
  gdBusy = false;
  if (S && S.tab == 'set') R();
}
function gdAuto(v) {
  GD.auto = v === 'week' || v === 'change' ? v : ''; GD.autoErr = ''; GD.tryAt = 0;
  if (GD.auto) GD.dirty = 1;
  gdSave(); R();
  if (GD.auto) gdAutoRun();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(gdAutoRun, 4000); });
setTimeout(gdAutoRun, 6000);
