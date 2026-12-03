/* ============================================================
   RadLedger — core (منطق خالص؛ بدون وابستگی به DOM)
   تقویم شمسی، قالب‌بندی، محاسبات حقوق و ساخت گزارش
   ============================================================ */
'use strict';

const FA = '۰۱۲۳۴۵۶۷۸۹', AR = '٠١٢٣٤٥٦٧٨٩', DAY_MS = 864e5;
const fa = (s) => String(s).replace(/\d/g, (d) => FA[d]);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const pad = (n) => String(n).padStart(2, '0');

/* ---------- ارز رایج ---------- */
const CURS = { IRT: { l: 'تومان', d: 0 }, AFN: { l: 'افغانی', d: 0 }, USD: { l: 'دلار', d: 2 } };
let CUR = 'IRT';
const setCur = (c) => { CUR = CURS[c] ? c : 'IRT'; };
const curL = () => CURS[CUR].l, curD = () => CURS[CUR].d;
const rnd = (x) => { const m = Math.pow(10, curD()); return Math.round((+x || 0) * m) / m || 0; };
const money = (n) => fa(rnd(n).toLocaleString('en', { minimumFractionDigits: 0, maximumFractionDigits: curD() }));
// تبدیل ارقام فارسی/عربی و جداکننده‌ها به عدد
const num = (s) => {
  const v = +String(s == null ? '' : s)
    .replace(/[۰-۹]/g, (d) => FA.indexOf(d))
    .replace(/[٠-٩]/g, (d) => AR.indexOf(d))
    .replace(/٫/g, '.')
    .replace(/[,٬،\s]/g, '');
  return isFinite(v) ? v : 0;
};
const dys = (n) => (Number.isInteger(n) ? fa(n) : fa(n.toFixed(1)));
const fv = (v, u) => (u == 'روز' ? dys(v) + ' روز' : money(v) + ' ' + curL());
const cv = (c) => (typeof c == 'number' ? (c === 0 ? '-' : Number.isInteger(c) ? money(c) : fa((+c.toFixed(2)).toLocaleString('en', { maximumFractionDigits: 2 }))) : c);

const MN = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
const WD = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'];
const WS = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];

/* ---------- تقویم ---------- */
const D = (i) => new Date(i + 'T12:00:00Z');
const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (i, n) => iso(new Date(D(i).getTime() + n * DAY_MS));
const todayIso = () => { const n = new Date(); return iso(new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()))); };
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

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
// تبدیل دقیق و معکوس g2j (به‌جای حدس‌زدنِ تکراری در نسخهٔ قبل)
function j2g(jy, jm, jd) {
  jy += 1595;
  let days = -355668 + 365 * jy + ~~(jy / 33) * 8 + ~~(((jy % 33) + 3) / 4) + jd + (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
  let gy = 400 * ~~(days / 146097);
  days %= 146097;
  if (days > 36524) {
    gy += 100 * ~~(--days / 36524);
    days %= 36524;
    if (days >= 365) days++;
  }
  gy += 4 * ~~(days / 1461); days %= 1461;
  if (days > 365) { gy += ~~((days - 1) / 365); days = (days - 1) % 365; }
  let gd = days + 1;
  const sal = [0, 31, (gy % 4 == 0 && gy % 100 != 0) || gy % 400 == 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let gm;
  for (gm = 0; gm < 13; gm++) { if (gd <= sal[gm]) break; gd -= sal[gm]; }
  return [gy, gm, gd];
}
const J = (i) => { const d = D(i), r = g2j(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); return { y: r[0], m: r[1], d: r[2], w: (d.getUTCDay() + 1) % 7 }; };
const jIso = (y, m, d) => { const r = j2g(y, m, d); return r[0] + '-' + pad(r[1]) + '-' + pad(r[2]); };
const isLeapJ = (y) => { const r = j2g(y, 12, 30), b = g2j(r[0], r[1], r[2]); return b[0] == y && b[1] == 12 && b[2] == 30; };
const mLen = (y, m) => (m < 7 ? 31 : m < 12 ? 30 : isLeapJ(y) ? 30 : 29);
const validJ = (y, m, d) => y >= 1300 && y <= 1600 && m >= 1 && m <= 12 && d >= 1 && d <= mLen(y, m) && Number.isInteger(y) && Number.isInteger(m) && Number.isInteger(d);
const jd = (i) => { const j = J(i); return fa(j.y + '/' + pad(j.m) + '/' + pad(j.d)); };
const jfull = (i) => { const j = J(i); return WD[j.w] + ' ' + fa(j.d) + ' ' + MN[j.m - 1] + ' ' + fa(j.y); };

/* ---------- محاسبات حقوق ---------- */
const placeName = (db, id) => (db.places.find((p) => p.id == id) || {}).name || '-';
// نام شرکت/کارگاه تنظیم‌شده توسط کاربر (برای هزینه‌هایی که از جیب نیرو نیست)
const ownerName = (db) => (db.set.h1 && db.set.h1 != 'نام شرکت / کارگاه' ? db.set.h1.trim() : '') || 'شرکت / کارگاه';
const workerName = (db, id) => (db.workers.find((w) => w.id == id) || {}).name || (id ? '؟' : ownerName(db));
// هزینه‌های ثبت‌شده بدون نیرو (به حساب هیچ نیرویی نمی‌رود؛ فقط در گزارش‌ها و فهرست هزینه‌ها)
const freeExp = (db, f, t) => db.exp.filter((x) => !x.w && x.d >= (f || '0000-00-00') && x.d <= (t || '9999-12-31')).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
const FAR = '0000-01-01';
const byD = (a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
const fOr = (x, d) => (typeof x == 'number' && isFinite(x) ? x : d);
const stTxt = (s) => (s == 1 ? 'حاضر' : s == 0.5 ? 'نیم‌روز' : 'غایب');

// محاسبهٔ رکوردهای حضور یک نیرو در بازه؛ هر روز می‌تواند چند رکورد (چند محل) داشته باشد
// مجموع «روز کارکرد» هر نیرو در یک روز حداکثر ۱ حساب می‌شود
function earnRows(db, w, f, t) {
  const set = db.set, wage = w.wage || 0, hr = wage / (set.hpd > 0 ? set.hpd : 8);
  const lf = fOr(set.lf, 1), of = fOr(set.of, 1), used = {};
  return db.att.filter((x) => x.w == w.id && x.d >= f && x.d <= t).sort(byD).map((a) => {
    const left = Math.max(0, 1 - (used[a.d] || 0)), s = Math.min(a.s, left);
    used[a.d] = (used[a.d] || 0) + s;
    const ot = a.ot || 0, late = a.late || 0, fare = a.fare || 0;
    return { d: a.d, pl: a.pl || w.pl || '', s, st: stTxt(a.s), ot, late, fare, days: s, ld: rnd(Math.floor(late) * hr * lf), pay: rnd(s * wage + ot * hr * of) };
  });
}

// جمع‌های مالی یک نیرو در بازه (بدون ساخت جدول)
function earnTotals(db, w, f, t) {
  const rows = earnRows(db, w, f, t), Q = (k) => rows.reduce((s, r) => s + r[k], 0);
  const inr = (x) => x.w == w.id && x.d >= f && x.d <= t, S = (a) => a.filter(inr).reduce((s, x) => s + x.amt, 0);
  const days = Q('days'), gross = rnd(Q('pay')), ld = rnd(Q('ld')), adv = rnd(S(db.adv)), tt = rnd(Q('fare') + S(db.trn)), paid = rnd(S(db.pay)), ex = rnd(S(db.exp));
  return { days, gross, ld, adv, tt, ex, paid, net: rnd(gross + tt + ex - ld - adv) };
}

// گزارش یک نیرو در بازهٔ [f, t] (تاریخ‌های میلادی ISO)
function workerReport(db, w, f, t) {
  setCur(db.set.cur);
  const wage = w.wage || 0, L = curL();
  const er = earnRows(db, w, f, t), rows = er.map((r) => ({ d: r.d, pl: placeName(db, r.pl), st: r.st, ot: r.ot, late: r.late, fare: r.fare, adv: 0, pay: r.pay, days: r.days, ld: r.ld }));
  const dayRow = {};
  rows.forEach((r) => { if (!dayRow[r.d]) dayRow[r.d] = r; });
  db.adv.filter((x) => x.w == w.id && x.d >= f && x.d <= t).forEach((a) => {
    let r = dayRow[a.d];
    if (!r) { r = dayRow[a.d] = { d: a.d, pl: '-', st: '', ot: 0, late: 0, fare: 0, adv: 0, pay: 0, days: 0, ld: 0 }; rows.push(r); }
    r.adv += a.amt;
  });
  // کرایهٔ ثبت‌شده در تب مالی هم در ستون «کرایه»ی همان روز نمایش داده می‌شود
  const nt = db.trn.filter((x) => x.w == w.id && x.d >= f && x.d <= t).length + er.filter((r) => r.fare > 0).length;
  db.trn.filter((x) => x.w == w.id && x.d >= f && x.d <= t).forEach((a) => {
    let r = dayRow[a.d];
    if (!r) { r = dayRow[a.d] = { d: a.d, pl: '-', st: '', ot: 0, late: 0, fare: 0, adv: 0, pay: 0, days: 0, ld: 0 }; rows.push(r); }
    r.fare += a.amt;
  });
  rows.sort(byD);
  const Q = (k) => rows.reduce((s, r) => s + (r[k] || 0), 0);
  const tr = db.trn.filter((x) => x.w == w.id && x.d >= f && x.d <= t).sort(byD);
  const tot = earnTotals(db, w, f, t), { gross, ld, adv, tt, net } = tot;
  const exs = db.exp.filter((x) => x.w == w.id && x.d >= f && x.d <= t).sort(byD), ex = tot.ex;
  const trnSum = tr.reduce((s, x) => s + x.amt, 0), dayFare = rnd(Q('fare'));
  const pays = db.pay.filter((x) => x.w == w.id && x.d >= f && x.d <= t).sort(byD);
  const before = addDays(f, -1), pb = earnTotals(db, w, FAR, before);
  const paidBefore = rnd(db.pay.filter((x) => x.w == w.id && x.d < f).reduce((s, x) => s + x.amt, 0));
  const open = rnd(pb.net - paidBefore), paid = tot.paid, close = rnd(open + net - paid);
  const hasTr = tt > 0;
  const sum = [
    ['مجموع روز کارکرد', Q('days'), 'روز'],
    ['جمع دستمزد (با اضافه‌کار)', gross, L],
    ['− کسر تاخیر (' + fa(Q('late')) + ' ساعت)', ld, L],
    ['− مساعده', adv, L],
    ...(hasTr ? [['مانده دستمزد (بدون کرایه)', rnd(gross - ld - adv), L], ['کرایه — جداگانه (' + fa(nt) + ' مورد)', tt, L]] : []),
    ...(ex ? [['+ هزینه‌های خرید از جیب نیرو (' + fa(exs.length) + ' مورد)', ex, L]] : []),
    [ex ? 'مبلغ کل این دوره (با هزینه‌ها)' : hasTr ? 'مبلغ کل این دوره (دستمزد + کرایه)' : 'مبلغ این دوره', net, L],
  ];
  if (open || paid) {
    if (open) sum.push([open > 0 ? '+ مانده از دوره‌های قبل (بدهی به نیرو)' : '− مانده از دوره‌های قبل (پیش‌پرداخت)', Math.abs(open), L]);
    if (paid) sum.push(['− پرداخت‌های ثبت‌شده', paid, L]);
    sum.push(['مانده قابل پرداخت', close, L]);
  }
  return {
    wid: w.id, wname: w.name,
    name: w.name.replace(/[\[\]:*?\/\\]/g, '').slice(0, 24) || 'نیرو',
    title: w.name + (w.role ? ' — ' + w.role : ''),
    sub: ['دوره: ' + jd(f) + ' تا ' + jd(t), 'دستمزد روزانه: ' + money(wage) + ' ' + L],
    days: Q('days'), gross, tt, ex, ld, adv, net, nt, open, paid, close,
    tables: [
      { h: ['تاریخ', 'روز', 'محل کار', 'وضعیت', 'اضافه‌کار (ساعت)', 'تاخیر (ساعت)', 'کرایه', 'مساعده', 'کارکرد (' + L + ')'],
        r: rows.map((r) => [jd(r.d), WD[J(r.d).w], r.pl, r.st, r.ot, r.late, r.fare, r.adv, r.pay]),
        f: [['جمع', '', '', '', Q('ot'), Q('late'), dayFare, adv, gross]] },
      tr.length ? { t: 'کرایهٔ ثبت‌شده در تب مالی', h: ['تاریخ', 'روز', 'توضیحات', 'مبلغ'], r: tr.map((x) => [jd(x.d), WD[J(x.d).w], x.note || '', x.amt]), f: [['جمع', '', '', trnSum]] } : null,
      exs.length ? { t: 'هزینه‌های خرید (پرداخت‌شده توسط نیرو)', h: ['تاریخ', 'روز', 'محل کار', 'توضیحات', 'مبلغ'], r: exs.map((x) => [jd(x.d), WD[J(x.d).w], x.pl ? placeName(db, x.pl) : '-', x.note || '', x.amt]), f: [['جمع', '', '', '', ex]] } : null,
      pays.length ? { t: 'پرداخت‌ها / تسویه', h: ['تاریخ', 'روز', 'توضیحات', 'مبلغ'], r: pays.map((x) => [jd(x.d), WD[J(x.d).w], x.note || '', x.amt]), f: [['جمع پرداخت', '', '', paid]] } : null,
    ].filter(Boolean),
    sum,
  };
}

// محدودهٔ روزهای یک ماه شمسی با اصلاح ورودی نامعتبر
function monthRange(y, m, from, to) {
  const len = mLen(y, m), f0 = jIso(y, m, 1);
  const a = Math.min(Math.max(1, Math.floor(from) || 1), len);
  const b = Math.min(len, Math.max(a, Math.floor(to) || len));
  return { f: addDays(f0, a - 1), t: addDays(f0, b - 1), a, b, len };
}

const hasRecIn = (db, w, f, t) => ['att', 'adv', 'trn', 'pay', 'exp'].some((k) => db[k].some((x) => x.w == w.id && x.d >= f && x.d <= t));

// ساخت صفحات گزارش: [خلاصه؟, نیرو۱, نیرو۲, ...]
function buildReports(db, o) {
  setCur(db.set.cur);
  const L = curL(), { f, t } = monthRange(o.y, o.m, o.from, o.to), per = 'دوره: ' + jd(f) + ' تا ' + jd(t);
  if (o.worker && o.worker != 'all') {
    const w = db.workers.find((x) => x.id == o.worker);
    return w ? [workerReport(db, w, f, t)] : [];
  }
  const ws = db.workers.filter((w) => w.on !== 0 || hasRecIn(db, w, f, t));
  if (!ws.length) return [];
  const fx = freeExp(db, f, t), fxT = rnd(fx.reduce((a, x) => a + x.amt, 0));
  const W = ws.map((w) => workerReport(db, w, f, t)), s = (k) => (k == 'days' ? W.reduce((a, x) => a + x[k], 0) : rnd(W.reduce((a, x) => a + x[k], 0)));
  const ft = W.map((x, i) => [ws[i].name, ws[i].role || '', x.nt, x.tt]).filter((r) => r[3] > 0), fn = ft.reduce((a, r) => a + r[2], 0);
  const anyEx = W.some((x) => x.ex > 0), anyBal = W.some((x) => x.open || x.paid);
  const summary = {
    name: 'خلاصه', title: 'خلاصه پرداخت نیروها', sub: [per], isSummary: true,
    tables: [
      { h: ['نام', 'سمت', 'روز کارکرد', 'دستمزد', 'کرایه', ...(anyEx ? ['هزینه‌ها'] : []), 'کسر تاخیر', 'مساعده', 'مبلغ دوره', ...(anyBal ? ['مانده قبل', 'پرداختی', 'مانده نهایی'] : [])],
        r: W.map((x, i) => [ws[i].name, ws[i].role || '', x.days, x.gross, x.tt, ...(anyEx ? [x.ex] : []), x.ld, x.adv, x.net, ...(anyBal ? [x.open, x.paid, x.close] : [])]),
        f: [['جمع', '', s('days'), s('gross'), s('tt'), ...(anyEx ? [s('ex')] : []), s('ld'), s('adv'), s('net'), ...(anyBal ? [s('open'), s('paid'), s('close')] : [])]] },
      ft.length ? { t: 'کرایه — جداگانه برای هر نیرو', h: ['نام', 'سمت', 'تعداد', 'مبلغ کرایه'], r: ft, f: [['جمع', '', fn, s('tt')]] } : null,
      fx.length ? { t: 'هزینه‌ها', h: ['تاریخ', 'روز', 'پرداخت‌کننده', 'محل کار', 'توضیحات', 'مبلغ'], r: fx.map((x) => [jd(x.d), WD[J(x.d).w], ownerName(db), x.pl ? placeName(db, x.pl) : '-', x.note || '', x.amt]), f: [['جمع', '', '', '', '', fxT]] } : null,
    ].filter(Boolean),
    sum: [
      ['مجموع روز کارکرد همه نیروها', s('days'), 'روز'],
      ['جمع دستمزد همه نیروها', s('gross'), L],
      ['− جمع کسر تاخیر', s('ld'), L],
      ['− جمع مساعده', s('adv'), L],
      ...(ft.length ? [['مانده دستمزد (بدون کرایه)', rnd(s('gross') - s('ld') - s('adv')), L], ['جمع کرایه — جداگانه', s('tt'), L]] : []),
      ...(anyEx ? [['+ جمع هزینه‌های خرید نیروها', s('ex'), L]] : []),
      [anyEx ? 'مجموع کل این دوره (با هزینه‌ها)' : ft.length ? 'مجموع کل این دوره (دستمزد + کرایه)' : 'مجموع این دوره', s('net'), L],
      ...(anyBal ? [['+ مانده از دوره‌های قبل', s('open'), L], ['− جمع پرداخت‌ها', s('paid'), L], ['مجموع مانده قابل پرداخت', s('close'), L]] : []),
      ...(fx.length ? [['هزینه‌ها — ' + ownerName(db) + ' (' + fa(fx.length) + ' مورد)', fxT, L]] : []),
    ],
  };
  return [summary, ...W];
}

// گزارش بر اساس محل کار (پروژه)؛ مساعده و پرداخت به محل مرتبط نیست و در این گزارش نمی‌آید
const bdSum = (db, id, L) => { const b = budgetOf(db, db.places.find((p) => p.id == id)); return b ? [['بودجهٔ محل', b.bd, L], ['هزینهٔ کل تا امروز (' + fa(b.pct) + '٪ بودجه)', b.spent, L], [b.left >= 0 ? 'باقی‌ماندهٔ بودجه' : 'مازاد بر بودجه', Math.abs(b.left), L]] : []; };
function buildPlaceReports(db, o) {
  setCur(db.set.cur);
  const L = curL(), { f, t } = monthRange(o.y, o.m, o.from, o.to), per = 'دوره: ' + jd(f) + ' تا ' + jd(t);
  const groups = {}; // placeId -> { workerId -> acc }
  db.workers.forEach((w) => {
    earnRows(db, w, f, t).forEach((r) => {
      const g = groups[r.pl] || (groups[r.pl] = {});
      const a = g[w.id] || (g[w.id] = { w, days: 0, ot: 0, late: 0, gross: 0, fare: 0, ld: 0, ex: 0, recs: [], exr: [] });
      a.days += r.days; a.ot += r.ot; a.late += r.late; a.gross += r.pay; a.fare += r.fare; a.ld += r.ld; a.recs.push(r);
    });
  });
  db.exp.filter((x) => x.d >= f && x.d <= t).forEach((x) => {
    const w = x.w ? db.workers.find((q) => q.id == x.w) : { id: '', name: ownerName(db), role: '' };
    if (!w) return;
    const g = groups[x.pl || ''] || (groups[x.pl || ''] = {});
    const a = g[w.id] || (g[w.id] = { w, days: 0, ot: 0, late: 0, gross: 0, fare: 0, ld: 0, ex: 0, recs: [], exr: [] });
    a.ex += x.amt; a.exr.push(x);
  });
  let ids = Object.keys(groups);
  if (o.place && o.place != 'all') ids = ids.filter((i) => i == (o.place == 'none' ? '' : o.place));
  ids.sort((a, b) => placeName(db, a).localeCompare(placeName(db, b), 'fa'));
  const pages = ids.map((id) => {
    const accs = Object.values(groups[id]).sort((a, b) => a.w.name.localeCompare(b.w.name, 'fa')), nm = id ? placeName(db, id) : 'بدون محل';
    const net = (a) => rnd(a.gross + a.fare + a.ex - a.ld), S = (k) => { const v = accs.reduce((s, a) => s + a[k], 0); return k == 'days' || k == 'ot' || k == 'late' ? v : rnd(v); }, tn = rnd(S('gross') + S('fare') + S('ex') - S('ld'));
    const det = [];
    accs.forEach((a) => a.recs.forEach((r) => det.push([r.d, a.w.name, r])));
    det.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1].localeCompare(b[1], 'fa')));
    return {
      name: nm.replace(/[\[\]:*?\/\\]/g, '').slice(0, 24) || 'محل', title: 'محل کار: ' + nm, sub: [per], placeId: id, gross: S('gross'), tt: S('fare'), ld: S('ld'), net: tn, days: S('days'), ex: S('ex'), nw: accs.filter((a) => a.w.id).length,
      tables: [
        { h: ['نام', 'سمت', 'روز کارکرد', 'اضافه‌کار (ساعت)', 'دستمزد', 'کرایه', 'هزینه‌ها', 'کسر تاخیر', 'جمع'], r: accs.map((a) => [a.w.name, a.w.role || '', a.days, a.ot, rnd(a.gross), rnd(a.fare), rnd(a.ex), rnd(a.ld), net(a)]), f: [['جمع', '', S('days'), S('ot'), S('gross'), S('fare'), S('ex'), S('ld'), tn]] },
        { t: 'ریز روزانه', h: ['تاریخ', 'نیرو', 'وضعیت', 'اضافه‌کار', 'تاخیر', 'کرایه', 'کارکرد (' + L + ')'], r: det.map(([d, n, r]) => [jd(d), n, r.st, r.ot, r.late, r.fare, r.pay]), f: [] },
        ...(S('ex') > 0 ? [{ t: 'هزینه‌های خرید', h: ['تاریخ', 'نیرو', 'توضیحات', 'مبلغ'], r: accs.flatMap((a) => a.exr.map((x) => [x.d, a.w.name, x.note || '', x.amt])).sort((p, q) => (p[0] < q[0] ? -1 : p[0] > q[0] ? 1 : 0)).map(([d, n, nt, am]) => [jd(d), n, nt, am]), f: [['جمع', '', '', S('ex')]] }] : []),
      ],
      sum: [['مجموع روز کارکرد', S('days'), 'روز'], ['جمع دستمزد', S('gross'), L], ['+ کرایه', S('fare'), L], ...(S('ex') ? [['+ هزینه‌های خرید', S('ex'), L]] : []), ['− کسر تاخیر', S('ld'), L], ['جمع هزینهٔ این محل', tn, L], ...(id ? bdSum(db, id, L) : [])],
    };
  });
  if (!pages.length) return [];
  const T = (k) => { const v = pages.reduce((s, p) => s + p[k], 0); return k == 'days' ? v : rnd(v); };
  const summary = {
    name: 'خلاصه', title: 'هزینه به تفکیک محل کار', sub: [per], isSummary: true,
    tables: [{ h: ['محل کار', 'تعداد نیرو', 'روز کارکرد', 'دستمزد', 'کرایه', 'هزینه‌ها', 'کسر تاخیر', 'جمع هزینه'], r: pages.map((p) => [p.title.replace('محل کار: ', ''), p.nw, p.days, p.gross, p.tt, p.ex, p.ld, p.net]), f: [['جمع', '', T('days'), T('gross'), T('tt'), T('ex'), T('ld'), T('net')]] }],
    sum: [['مجموع روز کارکرد', T('days'), 'روز'], ['جمع دستمزد', T('gross'), L], ['+ جمع کرایه', T('tt'), L], ...(T('ex') ? [['+ جمع هزینه‌های خرید', T('ex'), L]] : []), ['− جمع کسر تاخیر', T('ld'), L], ['جمع کل هزینهٔ محل‌ها', T('net'), L]],
  };
  return o.place && o.place != 'all' ? pages : [summary, ...pages];
}


/* ---------- بودجهٔ محل کار، روند ماهانه، فیش حقوق ---------- */
// هزینهٔ کل ثبت‌شده برای یک محل کار از ابتدا تا امروز (دستمزد + کرایه + هزینه‌های خرید − کسر تاخیر)
function placeSpent(db, id, upTo) {
  setCur(db.set.cur);
  const t = upTo || '9999-12-31';
  let gross = 0, fare = 0, ld = 0, days = 0, ex = 0;
  db.workers.forEach((w) => earnRows(db, w, FAR, t).forEach((r) => { if (r.pl == id) { gross += r.pay; fare += r.fare; ld += r.ld; days += r.days; } }));
  db.exp.forEach((x) => { if ((x.pl || '') == id && x.d <= t && (!x.w || db.workers.some((w) => w.id == x.w))) ex += x.amt; });
  return { spent: rnd(gross + fare + ex - ld), days, gross: rnd(gross), fare: rnd(fare), ex: rnd(ex), ld: rnd(ld) };
}
// وضعیت بودجه: { bd, spent, left, pct, lvl: 'ok'|'warn'|'over' } یا null اگر بودجه تعیین نشده
function budgetOf(db, p) {
  if (!p || !(p.bd > 0)) return null;
  const s = placeSpent(db, p.id), pct = Math.round((s.spent / p.bd) * 100);
  return { bd: p.bd, spent: s.spent, left: rnd(p.bd - s.spent), pct, lvl: pct >= 100 ? 'over' : pct >= 80 ? 'warn' : 'ok' };
}
// جمع هر ماه برای n ماه منتهی به (y, m)؛ قدیمی‌ترین اول
function monthTrend(db, y, m, n) {
  setCur(db.set.cur);
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    let mm = m - i, yy = y;
    while (mm < 1) { mm += 12; yy--; }
    const f = jIso(yy, mm, 1), t = jIso(yy, mm, mLen(yy, mm));
    const a = { y: yy, m: mm, days: 0, gross: 0, tt: 0, ex: 0, ld: 0, adv: 0 };
    freeExp(db, f, t).forEach((x) => { a.ex += x.amt; });
    db.workers.forEach((w) => { const q = earnTotals(db, w, f, t); a.days += q.days; a.gross += q.gross; a.tt += q.tt; a.ex += q.ex; a.ld += q.ld; a.adv += q.adv; });
    ['gross', 'tt', 'ex', 'ld', 'adv'].forEach((k) => { a[k] = rnd(a[k]); });
    a.cost = rnd(a.gross + a.tt + a.ex - a.ld);
    out.push(a);
  }
  return out;
}
// فیش حقوق یک نیرو (صفحهٔ کوتاه): خلاصهٔ کارکرد به تفکیک محل، مساعده‌ها، هزینه‌ها، پرداخت‌ها و مانده
function buildSlip(db, w, f, t) {
  const r = workerReport(db, w, f, t), L = curL();
  const g = {};
  earnRows(db, w, f, t).forEach((x) => { const k = x.pl ? placeName(db, x.pl) : 'بدون محل'; const a = g[k] || (g[k] = { days: 0, ot: 0, late: 0, fare: 0, pay: 0 }); a.days += x.days; a.ot += x.ot; a.late += x.late; a.fare += x.fare; a.pay += x.pay; });
  const ks = Object.keys(g), T = (k) => ks.reduce((s, q) => s + g[q][k], 0);
  const list = (arr, ttl) => { const rs = arr.filter((x) => x.w == w.id && x.d >= f && x.d <= t).sort(byD); return rs.length ? { t: ttl, h: ['تاریخ', 'توضیحات', 'مبلغ'], r: rs.map((x) => [jd(x.d), x.note || '', x.amt]), f: [['جمع', '', rnd(rs.reduce((s, x) => s + x.amt, 0))]] } : null; };
  return {
    wid: w.id, wname: w.name, name: r.name, title: 'فیش حقوق — ' + r.title, sub: r.sub,
    days: r.days, net: r.net, close: r.close, open: r.open, paid: r.paid, ex: r.ex, adv: r.adv,
    tables: [
      ks.length ? { t: 'خلاصهٔ کارکرد', h: ['محل کار', 'روز کارکرد', 'اضافه‌کار (ساعت)', 'تاخیر (ساعت)', 'کرایه', 'دستمزد (' + L + ')'], r: ks.map((k) => [k, g[k].days, g[k].ot, g[k].late, rnd(g[k].fare), rnd(g[k].pay)]), f: [['جمع', T('days'), T('ot'), T('late'), rnd(T('fare')), rnd(T('pay'))]] } : null,
      list(db.adv, 'مساعده‌ها'), list(db.trn, 'کرایه (ثبت‌شده در مالی)'), list(db.exp, 'هزینه‌های خرید از جیب نیرو'), list(db.pay, 'پرداخت‌ها'),
    ].filter(Boolean),
    sum: r.sum,
  };
}
// متن کوتاه فیش برای ارسال در پیام‌رسان
function slipText(db, w, f, t) {
  const s = buildSlip(db, w, f, t), L = curL();
  const lines = [`فیش حقوق ${w.name}`, `دوره: ${jd(f)} تا ${jd(t)}`, ''];
  s.sum.forEach(([l, v, u]) => lines.push(`${l}: ${fv(v, u)}`));
  return lines.join('\n');
}

/* ---------- مدل دادهٔ پیش‌فرض و پاک‌سازی ---------- */
const DB_VERSION = 3;
const defaultDb = () => ({
  v: DB_VERSION, workers: [], places: [], att: [], adv: [], trn: [], pay: [], exp: [],
  set: { h1: 'نام شرکت / کارگاه', h2: 'گزارش کارکرد نیروها', h3: '', ft: '', hpd: 8, lf: 1, of: 1, col: '#4f46e5', lh: 1, cur: 'IRT', onb: 0, lastBackup: 0 },
});
const sid = (x) => String(x == null ? '' : x).replace(/[^\w-]/g, '').slice(0, 40);
const fin = (x, d = 0) => (typeof x == 'number' && isFinite(x) ? x : d);
const str = (x, n) => String(x == null ? '' : x).replace(/[\u0000-\u001f]/g, ' ').slice(0, n);

// ورودی ناشناخته (localStorage / فایل بک‌آپ) را به مدل معتبر تبدیل می‌کند؛ در صورت نامعتبر بودن null
function normalizeDb(raw) {
  if (!raw || typeof raw != 'object' || !Array.isArray(raw.workers) || !Array.isArray(raw.att)) return null;
  const base = defaultDb(), out = defaultDb();
  const rs = raw.set && typeof raw.set == 'object' ? raw.set : {};
  const set = Object.assign({}, base.set, rs);
  const legacyLate = !rs.lh; // نسخه‌های قدیمی تاخیر را به دقیقه ذخیره می‌کردند
  ['tok', 'chat', 'auto', 'pin'].forEach((k) => delete set[k]);
  out.set = {
    h1: str(set.h1, 80), h2: str(set.h2, 80), h3: str(set.h3, 120), ft: str(set.ft, 120),
    hpd: fin(+set.hpd, 8) > 0 ? +set.hpd : 8, lf: Math.max(0, fin(+set.lf, 1)), of: Math.max(0, fin(+set.of, 1)),
    col: /^#[0-9a-f]{6}$/i.test(set.col) ? set.col : '#4f46e5', lh: 1, cur: CURS[set.cur] ? set.cur : 'IRT', onb: set.onb ? 1 : 0, lastBackup: fin(+set.lastBackup, 0),
  };
  const arr = (a) => (Array.isArray(a) ? a.filter((x) => x && typeof x == 'object') : []);
  out.places = arr(raw.places).map((p) => { const o = { id: sid(p.id) || uid(), name: str(p.name, 60) }; const b = Math.max(0, fin(+p.bd, 0)); if (b > 0) o.bd = b; return o; }).filter((p) => p.name);
  out.workers = arr(raw.workers).map((w) => ({ id: sid(w.id) || uid(), name: str(w.name, 60).trim(), role: str(w.role, 40), wage: Math.max(0, fin(+w.wage, 0)), pl: sid(w.pl), ph: str(w.ph, 24), on: w.on === 0 ? 0 : 1 })).filter((w) => w.name);
  const wid = new Set(out.workers.map((w) => w.id)), ids = new Set(), cnt = {};
  out.att = arr(raw.att).map((a) => ({ id: sid(a.id) || uid(), w: sid(a.w), d: String(a.d), s: +a.s, pl: sid(a.pl), late: Math.max(0, legacyLate ? Math.floor(fin(+a.late, 0) / 60) : fin(+a.late, 0)), ot: Math.max(0, fin(+a.ot, 0)), fare: Math.max(0, fin(+a.fare, 0)) }))
    .filter((a) => wid.has(a.w) && ISO_RE.test(a.d) && (a.s === 0 || a.s === 0.5 || a.s === 1))
    .filter((a) => { if (ids.has(a.id)) return false; ids.add(a.id); const k = a.w + '|' + a.d; cnt[k] = (cnt[k] || 0) + 1; return cnt[k] <= 8; }) // حداکثر ۸ محل در روز
    .map((a) => { if (!a.late) delete a.late; if (!a.ot) delete a.ot; if (!a.fare) delete a.fare; return a; });
  const pid = new Set(out.places.map((p) => p.id));
  ['adv', 'trn', 'pay', 'exp'].forEach((k) => {
    out[k] = arr(raw[k]).map((x) => ({ id: sid(x.id) || uid(), w: sid(x.w), d: String(x.d), amt: fin(+x.amt, 0), note: str(x.note, 120), pl: k == 'exp' && pid.has(sid(x.pl)) ? sid(x.pl) : '', ph: k == 'exp' && x.ph ? 1 : 0 }))
      .filter((x) => (wid.has(x.w) || (k == 'exp' && !x.w)) && ISO_RE.test(x.d) && x.amt > 0)
      .map((x) => { if (!x.pl) delete x.pl; if (!x.ph) delete x.ph; return x; });
  });
  return out;
}

if (typeof module != 'undefined') module.exports = { freeExp, ownerName, fa, esc, money, num, uid, g2j, j2g, J, jIso, mLen, isLeapJ, validJ, jd, addDays, workerReport, buildReports, buildPlaceReports, placeSpent, budgetOf, monthTrend, buildSlip, slipText, earnRows, earnTotals, monthRange, normalizeDb, defaultDb, cv, fv, dys, setCur, curL, rnd, CURS, MN, WD };
