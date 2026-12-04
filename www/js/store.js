/* ============================================================
   RadLedger — ذخیره‌سازی (localStorage + آینهٔ native)، بک‌آپ و بازیابی
   ============================================================ */
'use strict';

let db = defaultDb();
const NATIVE = () => { const C = window.Capacitor; return !!(C && C.isNativePlatform && C.isNativePlatform()); };
const plug = (n) => { try { return NATIVE() && window.Capacitor.Plugins && window.Capacitor.Plugins[n]; } catch (e) { return null; } };

// آینهٔ داده در SharedPreferences اندروید؛ اگر WebView پاک شد داده برمی‌گردد
const mirrorTimers = {};
function mirror(key, value) {
  const P = plug('Preferences');
  if (!P) return;
  clearTimeout(mirrorTimers[key]);
  mirrorTimers[key] = setTimeout(() => { try { P.set({ key, value }); } catch (e) { /* ignore */ } }, 1500);
}
async function recover(key) {
  const P = plug('Preferences');
  if (!P) return null;
  try { const r = await P.get({ key }); return r && r.value ? r.value : null; } catch (e) { return null; }
}
function lsSet(key, value) {
  try { localStorage.setItem(key, value); } catch (e) { toast('حافظهٔ دستگاه پر است؛ از اطلاعات نسخهٔ پشتیبان تهیه کنید'); }
  mirror(key, value);
}

function save() { lsSet('wf', JSON.stringify(db)); autoBackupSoon(); }

/* ---------- عکس رسید هزینه‌ها (IndexedDB؛ جدا از localStorage برای حجم زیاد) ---------- */
let phDb = null;
const phOpen = () => phDb || (phDb = new Promise((res, rej) => {
  try {
    const q = indexedDB.open('rl-photos', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('p');
    q.onsuccess = () => res(q.result);
    q.onerror = () => rej(q.error);
  } catch (e) { rej(e); }
}));
const phTx = async (mode, fn) => { const d = await phOpen(); return new Promise((res, rej) => { const t = d.transaction('p', mode), st = t.objectStore('p'), r = fn(st); t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); }); };
const phPut = (id, data) => phTx('readwrite', (s) => s.put(data, id));
const phGet = (id) => phTx('readonly', (s) => s.get(id)).catch(() => null);
const phDel = (id) => phTx('readwrite', (s) => s.delete(id)).catch(() => null);
const phClear = () => phTx('readwrite', (s) => s.clear()).catch(() => null);
const phKeys = () => phTx('readonly', (s) => s.getAllKeys()).catch(() => []);
// عکس را کوچک می‌کند (حداکثر ۹۰۰ پیکسل، JPEG) تا حافظه و بک‌آپ سنگین نشود
function phShrink(file) {
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      const k = Math.min(1, 900 / Math.max(im.width, im.height)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(u); res(c.toDataURL('image/jpeg', 0.6));
    };
    im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('عکس خوانده نشد')); };
    im.src = u;
  });
}
const PH_BK_MAX = 3 * 1024 * 1024; // سقف حجم عکس‌ها داخل هر بک‌آپ (جدیدترین‌ها اول)
async function photosForBackup() {
  const out = {}; let size = 0;
  const ids = db.exp.filter((x) => x.ph).sort((a, b) => (a.d < b.d ? 1 : -1)).map((x) => x.id);
  for (const id of ids) {
    const d = await phGet(id);
    if (typeof d != 'string') continue;
    if (size + d.length > PH_BK_MAX) break;
    out[id] = d; size += d.length;
  }
  return out;
}

async function loadDb() {
  let raw = null, recovered = false;
  try { raw = JSON.parse(localStorage.getItem('wf') || 'null'); } catch (e) { raw = null; }
  let d = normalizeDb(raw);
  if (!d) {
    const m = await recover('wf');
    if (m) { try { d = normalizeDb(JSON.parse(m)); recovered = !!d; } catch (e) { d = null; } }
  }
  db = d || defaultDb();
  setCur(db.set.cur);
  if (d) lsSet('wf', JSON.stringify(db)); // ثبت نسخهٔ پاک‌سازی‌شده/مهاجرت‌یافته
  return recovered;
}

/* ---------- ذخیره / اشتراک فایل ---------- */
async function saveFile(name, blob) {
  const FS = plug('Filesystem'), SH = plug('Share');
  if (FS && SH) {
    try {
      const data = await new Promise((res, rej) => { const f = new FileReader(); f.onload = () => res(f.result.split(',')[1]); f.onerror = rej; f.readAsDataURL(blob); });
      const w = await FS.writeFile({ path: name, data, directory: 'CACHE' });
      await SH.share({ title: name, url: w.uri, dialogTitle: 'ذخیره / ارسال فایل' });
      return true;
    } catch (e) {
      if (!/cancel/i.test((e && e.message) || '')) toast('خطا: ' + ((e && e.message) || e));
      return false;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return true;
}

const bkPayload = () => JSON.stringify({ app: 'RadLedger', exported: new Date().toISOString(), ...db });
// نسخهٔ کامل بک‌آپ: داده‌ها + عکس رسیدها
const bkFull = async () => JSON.stringify({ app: 'RadLedger', exported: new Date().toISOString(), ...db, ...(typeof L != 'undefined' && L && L.name ? { profile: { name: L.name, phone: L.phone || '', biz: L.biz || '' } } : {}), photos: await photosForBackup() });
async function backup() {
  const j = J(todayIso());
  const ok = await ext(async () => saveFile(`radledger-backup-${j.y}-${pad(j.m)}-${pad(j.d)}.json`, new Blob([await bkFull()], { type: 'application/json' })));
  if (ok) { db.set.lastBackup = Date.now(); save(); R(); }
}

function restore(el) {
  const f = el.files[0];
  el.value = '';
  if (!f) return;
  const r = new FileReader();
  r.onload = () => applyBackup(r.result);
  r.onerror = () => toast('خواندن فایل انجام نشد');
  r.readAsText(f);
}
// متن JSON بک‌آپ را اعتبارسنجی و پس از تأیید کاربر جایگزین داده‌های فعلی می‌کند
function applyBackup(text) {
  let d = null, raw = null;
  try { raw = JSON.parse(text); d = normalizeDb(raw); } catch (e) { d = null; }
  if (!d) { toast('فایل پشتیبان معتبر نیست'); return false; }
  const info = `${fa(d.workers.length)} نیرو و ${fa(d.att.length)} ثبت حضور`;
  if (!confirm(`اطلاعات فعلی شما با نسخهٔ پشتیبان (${info}) جایگزین شود؟`)) return false;
  db = d; setCur(db.set.cur); save(); sheet(); R(); toast('اطلاعات با موفقیت بازیابی شد');
  restorePhotos(raw && raw.photos);
  // ثبت‌نام با گوگل: مشخصات ذخیره‌شده در نسخهٔ پشتیبان (در صورت وجود) فرم ثبت‌نام را پر می‌کند
  try { if (raw && raw.profile && typeof L != 'undefined' && L.pre && !L.name) { const q = raw.profile; L.pre.phone = L.pre.phone || String(q.phone || ''); L.pre.biz = L.pre.biz || String(q.biz || ''); lsave(); R(); } } catch (e) { /* ignore */ }
  return true;
}

async function restorePhotos(ph) {
  try {
    await phClear();
    const ids = new Set(db.exp.filter((x) => x.ph).map((x) => x.id));
    if (ph && typeof ph == 'object') for (const id of Object.keys(ph)) if (ids.has(id) && typeof ph[id] == 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(ph[id])) await phPut(id, ph[id]);
    const have = new Set(await phKeys());
    db.exp.forEach((x) => { if (x.ph && !have.has(x.id)) delete x.ph; }); // رسیدی که در بک‌آپ نبود
    save(); R();
  } catch (e) { /* ignore */ }
}

async function wipeAll(silent) {
  if (!silent) {
    if (!confirm('همهٔ اطلاعات (نیروها، حضور و سوابق مالی) برای همیشه پاک شود؟')) return;
    if (!confirm('آخرین هشدار: این کار قابل بازگشت نیست، مگر اینکه نسخهٔ پشتیبان داشته باشید. ادامه می‌دهید؟')) return;
  }
  db = defaultDb();
  await phClear();
  try { localStorage.removeItem('wf'); } catch (e) { /* ignore */ }
  const P = plug('Preferences');
  if (P) { try { await P.remove({ key: 'wf' }); } catch (e) { /* ignore */ } }
  location.reload();
}
