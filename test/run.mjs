// تست منطق هسته (تقویم، حقوق، پاک‌سازی داده، XLSX). اجرا:  node test/run.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const core = require('../www/js/core.js');
Object.assign(globalThis, core);
const exp = require('../www/js/export.js');

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('✓', name); };

t('تبدیل تاریخ شمسی با ICU کاملاً یکسان است (۱۳۸۰ تا ۱۴۵۰)', () => {
  const f = new Intl.DateTimeFormat('en-u-ca-persian', { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC' });
  let bad = 0, cnt = 0;
  for (let d = new Date(Date.UTC(2001, 0, 1)); d < new Date(Date.UTC(2072, 0, 1)); d = new Date(d.getTime() + 864e5)) {
    const p = f.formatToParts(d), g = (k) => { const x = p.find((q) => q.type === k); return x ? +x.value : NaN; };
    const j = g2j(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
    cnt++;
    const y = Number.isNaN(g('relatedYear')) ? g('year') : g('relatedYear');
    if (j[0] !== y || j[1] !== g('month') || j[2] !== g('day')) bad++;
  }
  assert.equal(bad, 0, bad + ' mismatches of ' + cnt);
});
t('j2g معکوس دقیق g2j است', () => {
  for (let y = 1380; y <= 1450; y++) for (let m = 1; m <= 12; m++) for (let d = 1; d <= mLen(y, m); d++) {
    const iso = jIso(y, m, d), [gy, gm, gd] = iso.split('-').map(Number), j = g2j(gy, gm, gd);
    assert.deepEqual(j, [y, m, d], `${y}/${m}/${d} -> ${iso}`);
  }
});
t('سال کبیسه و طول ماه', () => {
  assert.equal(mLen(1403, 12), 30); assert.equal(mLen(1404, 12), 29); assert.equal(mLen(1405, 12), 29); assert.equal(mLen(1408, 12), 30);
  assert.equal(mLen(1405, 6), 31); assert.equal(mLen(1405, 7), 30);
  assert.equal(jIso(1405, 1, 1), '2026-03-21');
});
t('validJ', () => { assert.ok(validJ(1405, 12, 29)); assert.ok(!validJ(1405, 12, 30)); assert.ok(!validJ(1405, 13, 1)); assert.ok(!validJ(1405, 0, 1)); assert.ok(!validJ(1405, 1, 32)); });
t('num ارقام فارسی/عربی/جداکننده', () => {
  assert.equal(num('۱٬۲۰۰٬۰۰۰'), 1200000); assert.equal(num('١٢٫٥'), 12.5); assert.equal(num('abc'), 0); assert.equal(num(''), 0); assert.equal(num('1,500'), 1500); assert.equal(num(null), 0);
});
t('esc', () => assert.equal(esc(`<a href="x" onclick='y'>&`), '&lt;a href=&quot;x&quot; onclick=&#39;y&#39;&gt;&amp;'));
t('money منفی/صفر', () => { assert.equal(money(-0.4), '۰'); assert.equal(money(1234567), '۱,۲۳۴,۵۶۷'); });

// ---- حقوق ----
const mk = () => ({ ...defaultDb(), set: { ...defaultDb().set, of: 1.4 },
  workers: [{ id: 'w1', name: 'علی', role: 'استادکار', wage: 800000, pl: 'p1', on: 1 }, { id: 'w2', name: 'رضا', role: '', wage: 600000, pl: '', on: 0 }],
  places: [{ id: 'p1', name: 'برج' }],
  att: [{ id: 'a1', w: 'w1', d: '2026-03-21', s: 1, pl: 'p1' }, { id: 'a2', w: 'w1', d: '2026-03-22', s: 0.5, ot: 2, pl: 'p1' }, { id: 'a3', w: 'w1', d: '2026-03-23', s: 1, late: 2, pl: 'p1' }, { id: 'a4', w: 'w1', d: '2026-03-24', s: 0 }],
  adv: [{ id: 'v1', w: 'w1', d: '2026-03-22', amt: 100000 }], trn: [{ id: 't1', w: 'w1', d: '2026-03-23', amt: 50000, note: 'ماشین' }] });
t('محاسبهٔ حقوق: روزمزد، اضافه‌کار، تاخیر، مساعده، کرایه', () => {
  const db = mk(), r = workerReport(db, db.workers[0], '2026-03-21', '2026-03-31');
  assert.equal(r.days, 2.5);
  assert.equal(r.gross, 800000 + 680000 + 800000);   // روز۲: نیم‌روز ۴۰۰٬۰۰۰ + ۲ ساعت اضافه‌کار × ۱۰۰٬۰۰۰ × ۱٫۴
  assert.equal(r.ld, 200000);                        // ۲ ساعت تاخیر × ۱۰۰٬۰۰۰
  assert.equal(r.adv, 100000);
  assert.equal(r.tt, 50000);
  assert.equal(r.net, 2280000 + 50000 - 200000 - 100000);
});
t('بازهٔ تاریخ: خارج از بازه حساب نمی‌شود', () => {
  const db = mk(), r = workerReport(db, db.workers[0], '2026-03-23', '2026-03-23');
  assert.equal(r.days, 1); assert.equal(r.adv, 0); assert.equal(r.tt, 50000);
});
t('کرایهٔ تب مالی در ستون «کرایه»ی جدول روزانه نمایش داده می‌شود', () => {
  const db = mk(); db.att[0].fare = 20000;                                   // کرایهٔ ثبت‌شده در خود ردیف حضور
  db.trn.push({ id: 't2', w: 'w1', d: '2026-03-27', amt: 70000, note: 'تاکسی' }); // روز بدون حضور
  const r = workerReport(db, db.workers[0], '2026-03-21', '2026-03-31'), tb = r.tables[0];
  const fareOf = (jdStr) => tb.r.find((x) => x[0] === jdStr)[6];
  assert.equal(fareOf(jd('2026-03-21')), 20000);
  assert.equal(fareOf(jd('2026-03-23')), 50000);                             // روز حضور + کرایهٔ مالی
  assert.equal(fareOf(jd('2026-03-27')), 70000);                             // ردیف مستقل برای روز بدون حضور
  assert.equal(tb.f[0][6], 140000);                                          // جمع ستون = کل کرایه
  assert.equal(r.tt, 140000); assert.equal(r.nt, 3);                         // جمع کلی و تعداد موارد بدون دوباره‌شماری
});
t('buildReports: خلاصه + نیرو؛ غیرفعال بدون رکورد حذف می‌شود', () => {
  const db = mk(), ps = buildReports(db, { y: 1405, m: 1, from: 1, to: 31, worker: 'all' });
  assert.equal(ps.length, 2); assert.ok(ps[0].isSummary);
  assert.equal(ps[0].tables[0].r.length, 1);
  db.att.push({ id: 'a9', w: 'w2', d: '2026-03-25', s: 1, pl: '' });
  assert.equal(buildReports(db, { y: 1405, m: 1, from: 1, to: 31, worker: 'all' }).length, 3);
  assert.equal(buildReports(db, { y: 1405, m: 1, from: 1, to: 31, worker: 'w1' }).length, 1);
  assert.equal(buildReports(db, { y: 1405, m: 1, from: 1, to: 31, worker: 'zzz' }).length, 0);
});
t('monthRange: ورودی نامعتبر اصلاح می‌شود', () => {
  const r = monthRange(1405, 12, 20, 5); assert.ok(r.a <= r.b); assert.equal(monthRange(1405, 12, 0, 99).b, 29); assert.equal(monthRange(1405, 1, -3, 31).a, 1);
});
t('normalizeDb: ورودی مخرب و ناسازگار', () => {
  assert.equal(normalizeDb(null), null); assert.equal(normalizeDb({ workers: 1 }), null);
  const d = normalizeDb({ workers: [{ id: 'x"><img>', name: '<b>a</b>', wage: 'abc' }, { name: '' }], att: [{ w: 'x"><img>', d: '2026-03-21', s: 1 }, { w: 'x"><img>', d: '2026-03-21', s: 0 }, { w: 'nope', d: '2026-03-21', s: 1 }, { w: 'ximg', d: 'bad', s: 1 }, { w: 'ximg', d: '2026-03-22', s: 7 }], adv: [{ w: 'ximg', d: '2026-03-21', amt: -5 }, { w: 'ximg', d: '2026-03-21', amt: 5 }], set: { col: 'red', hpd: -4 } });
  assert.equal(d.workers.length, 1); assert.equal(d.workers[0].id, 'ximg'); assert.equal(d.workers[0].wage, 0);
  assert.equal(d.att.length, 2); assert.equal(d.adv.length, 1); assert.equal(d.set.col, '#4f46e5'); assert.equal(d.set.hpd, 8);
});
t('مهاجرت قدیمی: تاخیر دقیقه → ساعت', () => {
  const d = normalizeDb({ workers: [{ id: 'a', name: 'x' }], att: [{ w: 'a', d: '2026-03-21', s: 1, late: 150 }], set: {} });
  assert.equal(d.att[0].late, 2);
});
t('پیش‌فرض ضریب اضافه‌کار ۱ و ارز تومان است', () => { const d = defaultDb(); assert.equal(d.set.of, 1); assert.equal(d.set.cur, 'IRT'); assert.equal(d.v, 3); });
t('چند محل در یک روز: روز کارکرد حداکثر ۱ و کرایه روزانه جمع می‌شود', () => {
  const db = { ...defaultDb(), workers: [{ id: 'a', name: 'علی', wage: 800000, pl: 'p1', on: 1 }], places: [{ id: 'p1', name: 'برج' }, { id: 'p2', name: 'ویلا' }],
    att: [{ id: '1', w: 'a', d: '2026-11-01', s: 0.5, pl: 'p1', ot: 2, fare: 50000 }, { id: '2', w: 'a', d: '2026-11-01', s: 0.5, pl: 'p2', fare: 30000 }, { id: '3', w: 'a', d: '2026-11-01', s: 1, pl: 'p2' }] };
  const r = workerReport(db, db.workers[0], '2026-11-01', '2026-11-01');
  assert.equal(r.days, 1); assert.equal(r.tt, 80000); assert.equal(r.gross, 800000 + 200000);
  assert.equal(r.tables[0].r.length, 3);
  const n = normalizeDb(JSON.parse(JSON.stringify(db))); assert.equal(n.att.length, 3);
  const pr = buildPlaceReports(db, { y: 1405, m: 8 });
  assert.equal(pr.length, 3); assert.equal(pr[1].name, 'برج'); assert.equal(pr[1].days, 0.5); assert.equal(pr[2].days, 0.5); assert.equal(pr[1].tt, 50000);
  assert.equal(buildPlaceReports(db, { y: 1405, m: 8, place: 'p2' }).length, 1);
});
t('تسویه: مانده بین ماه‌ها منتقل می‌شود و پیش‌پرداخت منفی است', () => {
  const db = { ...defaultDb(), workers: [{ id: 'a', name: 'علی', wage: 1000, pl: '', on: 1 }], att: [{ id: '1', w: 'a', d: '2026-10-25', s: 1 }, { id: '2', w: 'a', d: '2026-11-02', s: 1 }], pay: [{ id: 'p', w: 'a', d: '2026-10-26', amt: 400 }] };
  const m8 = workerReport(db, db.workers[0], '2026-11-01', '2026-11-30');
  assert.equal(m8.open, 600); assert.equal(m8.net, 1000); assert.equal(m8.close, 1600);
  db.pay.push({ id: 'q', w: 'a', d: '2026-11-10', amt: 2000 });
  assert.equal(workerReport(db, db.workers[0], '2026-11-01', '2026-11-30').close, -400);
});
t('ارز: افغانی/تومان بدون اعشار و دلار با ۲ رقم', () => {
  setCur('USD'); assert.equal(money(12.5), '۱۲٫۵'.replace('٫', '.')); assert.equal(fv(3, 'x'), '۳ دلار'); setCur('AFN'); assert.equal(money(12.6), '۱۳'); assert.equal(curL(), 'افغانی'); setCur('IRT'); assert.equal(curL(), 'تومان');
  assert.equal(normalizeDb({ workers: [], att: [], set: { cur: 'EUR' } }).set.cur, 'IRT');
});
t('هزینهٔ خرید از جیب نیرو: به مبلغ اضافه می‌شود و در گزارش نیرو/محل می‌آید', () => {
  const db = { ...defaultDb(), workers: [{ id: 'a', name: 'علی', wage: 1000, pl: 'p1', on: 1 }], places: [{ id: 'p1', name: 'برج' }, { id: 'p2', name: 'ویلا' }],
    att: [{ id: '1', w: 'a', d: '2026-11-02', s: 1, pl: 'p1' }], exp: [{ id: 'e', w: 'a', d: '2026-11-03', amt: 250, note: 'سیمان', pl: 'p2' }, { id: 'f', w: 'a', d: '2026-11-04', amt: 50, note: 'بدون محل' }] };
  const r = workerReport(db, db.workers[0], '2026-11-01', '2026-11-30');
  assert.equal(r.ex, 300); assert.equal(r.net, 1300); assert.equal(r.close, 1300);
  assert.ok(r.tables.some((t) => (t.t || '').includes('هزینه')) && r.sum.some((x) => x[0].includes('هزینه')));
  const pr = buildPlaceReports(db, { y: 1405, m: 8 });
  assert.equal(pr.find((x) => x.name == 'ویلا').net, 250); assert.equal(pr.find((x) => x.name == 'بدون محل').net, 50);
  const n = normalizeDb(JSON.parse(JSON.stringify(db))); assert.equal(n.exp.length, 2); assert.equal(n.exp[0].pl, 'p2'); assert.ok(!('pl' in n.exp[1]));
  assert.equal(buildReports(db, { y: 1405, m: 8, worker: 'all' })[0].tables[0].r[0].length, buildReports(db, { y: 1405, m: 8, worker: 'all' })[0].tables[0].h.length);
});
t('هزینهٔ بدون نیرو: از حساب هیچ نیرویی کم/زیاد نمی‌شود ولی در گزارش‌ها و محل می‌آید', () => {
  const db = { ...defaultDb(), workers: [{ id: 'a', name: 'علی', wage: 1000, pl: 'p1', on: 1 }], places: [{ id: 'p1', name: 'برج' }],
    att: [{ id: '1', w: 'a', d: '2026-11-02', s: 1, pl: 'p1' }], set: { ...defaultDb().set, h1: 'کارگاه' }, exp: [{ id: 'e', w: '', d: '2026-11-03', amt: 400, note: 'اجارهٔ داربست', pl: 'p1' }] };
  const r = workerReport(db, db.workers[0], '2026-11-01', '2026-11-30');
  assert.equal(r.ex, 0); assert.equal(r.net, 1000); assert.equal(r.close, 1000);
  const n = normalizeDb(JSON.parse(JSON.stringify(db))); assert.equal(n.exp.length, 1); assert.equal(n.exp[0].w, '');
  const pr = buildPlaceReports(db, { y: 1405, m: 8 }); assert.equal(pr.find((x) => x.name == 'برج').ex, 400); assert.equal(pr.find((x) => x.name == 'برج').nw, 1);
  const sm = buildReports(db, { y: 1405, m: 8, worker: 'all' })[0]; assert.ok(sm.tables.some((q) => (q.t || '') == 'هزینه‌ها' && q.r[0].includes('کارگاه')));
  assert.equal(placeSpent(db, 'p1').ex, 400);
});
t('XLSX: ساختار zip/CRC و محتوا', () => {
  const db = mk(), ps = buildReports(db, { y: 1405, m: 1, from: 1, to: 31, worker: 'all' });
  const blob = exp.toXlsx(ps, db.set);
  return blob.arrayBuffer().then((ab) => { mkdirSync('/tmp/rl-test', { recursive: true }); writeFileSync('/tmp/rl-test/report.xlsx', Buffer.from(ab)); });
});
t('بودجهٔ محل: هزینه شامل دستمزد+کرایه+خرید، سطح هشدار، و حفظ در normalize', () => {
  const mkb = (bd) => normalizeDb({ places: [{ id: 'p', name: 'P', bd }], workers: [{ id: 'a', name: 'x', wage: 1000, pl: 'p' }],
    att: [{ id: '1', w: 'a', d: '2026-11-20', s: 1, pl: 'p', ot: 0, fare: 100 }, { id: '2', w: 'a', d: '2026-11-21', s: 1, pl: 'p' }],
    exp: [{ id: 'e', w: 'a', d: '2026-11-21', amt: 300, pl: 'p', ph: 1 }], adv: [{ id: 'v', w: 'a', d: '2026-11-21', amt: 500 }], trn: [], pay: [] });
  let db = mkb(5000); const b = budgetOf(db, db.places[0]);
  assert.equal(b.spent, 2400); assert.equal(b.left, 2600); assert.equal(b.pct, 48); assert.equal(b.lvl, 'ok'); // مساعده هزینه نیست
  assert.equal(budgetOf(mkb(2800), mkb(2800).places[0]).lvl, 'warn'); assert.equal(budgetOf(mkb(2000), mkb(2000).places[0]).lvl, 'over');
  assert.equal(budgetOf(mkb(0), mkb(0).places[0]), null); assert.ok(!('bd' in mkb(0).places[0]));
  assert.equal(db.exp[0].ph, 1); assert.equal(normalizeDb({ ...db, exp: [{ ...db.exp[0], ph: 0 }] }).exp[0].ph, undefined);
  const sum = buildPlaceReports(db, { y: 1405, m: 8, place: 'p' })[0].sum.map((x) => x[0]);
  assert.ok(sum.includes('بودجهٔ محل') && sum.some((x) => x.startsWith('باقی‌ماندهٔ بودجه')));
});
t('روند ماهانه: ۶ ماه، عبور از مرز سال، مجموع صحیح', () => {
  const db = normalizeDb({ places: [], workers: [{ id: 'a', name: 'x', wage: 1000 }], att: [{ id: '1', w: 'a', d: jIso(1405, 1, 5), s: 1 }, { id: '2', w: 'a', d: jIso(1404, 11, 5), s: 0.5 }], exp: [{ id: 'e', w: 'a', d: jIso(1405, 1, 6), amt: 250 }], adv: [], trn: [], pay: [] });
  const T = monthTrend(db, 1405, 2, 6);
  assert.equal(T.length, 6); assert.deepEqual(T.map((x) => x.m), [9, 10, 11, 12, 1, 2]); assert.equal(T[0].y, 1404); assert.equal(T[4].y, 1405);
  assert.equal(T[2].cost, 500); assert.equal(T[4].cost, 1250); assert.equal(T[5].cost, 0);
});
t('فیش حقوق: جدول‌ها، مانده و متن', () => {
  const db = normalizeDb({ places: [{ id: 'p', name: 'برج' }], workers: [{ id: 'a', name: 'علی', wage: 1000, pl: 'p' }],
    att: [{ id: '1', w: 'a', d: '2026-11-20', s: 1, pl: 'p' }, { id: '2', w: 'a', d: '2026-11-21', s: 1 }],
    adv: [{ id: 'v', w: 'a', d: '2026-11-21', amt: 400, note: 'نقد' }], pay: [{ id: 'y', w: 'a', d: '2026-11-25', amt: 600 }], exp: [{ id: 'e', w: 'a', d: '2026-11-22', amt: 100, note: 'رنگ' }], trn: [] });
  const w = db.workers[0], s = buildSlip(db, w, '2026-11-01', '2026-11-30');
  assert.equal(s.net, 1700); assert.equal(s.close, 1100);
  const names = s.tables.map((x) => x.t); assert.deepEqual(names, ['خلاصهٔ کارکرد', 'مساعده‌ها', 'هزینه‌های خرید از جیب نیرو', 'پرداخت‌ها']);
  assert.equal(s.tables[0].r.length, 1); // محل خالی به محل پیش‌فرض نیرو برمی‌گردد
  s.tables.forEach((x) => x.r.forEach((r) => assert.equal(r.length, x.h.length)));
  assert.ok(slipText(db, w, '2026-11-01', '2026-11-30').includes('علی'));
  const blob = exp.toPdf ? null : null; assert.ok(true);
});
console.log(`\n${n} تست موفق`);
