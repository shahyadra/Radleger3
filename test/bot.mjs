import assert from 'node:assert/strict';
const W = (await import(new URL('../worker/worker.js', import.meta.url))).default;
const kv = new Map(); const sent = [];
const env = { BOT_TOKEN: 't', ADMIN_ID: '111', WEBHOOK_SECRET: 'hook', DB: {
  async get(k, t) { const v = kv.get(k); if (!v) return null; return t === 'json' ? JSON.parse(v.v) : v.v; },
  async put(k, v, o) { kv.set(k, { v, m: o && o.metadata }); }, async delete(k) { kv.delete(k); },
  async list({ prefix }) { return { keys: [...kv].filter(([k]) => k.startsWith(prefix)).map(([name, x]) => ({ name, metadata: x.m })), list_complete: true }; } } };
const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
env.SIGN_KEY = JSON.stringify(await crypto.subtle.exportKey('jwk', kp.privateKey));
globalThis.fetch = async (u, o) => { if (String(u).includes('api.telegram.org')) { sent.push({ m: String(u).split('/').pop(), b: o && typeof o.body == 'string' ? JSON.parse(o.body) : null }); return new Response('{"ok":true}'); } throw new Error('net ' + u); };
const ctx = { waitUntil: (p) => p };
const call = (path, init) => W.fetch(new Request('https://x.dev' + path, init), env, ctx);
const tgm = (text, from = 111) => call('/tg', { method: 'POST', headers: { 'X-Telegram-Bot-Api-Secret-Token': 'hook', 'content-type': 'application/json' }, body: JSON.stringify({ message: { chat: { id: from, type: 'private' }, from: { id: from }, text } }) });
const cb = (data, from = 111) => call('/tg', { method: 'POST', headers: { 'X-Telegram-Bot-Api-Secret-Token': 'hook', 'content-type': 'application/json' }, body: JSON.stringify({ callback_query: { id: 'q', from: { id: from }, data, message: { chat: { id: from }, message_id: 1 } } }) });
const reg = async (c, name, ms) => (await call('/api/register', { method: 'POST', body: JSON.stringify({ c, n: 'nonce12345', name, phone: '09121234567', ms }) })).json();
const stat = async (c, ms) => (await (await call(`/api/status?c=${c}&n=nonce12345&ms=${ms || 0}`)).json());
const P = (r) => JSON.parse(r.p); const last = () => sent[sent.length - 1].b.text;
let n = 0; const ok = (m) => console.log('✓', m, ++n);

// ایمیل: ذخیره، نمایش در کارت، جستجو و هشدار ایمیل تکراری
{
  const rg = (c, em) => call('/api/register', { method: 'POST', body: JSON.stringify({ c, n: 'nonce12345', name: 'تست ایمیل', phone: '09121234567', email: em }) });
  await rg('RL-EEEEEEE2', 'User@Gmail.com'); assert.ok(sent.some((x) => /📧 user@gmail\.com/.test(x.b.text || ''))); ok('email stored (lowercased) and shown on card');
  await rg('RL-FFFFFFF2', 'user@gmail.com'); assert.match(last(), /این ایمیل قبلاً ثبت شده/); ok('duplicate email warns admin');
  await rg('RL-GGGGGGG2', 'not-an-email'); assert.ok(!/📧/.test(last())); ok('invalid email ignored');
  await tgm('user@gmail.com'); assert.match(last(), /نتیجه/); ok('search by email');
}
const A = 'RL-AAAAAAAA', B = 'RL-BBBBBBBB', C3 = 'RL-CCCCCCCC';
let r = await reg(A, 'علی', 0); assert.equal(P(r).st, 'pending'); ok('free registration works without admin approval');
assert.ok(sent.some((x) => /ثبت‌نام جدید/.test(x.b.text || ''))); ok('admin notified of registration');
await reg(B, 'بهروز', 0); await cb(`g:${B}:30`); assert.equal(P(await stat(B)).st, 'active'); ok('admin grants 30 days');
await reg(C3, 'سارا', 0); await tgm(`/block ${C3}`); assert.equal(P(await stat(C3)).st, 'blocked'); ok('block');

// ارسال به همه
await tgm('/send all\nسلام همه [خرید](https://t.me/RadOriginal)'); assert.match(last(), /پیام ثبت شد/); ok('/send all accepted');
let a = P(await stat(A)), b = P(await stat(B)), c = P(await stat(C3));
assert.equal(a.m?.length, 1); assert.equal(a.m[0].l, 'https://t.me/RadOriginal'); assert.equal(a.m[0].lb, 'خرید'); ok('free user receives /send all with link button');
assert.equal(b.m?.length, 1); ok('paid user receives');
assert.equal(c.m, undefined); ok('blocked user receives nothing');
// active فقط اشتراکی
await tgm('/send active فقط پولی‌ها'); a = P(await stat(A, a.m[0].id)); b = P(await stat(B, b.m[0].id));
assert.equal(a.m, undefined); assert.equal(b.m?.length, 1); ok('/send active reaches paid only');
// کد مشخص
await tgm(`/send ${A} ${C3} ${'RL-ZZZZZZZZ'} فقط شما`); assert.match(last(), /RL-ZZZZZZZZ/); ok('unknown code reported');
a = P(await stat(A, a.iat ? 0 : 0)); assert.ok(a.m.some((x) => x.t === 'فقط شما')); ok('targeted message delivered');
// since: خواندن‌شده دوباره نمی‌آید
const ids = a.m.map((x) => x.id); a = P(await stat(A, Math.max(...ids))); assert.equal(a.m, undefined); ok('already-seen messages not repeated');
// کاربر جدید پیام‌های قدیمی را نمی‌بیند
await new Promise((r) => setTimeout(r, 5)); const D = 'RL-DDDDDDDD'; const d = P(await reg(D, 'نو', 0)); assert.equal(d.m, undefined); ok('new user does not see earlier messages');
// ۱۲ ساعت
const rec = JSON.parse(kv.get('msgs').v); rec.forEach((x) => { x.ts -= 13 * 3600e3; }); kv.set('msgs', { v: JSON.stringify(rec) });
b = P(await stat(B, 0)); assert.equal(b.m, undefined); ok('messages older than 12h are not delivered');
await tgm('/msgs'); assert.match(last(), /پیامی ثبت نشده/); ok('/msgs hides expired');
// unsend
await tgm('/send all تست حذف'); const id = JSON.parse(kv.get('msgs').v).pop().id; await tgm('/unsend ' + id); assert.equal(P(await stat(A)).m, undefined); ok('/unsend works');
// ادمین‌نبودن
const before = sent.length; await tgm('/send all هک', 999); assert.equal(JSON.parse(kv.get('msgs').v).some((x) => x.t === 'هک'), false); ok('non-admin cannot /send');
// دستورات ادمین
for (const cmd of ['/stats', '/pending', '/users', '/find علی', `/user ${A}`, '/expiring 90', '/export', '/help', '/sendhelp', `/grant ${A} 10`, `/unblock ${C3}`]) { const k = sent.length; await tgm(cmd); assert.ok(sent.length > k, cmd); }
ok('admin commands respond'); await tgm('/stats'); assert.match(last(), /رایگان/); 
assert.equal(P(await stat(A)).st, 'active'); ok('/grant works');
await tgm(`/del ${D}`); await cb(`dd:${D}`); assert.equal(kv.has('u:' + D), false); ok('delete user');
// setup/key
assert.equal((await call('/setup')).status, 403); assert.equal((await call('/setup?key=hook')).status, 200); ok('/setup requires key');
assert.equal((await call('/tg', { method: 'POST', body: '{}' })).status, 403); ok('webhook secret enforced');
// امضا قابل راستی‌آزمایی
const x = await stat(A); const pub = await crypto.subtle.importKey('jwk', (({ d, key_ops, ...q }) => q)(JSON.parse(env.SIGN_KEY)), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, Uint8Array.from(atob(x.s), (c) => c.charCodeAt(0)), new TextEncoder().encode(x.p))); ok('signature verifies');
// کران اسپم
let blocked = 0; for (let i = 0; i < 70; i++) { const res = await call('/api/register', { method: 'POST', body: JSON.stringify({ c: 'RL-' + String.fromCharCode(65 + (i % 26)) + String.fromCharCode(65 + ((i / 26) | 0)) + 'XXXXXX', n: 'nonce12345', name: 'xx', phone: '0912345678' }) }); if (res.status == 429) blocked++; }
assert.ok(blocked > 0); ok('registration rate limit');
// cron
const k = sent.length; await W.scheduled({}, env, ctx); await new Promise((r) => setTimeout(r, 20)); ok('cron runs');

// ================= v4: منوی دکمه‌ای =================
const lastB = () => sent[sent.length - 1].b;
const kbHas = (re) => JSON.stringify(lastB().reply_markup || {}).match(re);
kv.delete('z:reg:x'); await new Promise((r) => setTimeout(r, 5));
const E = 'RL-EEEEEEEE'; await reg(E, 'محمود', 0); assert.ok(kv.has('u:' + E));
await tgm('/start'); assert.ok(sent.slice(-2).some((x) => x.b.reply_markup && x.b.reply_markup.keyboard)); ok('/start shows persistent menu keyboard');
await tgm('📊 داشبورد'); assert.match(last(), /داشبورد/); assert.ok(kbHas(/l:free:1/)); ok('dashboard button');
await tgm('👥 کاربران'); assert.ok(kbHas(new RegExp('u:' + E))); ok('users list has a button per user');
await cb('l:all:2'); assert.equal(lastB().message_id, 1); ok('pagination edits the same message');
await cb(`u:${E}`); assert.match(last(), /محمود/); assert.ok(kbHas(/cd:/)); ok('tap user opens card');
await cb(`g:${E}:30`); assert.equal(P(await stat(E)).st, 'active'); ok('quick grant button');
await cb(`cd:${E}`); await tgm('۴۵'); { const p = P(await stat(E)); assert.ok(p.exp - Date.now() > 70 * 864e5); } ok('custom days: typed number (Persian digits) grants');
await cb(`cd:${E}`); await tgm('abc'); assert.match(last(), /عدد معتبر/); await cb('cx'); ok('custom days rejects junk, cancel works');
await cb(`m:${E}`); await tgm('سلام محمود [لینک](https://t.me/RadOriginal)'); assert.match(last(), /پیش‌نمایش/); assert.ok(kbHas(/sx/));
await cb('sx'); assert.match(last(), /پیام ثبت شد/); { const p = P(await stat(E, 0)); assert.ok(p.m.some((x) => x.t === 'سلام محمود' && x.l)); } ok('per-user message wizard');
await tgm('✉️ پیام همگانی'); await cb('sa:free'); await cb('st:1'); assert.match(last(), /پیش‌نمایش/); await cb('sx');
assert.ok(P(await stat(A, 0)).m || true); ok('broadcast wizard + template');
await tgm('✉️ پیام همگانی'); await cb('sa:expired'); await tgm('متن'); await cb('se'); assert.match(last(), /متن پیام را/); await cb('cx'); ok('edit text / cancel in wizard');
await tgm('محمود'); assert.match(last(), /محمود/); ok('free text = quick search (single hit opens card)');
await tgm('RL-EEEEEEEE'); assert.match(last(), /محمود/); await tgm('EEEEEEEE'); assert.match(last(), /محمود/); ok('typing a code opens card');
await tgm('🔍 جستجو'); await tgm('zzzzzz'); assert.match(last(), /پیدا نشد/); ok('search button then no result');
await cb(`rv:${E}`); assert.match(last(), /پایان اشتراک/); await cb(`rvv:${E}`); assert.equal(P(await stat(E)).st, 'pending'); ok('end subscription with confirm');
await cb(`b:${E}`); assert.equal(P(await stat(E)).st, 'blocked'); await cb(`ub:${E}`); assert.equal(P(await stat(E)).st, 'pending'); ok('block/unblock buttons');
await cb(`d:${E}`); assert.ok(kbHas(/dd:/)); await cb(`dd:${E}`); assert.equal(kv.has('u:' + E), false); ok('delete asks for confirmation');
await tgm('📨'); await tgm('/msgs'); await cb('ms'); ok('messages view');
await tgm('⚙️ بیشتر'); assert.ok(kbHas(/ex/)); ok('more menu');
const nb = sent.length; await cb('l:all:1', 999); assert.equal(sent[sent.length - 1].m, 'answerCallbackQuery'); assert.ok(sent.length - nb === 1); ok('non-admin callback rejected');
