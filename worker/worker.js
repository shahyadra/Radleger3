// ============================================================
//  RadLedger — License Server + Telegram Admin Bot  (v4)
//  Cloudflare Workers + KV  |  Developer: Shahyad Rahmani — t.me/RadOriginal
//
//  ✅ این فایل دیگر هیچ رمز و توکنی ندارد و بدون خطر می‌توان آن را در گیت‌هاب گذاشت.
//  رمزها را فقط در داشبورد Cloudflare بگذارید:
//     Workers ▸ (سرویس شما) ▸ Settings ▸ Variables and Secrets
//       BOT_TOKEN       (Secret)  توکن ربات از BotFather
//       ADMIN_ID        (Text)    چت‌آیدی عددی مدیر
//       WEBHOOK_SECRET  (Secret)  یک رشتهٔ تصادفی بلند (فقط A-Z a-z 0-9 _ -)
//       SIGN_KEY        (Secret)  کلید خصوصی امضا (JSON) — با tools/gen-keys.mjs بسازید
//       SUPPORT_URL     (Text, اختیاری) پیش‌فرض: https://t.me/RadOriginal
//     Settings ▸ Bindings ▸ KV namespace  با نام  DB
//     Settings ▸ Triggers ▸ Cron  (اختیاری، گزارش روزانهٔ انقضا):  0 5 * * *
// ============================================================

const DAY = 864e5;
const HOUR = 36e5;
const TEHRAN_OFFSET = 3.5 * HOUR; // ایران از ۱۴۰۱ ساعت تابستانی ندارد
const CODE_RE = /^RL-[A-Z2-9]{8}$/;
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  'Access-Control-Allow-Headers': 'content-type',
  'Access-Control-Max-Age': '86400',
};

// ---------- helpers ----------
const json = (o, s = 200) =>
  new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...CORS } });
const esc = (s) => String(s == null ? '' : s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const fa = (s) => String(s).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);
const clean = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

function g2j(gy, gm, gd) {
  const gdm = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  let jy = gy <= 1600 ? 0 : 979;
  gy -= gy <= 1600 ? 621 : 1600;
  const g2 = gm > 2 ? gy + 1 : gy;
  let days = 365 * gy + ~~((g2 + 3) / 4) - ~~((g2 + 99) / 100) + ~~((g2 + 399) / 400) - 80 + gd + gdm[gm - 1];
  jy += 33 * ~~(days / 12053); days %= 12053;
  jy += 4 * ~~(days / 1461); days %= 1461;
  if (days > 365) { jy += ~~((days - 1) / 365); days = (days - 1) % 365; }
  const jm = days < 186 ? 1 + ~~(days / 31) : 7 + ~~((days - 186) / 30);
  const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
  return [jy, jm, jd];
}
function jdate(ms) {
  if (!ms) return '—';
  const d = new Date(ms + TEHRAN_OFFSET);
  const [y, m, dd] = g2j(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  return fa(`${y}/${String(m).padStart(2, '0')}/${String(dd).padStart(2, '0')}`);
}
const daysLeft = (exp, now = Date.now()) => Math.ceil((exp - now) / DAY);

// ---------- config (secrets از env خوانده می‌شوند) ----------
function cfg(env) {
  const admin = Number(env.ADMIN_ID);
  if (!env.BOT_TOKEN || !admin || !env.WEBHOOK_SECRET || !env.SIGN_KEY || !env.DB) return null;
  let key;
  try { key = typeof env.SIGN_KEY === 'string' ? JSON.parse(env.SIGN_KEY) : env.SIGN_KEY; } catch (e) { return null; }
  return { token: env.BOT_TOKEN, admin, hook: String(env.WEBHOOK_SECRET), key, keyStr: JSON.stringify(key), support: env.SUPPORT_URL || 'https://t.me/RadOriginal' };
}

// ---------- crypto ----------
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
let _key, _keyStr;
async function sign(C, text) {
  if (!_key || _keyStr !== C.keyStr) {
    _key = await crypto.subtle.importKey('jwk', C.key, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
    _keyStr = C.keyStr;
  }
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, _key, new TextEncoder().encode(text));
  return b64(sig);
}
function safeEq(a, b) {
  a = String(a || ''); b = String(b || '');
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}

// ---------- telegram ----------
async function tg(C, method, body) {
  try {
    const r = await fetch(`https://api.telegram.org/bot${C.token}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    return await r.json();
  } catch (e) {
    return { ok: false, description: String(e) };
  }
}
const say = (C, text, extra = {}) =>
  tg(C, 'sendMessage', { chat_id: C.admin, text: text.slice(0, 4000), parse_mode: 'HTML', disable_web_page_preview: true, ...extra });

// ---------- storage ----------
const getRec = (env, c) => env.DB.get('u:' + c, 'json');
const putRec = (env, r) =>
  env.DB.put('u:' + r.c, JSON.stringify(r), {
    metadata: { n: String(r.name || '').slice(0, 40), p: String(r.phone || '').slice(0, 20), em: String(r.email || '').slice(0, 60), a: +!!r.act, b: +!!r.blk, pl: r.plan || '', e: r.exp || 0, g: r.reg || 0 },
  });
async function allMeta(env) {
  const out = [];
  let cursor;
  do {
    const l = await env.DB.list({ prefix: 'u:', cursor });
    l.keys.forEach((k) => out.push({ c: k.name.slice(2), ...(k.metadata || {}) }));
    cursor = l.list_complete ? null : l.cursor;
  } while (cursor);
  return out;
}
// محدودیت نرخ ساده (برای جلوگیری از اسپم ثبت‌نام)
async function limited(env, req, bucket, max, ttl) {
  const ip = req.headers.get('CF-Connecting-IP') || 'x';
  const k = `z:${bucket}:${ip}`;
  const n = parseInt(await env.DB.get(k), 10) || 0;
  if (n >= max) return true;
  await env.DB.put(k, String(n + 1), { expirationTtl: ttl });
  return false;
}

// ---------- پیام‌های مدیر به کاربران ----------
const MSG_TTL = 12 * 3600 * 1000, MSG_MAX = 30; // پیام فقط ۱۲ ساعت نمایش داده می‌شود
const getMsgs = async (env) => { const l = await env.DB.get('msgs', 'json'); return Array.isArray(l) ? l : []; };
const putMsgs = (env, l) => env.DB.put('msgs', JSON.stringify(l.slice(-MSG_MAX)));
// پیام‌های خوانده‌نشدهٔ این کاربر (id بزرگ‌تر از since)؛ حداکثر ۵ تا، قدیمی‌ترین اول
function inboxOf(list, r, since, now) {
  if (!r || r.blk) return []; // کاربر ثبت‌نام‌شده (رایگان یا اشتراکی) پیام می‌گیرد؛ مسدودها نه
  return list
    .filter((m) => m.id > since && now - m.ts < MSG_TTL && (m.to === 'all' ? m.ts >= (r.reg || 0) : Array.isArray(m.to) ? m.to.includes(r.c) : stat(r, now).st === { active: 'active', free: 'pending', expired: 'expired' }[m.to]))
    .sort((a, b) => a.id - b.id).slice(0, 5)
    .map((m) => ({ id: m.id, ts: m.ts, t: m.t, ...(m.l ? { l: m.l, lb: m.lb } : {}) }));
}
const inboxFor = async (env, r, since) => inboxOf(await getMsgs(env), r, Math.max(0, +since || 0), Date.now());
// متن پیام را به {t, l, lb} تبدیل می‌کند (لینک → دکمه)
function parseBody(rest) {
  let l = '', lb = '';
  let t = String(rest || '').replace(/\[([^\]\n]{1,30})\]\((https?:\/\/[^\s)]+)\)/, (_, a, u) => { l = u; lb = a; return ''; });
  if (!l) t = t.replace(/https?:\/\/[^\s<>"']+/, (u) => { l = u; return ''; });
  t = t.replace(/[\u0000-\u0009\u000b-\u001f<>]/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 1000);
  if (l.length > 500) l = '';
  if (l && !lb) lb = 'مشاهده';
  if (!t && l) t = lb;
  return { t, l, lb: lb.trim().slice(0, 30) };
}
// متن دستور /send را به {to, t, l, lb} تبدیل می‌کند
function parseSend(body) {
  let rest = String(body || '').replace(/^[ \t]+/, ''), to = [], all = '';
  for (;;) {
    const m = rest.match(/^([^\s]+)([\s\S]*)$/);
    if (!m) break;
    const tok = m[1].replace(/[,،]+$/, '');
    const lw = tok.toLowerCase();
    if (['all', 'active', 'free', 'expired'].includes(lw)) { if (to.length) break; all = lw; rest = m[2]; break; }
    const c = tok.toUpperCase();
    if (!CODE_RE.test(c)) break;
    to.push(c); rest = m[2].replace(/^[ \t,،]+/, '');
  }
  return { to: all || to, ...parseBody(rest) };
}

// ---------- license logic ----------
function stat(r, now) {
  if (!r) return { st: 'none', exp: 0, plan: '' };
  if (r.blk) return { st: 'blocked', exp: 0, plan: '' };
  if (!r.act) return { st: 'pending', exp: 0, plan: '' };
  if (r.plan === 'life') return { st: 'active', exp: 0, plan: 'life' };
  if (r.exp > now) return { st: 'active', exp: r.exp, plan: 'time' };
  return { st: 'expired', exp: r.exp, plan: '' };
}
const metaStat = (m, now) => stat({ act: m.a, blk: m.b, plan: m.pl, exp: m.e }, now);
async function signed(C, c, n, r, m) {
  const now = Date.now();
  const s = stat(r, now);
  const o = { c, n, st: s.st, exp: s.exp, plan: s.plan, iat: now };
  if (m && m.length) o.m = m; // پیام‌های مدیر؛ داخل بخش امضاشده تا قابل جعل نباشد
  const p = JSON.stringify(o);
  return { p, s: await sign(C, p) };
}
function grant(r, days) {
  const now = Date.now();
  r.act = true;
  r.blk = false;
  if (days === 0) { r.plan = 'life'; r.exp = 0; }
  else {
    const base = r.plan !== 'life' && r.exp > now ? r.exp : now;
    r.plan = 'time';
    r.exp = base + days * DAY;
  }
}

// ---------- admin UI (v4: منوی دکمه‌ای) ----------
const en = (s) => String(s == null ? '' : s).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
const EMO = { active: '🟢', pending: '🟡', expired: '🔴', blocked: '⛔' };
const MENU = { dash: '📊 داشبورد', users: '👥 کاربران', find: '🔍 جستجو', send: '✉️ پیام همگانی', soon: '⏰ انقضاها', more: '⚙️ بیشتر' };
const MAIN_KB = {
  keyboard: [[MENU.dash, MENU.users], [MENU.find, MENU.send], [MENU.soon, MENU.more]].map((r) => r.map((text) => ({ text }))),
  resize_keyboard: true, is_persistent: true, input_field_placeholder: 'نام، تلفن یا کد کاربر را بنویس…',
};
const btn = (text, data) => ({ text, callback_data: data });
const HOME = btn('🏠 داشبورد', 'h');
const cancelKb = { inline_keyboard: [[btn('❌ انصراف', 'cx')]] };
const confirmKb = (yes, back, label) => ({ inline_keyboard: [[btn(label, yes), btn('↩️ انصراف', back)]] });
const AUD = { all: '👥 همهٔ کاربران', active: '🟢 اشتراک‌دارها', free: '🟡 رایگان‌ها', expired: '🔴 منقضی‌ها' };
const audName = (to) => (Array.isArray(to) ? fa(to.length) + ' کاربر مشخص' : String(AUD[to] || to).replace(/^\S+\s/, ''));
const FILTERS = { free: '🟡 رایگان', active: '🟢 فعال', expired: '🔴 منقضی', soon: '⏰ انقضا', blocked: '⛔ مسدود', all: '👥 همه' };
const isSoon = (s, now) => s.st === 'active' && s.plan === 'time' && daysLeft(s.exp, now) <= 7;
function inFilter(m, f, now) {
  const s = metaStat(m, now);
  if (f === 'all') return true;
  if (f === 'free') return s.st === 'pending';
  if (f === 'soon') return isSoon(s, now);
  return s.st === f;
}
const countsOf = (all, now) => Object.fromEntries(Object.keys(FILTERS).map((f) => [f, all.filter((m) => inFilter(m, f, now)).length]));
function audCount(all, to, now) {
  if (Array.isArray(to)) return to.length;
  return all.filter((m) => {
    const s = metaStat(m, now).st;
    return s !== 'blocked' && (to === 'all' || (to === 'active' && s === 'active') || (to === 'free' && s === 'pending') || (to === 'expired' && s === 'expired'));
  }).length;
}
function btnLine(m, now) {
  const s = metaStat(m, now);
  const x = s.st === 'active' ? (s.plan === 'life' ? ' · ♾' : ` · ${fa(Math.max(0, daysLeft(s.exp, now)))} روز`) : m.p ? ' · ' + m.p : '';
  return `${EMO[s.st] || '⚪'} ${m.n || '—'}${x}`.slice(0, 48);
}

function label(r) {
  const now = Date.now();
  const s = stat(r, now);
  if (s.st === 'blocked') return '⛔ مسدود';
  if (s.st === 'pending') return '🟡 رایگان (بدون اشتراک)';
  if (s.st === 'expired') return `🔴 منقضی (${jdate(s.exp)})`;
  if (s.plan === 'life') return '🟢 فعال — دائمی ♾';
  return `🟢 فعال تا ${jdate(s.exp)} (${fa(Math.max(0, daysLeft(s.exp, now)))} روز مانده)`;
}
function card(r) {
  return [
    `👤 <b>${esc(r.name) || '—'}</b>`,
    `📱 ${esc(r.phone) || '—'}`,
    r.email ? `📧 ${esc(r.email)}` : null,
    r.biz ? `🏢 ${esc(r.biz)}` : null,
    `🔑 <code>${r.c}</code>`,
    `وضعیت: ${label(r)}`,
    `📅 ثبت‌نام: ${jdate(r.reg)}   👁 آخرین اتصال: ${jdate(r.seen)}`,
    r.ver ? `📦 نسخهٔ اپ: ${esc(r.ver)}` : null,
  ].filter(Boolean).join('\n');
}
function kb(r) {
  const c = r.c;
  return {
    inline_keyboard: [
      [btn('✅ +۳۰ روز', `g:${c}:30`), btn('✅ +۹۰ روز', `g:${c}:90`), btn('✅ +۱ سال', `g:${c}:365`)],
      [btn('♾ دائمی', `g:${c}:0`), btn('✏️ روز دلخواه', `cd:${c}`)],
      [btn('✉️ پیام به او', `m:${c}`), ...(r.act ? [btn('⏹ پایان اشتراک', `rv:${c}`)] : [])],
      [r.blk ? btn('🔓 رفع مسدودی', `ub:${c}`) : btn('⛔ مسدود', `b:${c}`), btn('🗑 حذف', `d:${c}`)],
      [btn('🔙 فهرست کاربران', 'l:all:1'), HOME],
    ],
  };
}

const SENDHELP = `✉️ <b>پیام همگانی</b>

ساده‌ترین راه: دکمهٔ «${MENU.send}» ← انتخاب گیرنده ← نوشتن متن ← تأیید.

برای دکمهٔ لینک زیر پیام، در متن بنویس:
<code>[خرید تمدید](https://example.com)</code>

پیام به‌صورت پاپ‌آپ در اپ نمایش داده می‌شود و فقط ۱۲ ساعت اعتبار دارد.

<i>روش دستوری (اختیاری):</i>
<code>/send all</code> + متن — گیرنده: all، active، free، expired یا یک/چند کد کاربر`;
const HELP = `🛡 <b>مدیریت RadLedger</b>

همه‌چیز با دکمه‌های پایین صفحه انجام می‌شود:
• ${MENU.dash} — آمار و میان‌بُر به هر گروه
• ${MENU.users} — فهرست صفحه‌بندی‌شده با فیلتر؛ روی هر کاربر بزن تا کارتش باز شود
• ${MENU.find} — یا مستقیم نام، تلفن یا کد کاربر را بنویس
• ${MENU.send} — پیام همگانی با پیش‌نمایش و الگوهای آماده
• ${MENU.soon} — اشتراک‌های نزدیک به پایان
• ${MENU.more} — خروجی فایل، پیام‌های ارسالی، راهنما

در کارت کاربر: تمدید ۳۰/۹۰/۳۶۵ روز، دائمی، روز دلخواه، پیام اختصاصی، پایان اشتراک، مسدود و حذف.

<i>دستورهای قدیمی هنوز کار می‌کنند:</i> /users /pending /find /user /grant /block /unblock /del /expiring /export /stats /send /msgs`;

function normCode(s) {
  s = en(s).trim().toUpperCase();
  if (/^[A-Z2-9]{8}$/.test(s)) s = 'RL-' + s;
  return CODE_RE.test(s) ? s : null;
}
const lineOf = (m, now) => {
  const s = metaStat(m, now);
  const extra = s.st === 'active' && s.plan === 'time' ? ` · ${fa(Math.max(0, daysLeft(s.exp, now)))} روز` : '';
  return `${EMO[s.st] || '⚪'} ${esc(m.n) || '—'} ${m.p ? '· ' + esc(m.p) : ''}${extra}`;
};

// ---------- حالت گفتگو (برای مراحل «بعدش متن بفرست») ----------
const getSt = (env) => env.DB.get('st', 'json');
const setSt = (env, s) => env.DB.put('st', JSON.stringify(s), { expirationTtl: 900 });
const clrSt = (env) => env.DB.delete('st');

// ---------- صفحه‌ها (هر کدام {text, markup} برمی‌گرداند) ----------
async function viewDash(env) {
  const all = await allMeta(env), now = Date.now(), c = countsOf(all, now);
  const n24 = all.filter((m) => now - (m.g || 0) < DAY).length, n7 = all.filter((m) => now - (m.g || 0) < 7 * DAY).length;
  const text = `📊 <b>داشبورد RadLedger</b>\n\n👥 کل کاربران: <b>${fa(all.length)}</b>\n🟢 اشتراک فعال: <b>${fa(c.active)}</b>\n🟡 رایگان: <b>${fa(c.free)}</b>\n🔴 منقضی: <b>${fa(c.expired)}</b>\n⛔ مسدود: <b>${fa(c.blocked)}</b>\n\n🆕 ثبت‌نام جدید: ${fa(n24)} نفر در ۲۴ ساعت · ${fa(n7)} نفر در ۷ روز\n⏰ انقضا تا ۷ روز آینده: <b>${fa(c.soon)}</b>\n\n<i>${jdate(now)}</i>`;
  return { text, markup: { inline_keyboard: [
    [btn(`🟡 رایگان ${fa(c.free)}`, 'l:free:1'), btn(`🟢 فعال ${fa(c.active)}`, 'l:active:1')],
    [btn(`🔴 منقضی ${fa(c.expired)}`, 'l:expired:1'), btn(`⏰ انقضا ${fa(c.soon)}`, 'l:soon:1')],
    [btn('👥 همهٔ کاربران', 'l:all:1'), btn(`⛔ مسدود ${fa(c.blocked)}`, 'l:blocked:1')],
    [btn('🔍 جستجو', 'fd'), btn('✉️ پیام همگانی', 'sd')],
    [btn('🔄 به‌روزرسانی', 'h')],
  ] } };
}
async function viewList(env, f, page) {
  if (!FILTERS[f]) f = 'all';
  const all = await allMeta(env), now = Date.now(), cnt = countsOf(all, now);
  let list = all.filter((m) => inFilter(m, f, now));
  list = f === 'soon' ? list.sort((a, b) => a.e - b.e) : list.sort((a, b) => (b.g || 0) - (a.g || 0));
  const per = 8, pages = Math.max(1, Math.ceil(list.length / per));
  page = Math.min(Math.max(1, page || 1), pages);
  const rows = list.slice((page - 1) * per, page * per).map((m) => [btn(btnLine(m, now), `u:${m.c}`)]);
  const chip = (k) => btn(`${k === f ? '• ' : ''}${FILTERS[k]} ${fa(cnt[k])}`, `l:${k}:1`);
  const kbd = [...rows, [chip('free'), chip('active'), chip('expired')], [chip('soon'), chip('blocked'), chip('all')]];
  if (pages > 1) kbd.push([btn('◀️', `l:${f}:${Math.max(1, page - 1)}`), btn(`${fa(page)} / ${fa(pages)}`, 'x'), btn('▶️', `l:${f}:${Math.min(pages, page + 1)}`)]);
  kbd.push([btn('🔍 جستجو', 'fd'), HOME]);
  const title = f === 'soon' ? '⏰ اشتراک‌های نزدیک به پایان (تا ۷ روز)' : FILTERS[f] === '👥 همه' ? '👥 همهٔ کاربران' : FILTERS[f];
  return { text: `${title} — ${fa(list.length)} نفر\n${list.length ? 'روی هر کاربر بزن تا کارتش باز شود 👇' : 'موردی پیدا نشد.'}`, markup: { inline_keyboard: kbd } };
}
async function searchView(env, q) {
  const needle = en(q).toLowerCase().trim(), dig = needle.replace(/\D/g, ''), now = Date.now();
  const hits = (await allMeta(env)).filter((m) => needle && (`${m.n} ${m.p} ${m.c} ${m.em || ''}`.toLowerCase().includes(needle) || (dig.length >= 4 && String(m.p || '').replace(/\D/g, '').includes(dig))));
  return { hits, now, q };
}
async function viewMore() {
  return { text: '⚙️ <b>بیشتر</b>', markup: { inline_keyboard: [
    [btn('📤 خروجی فهرست کاربران', 'ex')], [btn('📨 پیام‌های ارسال‌شده', 'ms')], [btn('❓ راهنما', 'hp')], [HOME],
  ] } };
}
async function viewMsgs(env) {
  const now = Date.now(), list = (await getMsgs(env)).filter((x) => now - x.ts < MSG_TTL).slice(-8).reverse();
  if (!list.length) return { text: 'پیامی ثبت نشده است.', markup: { inline_keyboard: [[btn('✉️ پیام جدید', 'sd'), HOME]] } };
  return {
    text: '📨 <b>پیام‌های فعال (۱۲ ساعت اخیر)</b>\n\n' + list.map((x, i) => `${fa(i + 1)}. → ${audName(x.to)}${x.l ? ' 🔗' : ''}\n${esc(x.t.slice(0, 60))}`).join('\n\n'),
    markup: { inline_keyboard: [...list.map((x, i) => [btn(`🗑 حذف ${fa(i + 1)}: ${x.t.slice(0, 20)}`, `um:${x.id}`)]), [btn('✉️ پیام جدید', 'sd'), HOME]] },
  };
}
async function viewSendMenu(env) {
  const all = await allMeta(env), now = Date.now(), n = (to) => fa(audCount(all, to, now));
  return { text: '✉️ <b>پیام همگانی</b>\n\nگیرندهٔ پیام را انتخاب کن:\n\n<i>پیام در اپ به‌صورت پاپ‌آپ نشان داده می‌شود و ۱۲ ساعت اعتبار دارد.</i>', markup: { inline_keyboard: [
    [btn(`${AUD.all} (${n('all')})`, 'sa:all'), btn(`${AUD.active} (${n('active')})`, 'sa:active')],
    [btn(`${AUD.free} (${n('free')})`, 'sa:free'), btn(`${AUD.expired} (${n('expired')})`, 'sa:expired')],
    [btn('📨 پیام‌های ارسال‌شده', 'ms'), HOME],
  ] } };
}
const viewSendPrompt = (to) => ({
  text: `✉️ گیرنده: <b>${audName(to)}</b>\n\nمتن پیام را همین‌جا بنویس و بفرست.\nبرای دکمهٔ لینک زیر پیام: <code>[خرید اشتراک](https://…)</code>\n\nیا یک الگوی آماده بزن:`,
  markup: { inline_keyboard: [[btn('🔁 یادآوری تمدید', 'st:1'), btn('🆕 نسخهٔ جدید اپ', 'st:2')], [btn('❌ انصراف', 'cx')]] },
});
const viewSendPreview = (s, n) => ({
  text: `👁 <b>پیش‌نمایش پیام</b>\nگیرنده: <b>${audName(s.to)}</b> (حدود ${fa(n)} نفر)${s.l ? `\n🔗 دکمه: ${esc(s.lb)}` : ''}\n\n${esc(s.t)}`,
  markup: { inline_keyboard: [[btn('✅ ارسال', 'sx')], [btn('✏️ ویرایش متن', 'se'), btn('❌ لغو', 'cx')]] },
});
const TEMPLATES = (C) => ({
  1: { t: 'اشتراک شما به‌زودی به پایان می‌رسد. برای تمدید از دکمهٔ زیر استفاده کنید.', l: C.support, lb: 'تمدید اشتراک' },
  2: { t: 'نسخهٔ جدید RadLedger منتشر شده است. برای دریافت و اطلاعات بیشتر از دکمهٔ زیر وارد شوید.', l: C.support, lb: 'دریافت نسخهٔ جدید' },
});
async function queueMsg(env, m) {
  const list = await getMsgs(env), now = Date.now();
  const id = Math.max(now, (list.length ? list[list.length - 1].id : 0) + 1);
  await putMsgs(env, list.filter((x) => now - x.ts < MSG_TTL).concat({ id, ts: now, t: m.t, l: m.l, lb: m.lb, to: m.to }));
  return id;
}
const sentText = (m, id, note = '') => `✅ پیام ثبت شد برای: <b>${audName(m.to)}</b>${m.l ? '\n🔗 دکمه: ' + esc(m.lb) : ''}\nشناسه: <code>${id}</code>\nهر کاربر هنگام اتصال بعدی اپ پاپ‌آپ را می‌بیند.${note}\n\n<i>پیش‌نمایش:</i>\n${esc(m.t)}`;

async function doExport(env, C) {
  const now = Date.now();
  const rows = (await allMeta(env)).map((m) => {
    const s = metaStat(m, now);
    return { code: m.c, name: m.n, phone: m.p, status: s.st, plan: s.plan, expires: s.exp ? new Date(s.exp).toISOString() : null, registered: m.g ? new Date(m.g).toISOString() : null };
  });
  const fd = new FormData();
  fd.append('chat_id', String(C.admin));
  fd.append('caption', `فهرست ${rows.length} کاربر`);
  fd.append('document', new Blob([JSON.stringify(rows, null, 2)], { type: 'application/json' }), 'radledger-users.json');
  try { await fetch(`https://api.telegram.org/bot${C.token}/sendDocument`, { method: 'POST', body: fd }); } catch (e) { return say(C, 'خطا در ارسال فایل'); }
}

// ارسال صفحه: از دکمه → ویرایش همان پیام؛ از متن → پیام تازه
const reply = (C, v) => say(C, v.text, v.markup ? { reply_markup: v.markup } : {});
async function edit(C, q, v) {
  const r = await tg(C, 'editMessageText', { chat_id: q.message.chat.id, message_id: q.message.message_id, text: v.text.slice(0, 4000), parse_mode: 'HTML', disable_web_page_preview: true, ...(v.markup ? { reply_markup: v.markup } : {}) });
  if (!r.ok && !/not modified/i.test(r.description || '')) await reply(C, v);
  return r;
}
const cardView = (r, head = '') => ({ text: (head ? head + '\n\n' : '') + card(r), markup: kb(r) });

async function showSearch(env, C, q, send = reply) {
  const { hits, now } = await searchView(env, q);
  if (hits.length === 1) { const r = await getRec(env, hits[0].c); if (r) return send(C, cardView(r)); }
  if (!hits.length) return send(C, { text: `نتیجه‌ای برای «${esc(q)}» پیدا نشد.\nنام، تلفن یا کد دیگری امتحان کن.`, markup: { inline_keyboard: [[btn('🔍 جستجوی دوباره', 'fd'), HOME]] } });
  const rows = hits.slice(0, 10).map((m) => [btn(btnLine(m, now), `u:${m.c}`)]);
  return send(C, { text: `🔍 «${esc(q)}» — ${fa(hits.length)} نتیجه${hits.length > 10 ? '\n(فقط ۱۰ مورد اول؛ دقیق‌تر بنویس)' : ''}`, markup: { inline_keyboard: [...rows, [btn('🔍 جستجوی دوباره', 'fd'), HOME]] } });
}

async function onMessage(env, C, msg) {
  if (msg.chat.id !== C.admin || (msg.from && msg.from.id !== C.admin)) {
    if (msg.chat.type === 'private') await tg(C, 'sendMessage', { chat_id: msg.chat.id, text: `این ربات اختصاصی است.\nپشتیبانی: ${C.support}` });
    return;
  }
  const text = (msg.text || '').trim();
  if (!text) return;

  // دکمه‌های منوی پایین
  const key = Object.keys(MENU).find((k) => MENU[k] === text);
  if (key) {
    await clrSt(env);
    if (key === 'dash') return reply(C, await viewDash(env));
    if (key === 'users') return reply(C, await viewList(env, 'all', 1));
    if (key === 'soon') return reply(C, await viewList(env, 'soon', 1));
    if (key === 'send') return reply(C, await viewSendMenu(env));
    if (key === 'more') return reply(C, await viewMore());
    if (key === 'find') { await setSt(env, { m: 'find' }); return say(C, '🔍 نام، شمارهٔ تلفن یا کد کاربر را بنویس…', { reply_markup: cancelKb }); }
  }

  // متن آزاد: ادامهٔ مرحلهٔ قبل، وگرنه جستجوی سریع
  if (!text.startsWith('/')) {
    const st = await getSt(env);
    if (!st) return showSearch(env, C, text);
    if (st.m === 'find') { await clrSt(env); return showSearch(env, C, text); }
    if (st.m === 'days') {
      const d = parseInt(en(text), 10);
      if (isNaN(d) || d < 0 || d > 3650) return say(C, 'عدد معتبر بفرست (۰ تا ۳۶۵۰ — صفر یعنی دائمی).', { reply_markup: cancelKb });
      const r = await getRec(env, st.c);
      await clrSt(env);
      if (!r) return say(C, 'کاربر پیدا نشد.');
      grant(r, d); await putRec(env, r);
      return reply(C, cardView(r, '✅ انجام شد'));
    }
    if (st.m === 'send') {
      const b = parseBody(text);
      if (!b.t) return say(C, 'متن پیام خالی است؛ دوباره بنویس.', { reply_markup: cancelKb });
      const s = { m: 'send', to: st.to, ...b };
      await setSt(env, s);
      return reply(C, viewSendPreview(s, audCount(await allMeta(env), s.to, Date.now())));
    }
    await clrSt(env);
    return showSearch(env, C, text);
  }

  // دستورهای متنی (قدیمی؛ هنوز فعال)
  await clrSt(env);
  const parts = text.split(/\s+/);
  let cmd = parts[0].slice(1).split('@')[0].toLowerCase();
  let args = parts.slice(1);
  if (cmd.startsWith('u_')) { args = ['RL-' + cmd.slice(2).toUpperCase()]; cmd = 'user'; }

  if (cmd === 'start' || cmd === 'menu') {
    await say(C, '🛡 <b>پنل مدیریت RadLedger</b>\nاز دکمه‌های پایین صفحه استفاده کن 👇', { reply_markup: MAIN_KB });
    return reply(C, await viewDash(env));
  }
  if (cmd === 'help') return say(C, HELP, { reply_markup: { inline_keyboard: [[HOME]] } });
  if (cmd === 'sendhelp') return say(C, SENDHELP);
  if (cmd === 'stats') return reply(C, await viewDash(env));
  if (cmd === 'export') return doExport(env, C);
  if (cmd === 'msgs') return reply(C, await viewMsgs(env));
  if (cmd === 'pending') return reply(C, await viewList(env, 'free', 1));
  if (cmd === 'expiring') return reply(C, await viewList(env, 'soon', 1));
  if (cmd === 'users') return reply(C, await viewList(env, 'all', parseInt(args[0], 10) || 1));
  if (cmd === 'find') {
    if (!args.length) { await setSt(env, { m: 'find' }); return say(C, '🔍 نام، شمارهٔ تلفن یا کد کاربر را بنویس…', { reply_markup: cancelKb }); }
    return showSearch(env, C, args.join(' '));
  }
  if (cmd === 'unsend') {
    const id = parseInt(args[0], 10), list = await getMsgs(env);
    if (!list.some((x) => x.id === id)) return say(C, 'پیامی با این شناسه پیدا نشد. /msgs');
    await putMsgs(env, list.filter((x) => x.id !== id));
    return say(C, '🗑 پیام حذف شد (برای کاربرانی که هنوز ندیده‌اند دیگر نمایش داده نمی‌شود).');
  }
  if (cmd === 'send') {
    const m = parseSend(text.replace(/^\/send(@\w+)?/i, ''));
    if (!m.to.length) return reply(C, { text: 'گیرنده مشخص نیست؛ از منوی زیر انتخاب کن یا /sendhelp را ببین.', markup: (await viewSendMenu(env)).markup });
    if (!m.t) return say(C, 'متن پیام خالی است.\n\n' + SENDHELP);
    let note = '';
    if (Array.isArray(m.to)) {
      const ok = [];
      for (const c of m.to) { if (await getRec(env, c)) ok.push(c); else note += `\n⚠️ کد ${c} پیدا نشد`; }
      if (!ok.length) return say(C, 'هیچ‌کدام از کدها پیدا نشد.' + note);
      m.to = ok;
    }
    const id = await queueMsg(env, m);
    return say(C, sentText(m, id, note));
  }

  const c = normCode(args[0]);
  if (!['user', 'grant', 'block', 'unblock', 'del'].includes(cmd)) return say(C, 'دستور ناشناخته. از دکمه‌های پایین استفاده کن یا /help');
  if (!c) return say(C, 'کد نامعتبر است. مثال: <code>RL-AB12CD34</code>');
  const r = await getRec(env, c);
  if (!r) return say(C, 'کاربری با این کد پیدا نشد.');

  if (cmd === 'user') return reply(C, cardView(r));
  if (cmd === 'grant') {
    const d = parseInt(args[1], 10);
    if (isNaN(d) || d < 0 || d > 3650) return say(C, 'مثال: <code>/grant RL-AB12CD34 30</code>  (۰ = دائمی)');
    grant(r, d); await putRec(env, r);
    return reply(C, cardView(r, '✅ انجام شد'));
  }
  if (cmd === 'block' || cmd === 'unblock') {
    r.blk = cmd === 'block'; await putRec(env, r);
    return reply(C, cardView(r, r.blk ? '⛔ مسدود شد' : '🔓 رفع مسدودی شد'));
  }
  if (cmd === 'del') return say(C, `حذف ${r.c} (${esc(r.name)})؟`, { reply_markup: confirmKb(`dd:${r.c}`, `i:${r.c}`, '🗑 بله، حذف شود') });
}

async function onCallback(env, C, q) {
  const ack = (text, alert) => tg(C, 'answerCallbackQuery', { callback_query_id: q.id, ...(text ? { text } : {}), ...(alert ? { show_alert: true } : {}) });
  if (q.from.id !== C.admin) return ack('مجاز نیستید');
  if (!q.message) return ack();
  const [act, c, arg] = String(q.data || '').split(':');
  const show = (v) => edit(C, q, v);

  // --- صفحه‌ها و مراحل بدون کاربر مشخص ---
  if (act === 'x') return ack();
  if (act === 'h') { await clrSt(env); await ack(); return show(await viewDash(env)); }
  if (act === 'cx') { await clrSt(env); await ack('لغو شد'); return show(await viewDash(env)); }
  if (act === 'l') { await ack(); return show(await viewList(env, c, parseInt(arg, 10) || 1)); }
  if (act === 'fd') { await setSt(env, { m: 'find' }); await ack(); return show({ text: '🔍 نام، شمارهٔ تلفن یا کد کاربر را بنویس و بفرست…', markup: cancelKb }); }
  if (act === 'mr') { await ack(); return show(await viewMore()); }
  if (act === 'hp') { await ack(); return show({ text: HELP, markup: { inline_keyboard: [[HOME]] } }); }
  if (act === 'ex') { await ack('در حال ارسال فایل…'); return doExport(env, C); }
  if (act === 'ms') { await ack(); return show(await viewMsgs(env)); }
  if (act === 'um') {
    const id = parseInt(c, 10), list = await getMsgs(env);
    await putMsgs(env, list.filter((x) => x.id !== id));
    await ack('🗑 پیام حذف شد');
    return show(await viewMsgs(env));
  }
  if (act === 'sd') { await clrSt(env); await ack(); return show(await viewSendMenu(env)); }
  if (act === 'sa') {
    if (!AUD[c]) return ack();
    await setSt(env, { m: 'send', to: c }); await ack();
    return show(viewSendPrompt(c));
  }
  if (act === 'st') {
    const st = await getSt(env), t = TEMPLATES(C)[c];
    if (!t || !st || st.m !== 'send') { await ack('زمانش گذشته؛ دوباره شروع کن', true); return show(await viewSendMenu(env)); }
    const s = { m: 'send', to: st.to, ...t };
    await setSt(env, s); await ack();
    return show(viewSendPreview(s, audCount(await allMeta(env), s.to, Date.now())));
  }
  if (act === 'se') {
    const st = await getSt(env);
    if (!st || st.m !== 'send') { await ack('زمانش گذشته؛ دوباره شروع کن', true); return show(await viewSendMenu(env)); }
    await setSt(env, { m: 'send', to: st.to }); await ack();
    return show(viewSendPrompt(st.to));
  }
  if (act === 'sx') {
    const st = await getSt(env);
    if (!st || st.m !== 'send' || !st.t) { await ack('زمانش گذشته؛ دوباره شروع کن', true); return show(await viewSendMenu(env)); }
    const id = await queueMsg(env, st);
    await clrSt(env); await ack('✅ ارسال شد');
    return show({ text: sentText(st, id), markup: { inline_keyboard: [[btn('📨 پیام‌های ارسال‌شده', 'ms'), HOME]] } });
  }

  // --- کارهای مربوط به یک کاربر ---
  const r = CODE_RE.test(c) ? await getRec(env, c) : null;
  if (!r) return ack('کاربر پیدا نشد', true);
  if (act === 'u' || act === 'i') { await ack(); return show(cardView(r)); }
  if (act === 'g') {
    const d = parseInt(arg, 10);
    if (![0, 30, 90, 365].includes(d)) return ack();
    grant(r, d); await putRec(env, r); await ack('✅ انجام شد');
    return show(cardView(r));
  }
  if (act === 'cd') {
    await setSt(env, { m: 'days', c }); await ack();
    return show({ text: `✏️ برای <b>${esc(r.name)}</b> چند روز اضافه شود؟\nعدد را بنویس و بفرست (۰ = دائمی).`, markup: cancelKb });
  }
  if (act === 'm') {
    await setSt(env, { m: 'send', to: [c] }); await ack();
    return show({ text: `✉️ پیام اختصاصی برای <b>${esc(r.name)}</b>\n\nمتن را بنویس و بفرست.\nبرای دکمهٔ لینک: <code>[عنوان](https://…)</code>`, markup: cancelKb });
  }
  if (act === 'b' || act === 'ub') {
    r.blk = act === 'b'; await putRec(env, r); await ack(r.blk ? '⛔ مسدود شد' : '🔓 رفع مسدودی شد');
    return show(cardView(r));
  }
  if (act === 'rv') { await ack(); return show({ text: `پایان اشتراک <b>${esc(r.name)}</b>؟\nبه نسخهٔ رایگان برمی‌گردد (اطلاعاتش در اپ می‌ماند).`, markup: confirmKb(`rvv:${c}`, `i:${c}`, '⏹ بله، پایان اشتراک') }); }
  if (act === 'rvv') {
    r.act = false; r.plan = ''; r.exp = 0; await putRec(env, r); await ack('اشتراک پایان یافت');
    return show(cardView(r));
  }
  if (act === 'd') { await ack(); return show({ text: `حذف <b>${esc(r.name)}</b> (${r.c})؟\nاین کار برگشت‌پذیر نیست.`, markup: confirmKb(`dd:${c}`, `i:${c}`, '🗑 بله، حذف شود') }); }
  if (act === 'dd') {
    await env.DB.delete('u:' + c); await ack('حذف شد');
    return show({ text: `🗑 ${esc(r.name)} (${c}) حذف شد.`, markup: { inline_keyboard: [[btn('🔙 فهرست کاربران', 'l:all:1'), HOME]] } });
  }
  return ack();
}

// ---------- app API ----------
async function apiRegister(env, C, ctx, req) {
  let b;
  try { b = JSON.parse(await req.text()); } catch (e) { return json({ error: 'bad json' }, 400); }
  const c = String(b.c || ''), n = String(b.n || '');
  if (!CODE_RE.test(c) || n.length < 8 || n.length > 64) return json({ error: 'bad request' }, 400);
  const name = clean(b.name, 60), phone = clean(b.phone, 20), biz = clean(b.biz, 60), ver = clean(b.ver, 12);
  const em0 = clean(b.email, 80).toLowerCase(), email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em0) ? em0 : '';
  if (name.length < 2 || phone.replace(/\D/g, '').length < 7) return json({ error: 'name/phone required' }, 400);
  const now = Date.now();
  let r = await getRec(env, c);
  if (!r) {
    if (await limited(env, req, 'reg', 60, 3600)) return json({ error: 'rate limited' }, 429);
    r = { c, name, phone, biz, email, reg: now, seen: now, act: false, blk: false, plan: '', exp: 0, ver };
    // همان ایمیل قبلاً با کد دستگاه دیگری ثبت شده؟ (احتمالاً تعویض گوشی) — به مدیر هشدار می‌دهیم؛ انتقال اشتراک خودکار نیست چون ایمیل در سرور تأیید نمی‌شود
    const dup = email ? (await allMeta(env)).filter((m) => m.c !== c && m.em === email) : [];
    await putRec(env, r);
    const hint = dup.length ? '\n\n⚠️ <b>این ایمیل قبلاً ثبت شده</b> (احتمالاً تعویض دستگاه):\n' + dup.slice(0, 3).map((m) => lineOf(m, now) + ' <code>' + m.c + '</code>').join('\n') : '';
    ctx.waitUntil(say(C, '🆕 <b>ثبت‌نام جدید (نسخهٔ رایگان)</b>\n\n' + card(r) + hint, { reply_markup: kb(r) }));
  } else {
    const changed = r.name !== name || r.phone !== phone || r.biz !== biz || (email && r.email !== email);
    if (changed && (await limited(env, req, 'upd', 30, 3600))) return json({ error: 'rate limited' }, 429);
    Object.assign(r, { name, phone, biz, seen: now, ver: ver || r.ver, ...(email ? { email } : {}) });
    await putRec(env, r);
    if (changed) ctx.waitUntil(say(C, '✏️ پروفایل کاربر به‌روز شد\n\n' + card(r), { reply_markup: kb(r) }));
  }
  return json(await signed(C, c, n, r, await inboxFor(env, r, b.ms)));
}

async function apiStatus(env, C, url) {
  const c = url.searchParams.get('c') || '', n = url.searchParams.get('n') || '';
  if (!CODE_RE.test(c) || n.length < 8 || n.length > 64) return json({ error: 'bad request' }, 400);
  const r = await getRec(env, c);
  if (r && Date.now() - (r.seen || 0) > 6 * HOUR) { // کاهش نوشتن در KV: حداکثر هر ۶ ساعت
    r.seen = Date.now();
    const v = clean(url.searchParams.get('v'), 12); if (v) r.ver = v;
    await putRec(env, r);
  }
  return json(await signed(C, c, n, r, await inboxFor(env, r, url.searchParams.get('ms'))));
}

// ---------- cron: گزارش روزانهٔ انقضا ----------
async function daily(env, C) {
  const now = Date.now();
  const all = await allMeta(env);
  const soon = all.filter((m) => { const s = metaStat(m, now); return s.st === 'active' && s.plan === 'time' && daysLeft(s.exp, now) <= 3; });
  const gone = all.filter((m) => m.a && !m.b && m.pl === 'time' && m.e <= now && now - m.e < DAY);
  if (!soon.length && !gone.length) return;
  let t = '🗓 <b>گزارش روزانه</b>\n';
  if (soon.length) t += `\n⏰ تا ۳ روز دیگر منقضی می‌شوند (${fa(soon.length)}):\n` + soon.slice(0, 15).map((m) => lineOf(m, now)).join('\n') + '\n';
  if (gone.length) t += `\n🔴 دیروز/امروز منقضی شدند (${fa(gone.length)}):\n` + gone.slice(0, 15).map((m) => lineOf(m, now)).join('\n');
  const rows = soon.concat(gone).slice(0, 8).map((m) => [btn(btnLine(m, now), `u:${m.c}`)]);
  await say(C, t, { reply_markup: { inline_keyboard: [...rows, [HOME]] } });
}

// ---------- entry ----------
export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    try {
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
      const C = cfg(env);
      const text = (s, status = 200) => new Response(s, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });

      if (url.pathname === '/setup') {
        if (!C) return text('❌ تنظیمات ناقص است: BOT_TOKEN, ADMIN_ID, WEBHOOK_SECRET, SIGN_KEY و KV binding با نام DB را بررسی کنید.', 500);
        if (!safeEq(url.searchParams.get('key'), C.hook)) return text('forbidden — آدرس را با ?key=WEBHOOK_SECRET باز کنید', 403);
        const hook = await tg(C, 'setWebhook', { url: url.origin + '/tg', secret_token: C.hook, allowed_updates: ['message', 'callback_query'], drop_pending_updates: true });
        await tg(C, 'setMyCommands', { commands: [
          { command: 'menu', description: 'منوی مدیریت' },
          { command: 'stats', description: 'داشبورد' },
          { command: 'users', description: 'فهرست کاربران' },
          { command: 'help', description: 'راهنما' },
        ] });
        if (hook.ok) await say(C, '✅ سرور لایسنس RadLedger فعال شد.\nمنوی مدیریت را با /menu باز کن 👇', { reply_markup: MAIN_KB });
        return text(hook.ok ? '✅ OK — ربات متصل شد. به تلگرام بروید و /start بزنید.' : '❌ ' + JSON.stringify(hook), hook.ok ? 200 : 500);
      }

      if (url.pathname.startsWith('/api/') || url.pathname === '/tg') {
        if (!C) return json({ error: 'server not configured' }, 500);
        if (url.pathname === '/api/status' && req.method === 'GET') return await apiStatus(env, C, url);
        if (url.pathname === '/api/register' && req.method === 'POST') return await apiRegister(env, C, ctx, req);
        if (url.pathname === '/tg' && req.method === 'POST') {
          if (!safeEq(req.headers.get('X-Telegram-Bot-Api-Secret-Token'), C.hook)) return new Response('forbidden', { status: 403 });
          try {
            const u = await req.json();
            if (u.message) await onMessage(env, C, u.message);
            else if (u.callback_query) await onCallback(env, C, u.callback_query);
          } catch (e) { /* همیشه 200 تا تلگرام آپدیت را دوباره نفرستد */ }
          return new Response('ok');
        }
      }
      return text('RadLedger license server — OK');
    } catch (e) {
      return json({ error: 'server error' }, 500);
    }
  },

  async scheduled(event, env, ctx) {
    const C = cfg(env);
    if (C) ctx.waitUntil(daily(env, C));
  },
};
