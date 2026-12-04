/* ============================================================
   RadLedger — رابط کاربری و اکشن‌ها
   همهٔ متن‌های کاربر با esc() امن می‌شوند.
   ============================================================ */
'use strict';

const $ = (s) => document.querySelector(s);
let S;
const initState = () => { const t = todayIso(), j = J(t); S = { tab: 'cal', sel: t, cy: j.y, cm: j.m, fin: 'adv', fw: '', ff: '', ry: j.y, rm: j.m, rf: 1, rt: 31, rw: 'all', rk: 'w', rpl: 'all', fa: 0, q: '', dq: '', fq: '', xo: {}, ss: 'acc' }; };

const emp = (t, d, fn, lb) => `<div class=emp><b>${t}</b><p>${d}</p>${fn ? `<button class="pri inl" onclick="${fn}">${lb}</button>` : ''}</div>`;
const FAR_ = '0000-01-01';
const balOf = (w) => earnTotals(db, w, FAR_, todayIso()).net - db.pay.filter((x) => x.w == w.id).reduce((a, x) => a + x.amt, 0);
const av = (n) => { n = String(n || '?').trim(); let h = 0; for (const ch of n) h = (h * 31 + ch.codePointAt(0)) % 360; return `<span class=av style="--h:${h}" aria-hidden=true>${esc([...n][0] || '?')}</span>`; };
let toastTimer;
function toast(s) { const t = $('#t'); t.textContent = s; t.style.display = 'none'; void t.offsetWidth; t.style.display = 'block'; clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.style.display = 'none'), 2800); }
const sheet = (h) => { $('#sh').innerHTML = h ? `<div class=bd onclick="sheet()"></div><div class=sh role=dialog aria-modal=true><button class=xb onclick="sheet()" aria-label="بستن">✕</button>${h}</div>` : ''; };
// فیلد با برچسب ثابت (برچسب هنگام تایپ ناپدید نمی‌شود)
const fl = (l, h) => `<label class=fl><span>${l}</span>${h}</label>`;
const opts = (a, sel, ph) => (ph == null ? '' : `<option value="">${esc(ph)}</option>`) + a.map((x) => `<option value="${esc(x.id)}" ${x.id == sel ? 'selected' : ''}>${esc(x.name)}</option>`).join('');

const IC = {
  cal: '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/>',
  wk: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.4"/><path d="M16 14.2c3 .2 5 2.4 5 5.8"/>',
  fin: '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3"/><rect x="4" y="8" width="16" height="11" rx="3"/><circle cx="15.5" cy="13.5" r="1.2"/>',
  rep: '<path d="M5 20V11M12 20V4M19 20v-6"/>',
  set: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  msg: '<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H10l-4 4v-4H6.5A2.5 2.5 0 0 1 4 13.5z"/>', plus: '<path d="M12 5v14M5 12h14"/>', trash: '<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/>',
  chr: '<path d="M9 6l6 6-6 6"/>', chl: '<path d="M15 6l-6 6 6 6"/>',
  pdf: '<path d="M7 3h7l4 4v14H7zM14 3v4h4"/>', xls: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 10h16M4 15h16M10 4v16"/>',
  save: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>', up: '<path d="M12 16V5M7 9l5-5 5 5M5 20h14"/>',
  cam: '<path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.2l1.3-2h6l1.3 2h1.2A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5z"/><circle cx="12" cy="12.5" r="3.2"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>', wifi: '<path d="M4 9.5a12 12 0 0 1 16 0M7 13a7.5 7.5 0 0 1 10 0M10 16.5a3 3 0 0 1 4 0"/><path d="M4 4l16 16"/>', alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17.2v.1"/>', block: '<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>', user: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c0-3.9 3.1-7 7-7s7 3.1 7 7"/>',
  ok: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', today: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.5"/>',
};
const ic = (n) => `<svg class=ic viewBox="0 0 24 24" aria-hidden="true">${IC[n]}</svg>`;

/* ---------- رندر اصلی ---------- */
function R() {
  if (needLock()) { $('#top').style.display = 'none'; $('#nav').innerHTML = ''; $('#app').innerHTML = lockView(); return; }
  const y = scrollY;
  $('#top').style.display = '';
  $('#nav').innerHTML = [['cal', 'حضور'], ['wk', 'نیروها'], ['fin', 'مالی'], ['rep', 'گزارش'], ['set', 'تنظیمات']]
    .map(([k, t]) => `<button class="${S.tab == k ? 'a' : ''}" onclick="go('${k}')"><i>${ic(k)}</i>${t}</button>`).join('');
  $('#top').innerHTML = `<div class=hl><img src=icon.png alt=""><div><b>${esc(db.set.h1 && db.set.h1 != 'نام شرکت / کارگاه' ? db.set.h1 : 'RadLedger')}</b><span>${jfull(todayIso())}</span></div></div>`;
  document.documentElement.style.setProperty('--p', db.set.col || '#4f46e5');
  $('#app').innerHTML = licBanner() + { cal: vCal, wk: vWk, fin: vFin, rep: vRep, set: vSet }[S.tab]();
  scrollTo(0, y);
  onbMaybe(); msgMaybe();
}
function go(k) { S.tab = k; R(); scrollTo(0, 0); }

/* ---------- جستجو ---------- */
const nz = (x) => String(x == null ? '' : x).replace(/ي/g, 'ی').replace(/ك/g, 'ک').toLowerCase();
const qm = (q, ...f) => { q = nz(q).trim(); return !q || f.some((x) => nz(x).includes(q)); };
const srch = (k, ph) => `<input id=sq_${k} class=srch type=search enterkeyhint=search placeholder="${esc(ph)}" value="${esc(S[k])}" oninput="setQ('${k}',this.value)" aria-label="${esc(ph)}">`;
function setQ(k, v) {
  S[k] = v; clearTimeout(setQ.t);
  setQ.t = setTimeout(() => { R(); const e = $('#sq_' + k); if (e) { e.focus(); const n = e.value.length; try { e.setSelectionRange(n, n); } catch (x) { /* ignore */ } } }, 250);
}
// هشدار بودجهٔ محل‌ها (۸۰٪ و بیشتر)
const bwarn = () => {
  const a = db.places.map((p) => [p, budgetOf(db, p)]).filter(([, b]) => b && b.lvl != 'ok');
  return a.length ? `<div class="card warn"><b>هشدار بودجه</b>${a.map(([p, b]) => `<small>${esc(p.name)}: ${b.lvl == 'over' ? 'از بودجه گذشته (' + fa(b.pct) + '٪)' : fa(b.pct) + '٪ بودجه مصرف شده'}</small>`).join('')}</div>` : '';
};

/* ---------- تقویم و حضور ---------- */
function mv(k) { S.cm += k; if (S.cm > 12) { S.cm = 1; S.cy++; } if (S.cm < 1) { S.cm = 12; S.cy--; } R(); }
function goToday() { const t = todayIso(), j = J(t); S.sel = t; S.cy = j.y; S.cm = j.m; R(); }
function vCal() {
  const f = jIso(S.cy, S.cm, 1), len = mLen(S.cy, S.cm), T = todayIso(), hi = addDays(f, len - 1), cnt = {};
  const pr_ = {}; db.att.forEach((a) => { if (a.d >= f && a.d <= hi && a.s > 0) { const k = a.d + a.w; if (!pr_[k]) { pr_[k] = 1; cnt[a.d] = (cnt[a.d] || 0) + 1; } } });
  let h = `<div class=card><div class=row><button onclick=mv(-1) aria-label="ماه قبل">${ic('chr')}</button><b>${MN[S.cm - 1]} ${fa(S.cy)}</b><button onclick=mv(1) aria-label="ماه بعد">${ic('chl')}</button></div><div class=grid>`
    + WS.map((w) => `<i>${w}</i>`).join('') + '<span></span>'.repeat(J(f).w);
  for (let d = 1; d <= len; d++) {
    const i = addDays(f, d - 1), c = cnt[i];
    h += `<button class="day${i == S.sel ? ' sel' : ''}${i == T ? ' today' : ''}${J(i).w == 6 ? ' fri' : ''}" onclick="selDay('${i}')">${fa(d)}${c ? `<u>${fa(c)}</u>` : ''}</button>`;
  }
  h += '</div>';
  if (S.sel != T || J(T).m != S.cm || J(T).y != S.cy) h += `<button class="pri ghost" style="margin-top:8px" onclick="goToday()">${ic('today')} بازگشت به امروز</button>`;
  return bwarn() + h + '</div>' + vDay();
}
function selDay(i) { S.sel = i; R(); const e = $('#dayc'); if (e) e.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
const tgl = (id) => { S.xo[id] = !S.xo[id]; R(); };
function recRow(a, i, w, segs, canAdd) {
  const open = !!S.xo[a.id], pl = a.pl || w.pl;
  const chips = (a.late ? `<span class="chip o">تاخیر ${fa(a.late)} ساعت</span>` : '') + (a.ot ? `<span class="chip g">اضافه‌کار ${fa(a.ot)} ساعت</span>` : '') + (a.fare ? `<span class="chip">کرایه ${money(a.fare)}</span>` : '');
  const det = open ? `<div class=sub>${fl('تاخیر (ساعت)', `<input inputmode=numeric value="${a.late ? fa(a.late) : ''}" onchange="pa('${a.id}','late',Math.max(0,Math.floor(num(this.value))))">`)}${fl('اضافه‌کار (ساعت)', `<input inputmode=decimal value="${a.ot ? fa(a.ot) : ''}" onchange="pa('${a.id}','ot',Math.max(0,num(this.value)))">`)}${fl('کرایه (' + curL() + ')', `<input inputmode=decimal value="${a.fare ? fa(a.fare) : ''}" onchange="pa('${a.id}','fare',Math.max(0,rnd(num(this.value))))">`)}</div>${i || canAdd ? `<div class=row style="margin-top:8px">${canAdd ? `<button class="pri ghost sm" onclick="addRec('${w.id}')">${ic('plus')} محل دیگر در همین روز</button>` : '<span></span>'}${i ? `<button class=dng onclick="sr('${a.id}',null)" aria-label="حذف این ردیف">${ic('trash')}</button>` : ''}</div>` : ''}` : '';
  return `<div class="rc${i ? ' x' : ''}">${segs(a.s, (v, on) => `sr('${a.id}',${on ? 'null' : v})`)}<select class=plsel aria-label="محل کار" onchange="pa('${a.id}','pl',this.value)">${opts(db.places, pl, 'محل کار (انتخاب کنید)')}</select><div class=chips>${chips}<button class=mini onclick="tgl('${a.id}')" aria-expanded="${open}">${open ? 'بستن' : 'جزئیات'}</button></div>${det}</div>`;
}
function vDay() {
  const ws = db.workers.filter((w) => w.on !== 0);
  let h = `<div class=card id=dayc style="scroll-margin-top:10px"><div class=row><b>${jfull(S.sel)}</b>${ws.length ? `<button onclick="markAll()">${ic('ok')} ثبت حضور همه</button>` : ''}</div>`;
  if (!db.workers.length) return h + emp('هنوز نیرویی ثبت نشده است', 'برای شروع ثبت حضور و غیاب، نخستین نیروی کارگاه را اضافه کنید.', "wForm()", ic('plus') + ' افزودن اولین نیرو') + '</div>';
  if (!ws.length) return h + '<small style="margin-top:10px">همهٔ نیروها غیرفعال هستند. برای ثبت حضور، یکی را از بخش «نیروها» فعال کنید.</small></div>';
  const rec = {}; db.att.forEach((a) => { if (a.d == S.sel) (rec[a.w] || (rec[a.w] = [])).push(a); });
  const tot = (w) => (rec[w.id] || []).reduce((x, a) => x + a.s, 0), has = (w) => !!(rec[w.id] || []).length;
  const c1 = ws.filter((w) => has(w) && tot(w) >= 1).length, c5 = ws.filter((w) => has(w) && tot(w) > 0 && tot(w) < 1).length, c0 = ws.filter((w) => has(w) && tot(w) === 0).length;
  h += `<div class=stat><div class=s2><b>${fa(c1)}</b>حاضر</div><div class=s1><b>${fa(c5)}</b>نیم‌روز</div><div class=s0><b>${fa(c0)}</b>غایب</div><div><b>${fa(ws.filter((w) => !has(w)).length)}</b>بدون ثبت</div></div>`;
  const shown = ws.filter((w) => qm(S.dq, w.name, w.role));
  h += ws.length > 6 ? srch('dq', 'جستجوی نام یا سمت…') : '';
  const segs = (cur, fn) => `<div class=seg>${[[1, 'حاضر'], [0.5, 'نیم‌روز'], [0, 'غایب']].map(([v, t]) => `<button class="${cur === v ? 'on' + v * 2 : ''}" onclick="${fn(v, cur === v)}">${t}</button>`).join('')}</div>`;
  if (!shown.length) return h + '<small style="margin-top:10px">نیرویی مطابق جستجوی شما یافت نشد.</small></div>';
  return h + shown.map((w) => {
    const rs = rec[w.id] || [];
    let x = `<div class=wr><div class=row><div class=wh>${av(w.name)}<div><b>${esc(w.name)}</b>${w.role ? `<small>${esc(w.role)}</small>` : ''}</div></div></div>`;
    if (!rs.length) return x + segs(undefined, (v) => `st('${w.id}',${v})`) + '</div>';
    x += rs.map((a, i) => recRow(a, i, w, segs, i == rs.length - 1 && rs.length < 8)).join('');
    return x + '</div>';
  }).join('') + '</div>';
}
// ثبت اولین رکورد حضور یک نیرو در روز انتخاب‌شده
function st(w, v) {
  db.att.push({ id: uid(), w, d: S.sel, s: v, pl: (db.workers.find((x) => x.id == w) || {}).pl || '' });
  save(); R();
}
// تغییر وضعیت یک رکورد (null = حذف رکورد)
function sr(id, v) {
  const i = db.att.findIndex((x) => x.id == id);
  if (i < 0) return;
  if (v === null) db.att.splice(i, 1); else db.att[i].s = v;
  save(); R();
}
function addRec(w) {
  if (db.att.filter((x) => x.w == w && x.d == S.sel).length >= 8) return;
  db.att.push({ id: uid(), w, d: S.sel, s: 0.5, pl: '' });
  save(); R();
}
function pa(id, k, v) {
  const a = db.att.find((x) => x.id == id);
  if (!a) return;
  if (k == 'ot' || k == 'late' || k == 'fare') { if (v) a[k] = v; else delete a[k]; } else a[k] = v;
  save();
}
function markAll() {
  let n = 0;
  db.workers.filter((w) => w.on !== 0).forEach((w) => {
    if (!db.att.some((x) => x.w == w.id && x.d == S.sel)) { db.att.push({ id: uid(), w: w.id, d: S.sel, s: 1, pl: w.pl || '' }); n++; }
  });
  save(); R(); toast(n ? 'حضور ' + fa(n) + ' نفر ثبت شد' : 'حضور همهٔ نیروها قبلاً ثبت شده است');
}

/* ---------- نیروها و محل‌های کار ---------- */
function vWk() {
  const f = jIso(S.cy, S.cm, 1), t = addDays(f, mLen(S.cy, S.cm) - 1);
  return `<div class=card><div class=row><b>نیروها (${fa(db.workers.length)}${isPro() ? '' : ' از ' + fa(FREE_MAX.w)})</b><button class="pri inl" onclick="wForm()">${ic('plus')} نیروی جدید</button></div>`
    + (db.workers.length ? '' : emp('فهرست نیروها خالی است', 'نام، سمت و دستمزد روزانهٔ هر نیرو را ثبت کنید تا حضور و حقوق او به‌صورت خودکار محاسبه شود.', 'wForm()', ic('plus') + ' افزودن نیرو'))
    + (db.workers.length > 5 ? srch('q', 'جستجوی نام، سمت یا شماره تماس…') : '')
    + (db.workers.length && !db.workers.some((w) => qm(S.q, w.name, w.role, w.ph)) ? '<small style="margin-top:10px">نیرویی مطابق جستجوی شما یافت نشد.</small>' : '')
    + db.workers.filter((w) => qm(S.q, w.name, w.role, w.ph)).map((w) => {
      const x = workerReport(db, w, f, t);
      return `<div class=wr><div class=row><div class=wh>${av(w.name)}<div><b>${esc(w.name)}</b><small>${esc(w.role || 'بدون سمت')} · دستمزد روزانه ${money(w.wage || 0)} ${curL()}</small></div></div><span><button onclick="slipSheet('${w.id}')">فیش حقوق</button> <button onclick="wForm('${w.id}')">ویرایش</button></span></div><div class=chips><span class=chip>کارکرد ${MN[S.cm - 1]}: ${dys(x.days)} روز</span><span class="chip ${x.net > 0 ? 'g' : 'm'}">قابل پرداخت ${money(x.net)}</span>${w.on === 0 ? '<span class="chip o">غیرفعال</span>' : ''}</div></div>`;
    }).join('')
    + `</div><div class=card><div class=row><b>محل‌های کار${isPro() ? '' : ' (' + fa(db.places.length) + ' از ' + fa(FREE_MAX.p) + ')'}</b><button onclick="plF()">${ic('plus')} افزودن</button></div>`
    + (db.places.length ? '' : '<small style="margin-top:8px">ثبت محل کار (پروژه) اختیاری است و امکان گزارش هزینه به تفکیک پروژه را فراهم می‌کند.</small>')
    + db.places.map((p) => {
      const b = budgetOf(db, p), col = !b ? '' : b.lvl == 'over' ? 'var(--r)' : b.lvl == 'warn' ? 'var(--o)' : '';
      return `<div class=wr><div class=row><b>${esc(p.name)}</b><span><button onclick="plF('${p.id}')">ویرایش</button> <button class=dng onclick="plDel('${p.id}')">حذف</button></span></div>${b ? `<div class=bw><div class=row><small>هزینه ${money(b.spent)} از ${money(b.bd)} ${curL()}</small><span class="chip ${b.lvl == 'over' ? 'r' : b.lvl == 'warn' ? 'o' : 'g'}">${fa(b.pct)}٪</span></div><div class=tr><div style="width:${Math.min(100, Math.max(2, b.pct))}%${col ? ';background:' + col : ''}"></div></div></div>` : ''}</div>`;
    }).join('') + '</div>';
}
function plF(id) {
  if (!id && !isPro() && db.places.length >= FREE_MAX.p) return upsell('p');
  const p = db.places.find((x) => x.id == id) || {};
  sheet(`<h3>${id ? 'ویرایش محل کار' : 'محل کار جدید'}</h3>${fl('نام محل کار', `<input id=pnm placeholder="مثلاً ساختمان نیلوفر" value="${esc(p.name)}">`)}${fl('بودجهٔ کل (' + curL() + ') — اختیاری', `<input id=pbd placeholder="مثلاً ۵۰٬۰۰۰٬۰۰۰" inputmode=decimal value="${p.bd || ''}">`)}<small style="margin-top:8px">با تعیین بودجه، هزینهٔ انجام‌شده (دستمزد، کرایه و خریدها) در برابر آن نمایش داده می‌شود و در رسیدن به ۸۰٪ هشدار دریافت می‌کنید.</small><button class=pri onclick="plSave('${id || ''}')">ذخیره</button>`);
  setTimeout(() => { const e = $('#pnm'); if (e) e.focus(); }, 50);
}
function plSave(id) {
  const n = $('#pnm').value.trim();
  if (!n) return toast('لطفاً نام را وارد کنید');
  if (!id && !isPro() && db.places.length >= FREE_MAX.p) return upsell('p');
  const bd = Math.max(0, rnd(num($('#pbd').value)));
  if (id) { const p = db.places.find((x) => x.id == id); p.name = n; if (bd > 0) p.bd = bd; else delete p.bd; } else db.places.push(bd > 0 ? { id: uid(), name: n, bd } : { id: uid(), name: n });
  save(); sheet(); R();
}
function plDel(id) {
  if (!confirm('این محل کار حذف شود؟\nسوابق ثبت‌شدهٔ قبلی حفظ می‌ماند.')) return;
  db.places = db.places.filter((p) => p.id != id);
  db.workers.forEach((w) => { if (w.pl == id) w.pl = ''; });
  db.att.forEach((a) => { if (a.pl == id) a.pl = ''; });
  save(); R();
}
function wForm(id) {
  if (!id && !isPro() && db.workers.length >= FREE_MAX.w) return upsell('w');
  const w = db.workers.find((x) => x.id == id) || {};
  sheet(`<h3>${id ? 'ویرایش نیرو' : 'نیروی جدید'}</h3>${fl('نام و نام خانوادگی', `<input id=n placeholder="مثلاً علی رضایی" value="${esc(w.name)}" autocomplete=off>`)}${fl('سمت', `<input id=r placeholder="مثلاً استادکار، شاگرد، کارگر" value="${esc(w.role)}">`)}${fl('دستمزد روزانه (' + curL() + ')', `<input id=g placeholder="مبلغ دستمزد یک روز کامل" inputmode=numeric value="${w.wage || ''}">`)}${fl('محل کار پیش‌فرض', `<select id=p>${opts(db.places, w.pl, 'بدون محل پیش‌فرض')}</select>`)}${fl('شمارهٔ تماس (برای ارسال فیش در واتساپ)', `<input id=ph placeholder="مثلاً ۰۹۱۲۱۲۳۴۵۶۷" inputmode=tel value="${esc(w.ph)}">`)}${fl('وضعیت', `<select id=on><option value=1>فعال</option><option value=0 ${w.on === 0 ? 'selected' : ''}>غیرفعال (در تقویم نمایش داده نمی‌شود)</option></select>`)}<button class=pri onclick="wSave('${id || ''}')">ذخیره</button>${id ? `<button class="pri ghost dng" onclick="wDel('${id}')">حذف نیرو و سوابق</button>` : ''}`);
}
function wSave(id) {
  const o = { name: $('#n').value.trim(), role: $('#r').value.trim(), wage: Math.max(0, rnd(num($('#g').value))), pl: $('#p').value, ph: $('#ph').value.trim(), on: +$('#on').value };
  if (!o.name) return toast('لطفاً نام را وارد کنید');
  if (!id && !isPro() && db.workers.length >= FREE_MAX.w) return upsell('w');
  if (id) Object.assign(db.workers.find((x) => x.id == id), o); else db.workers.push({ id: uid(), ...o });
  save(); sheet(); R();
}
function wDel(id) {
  const n = ['att', 'adv', 'trn', 'pay', 'exp'].reduce((s, k) => s + db[k].filter((x) => x.w == id).length, 0);
  if (!confirm(`این نیرو و ${fa(n)} رکورد مرتبط با او برای همیشه حذف می‌شود. ادامه می‌دهید؟`)) return;
  db.exp.filter((x) => x.w == id && x.ph).forEach((x) => phDel(x.id));
  db.workers = db.workers.filter((w) => w.id != id);
  ['att', 'adv', 'trn', 'pay', 'exp'].forEach((k) => { db[k] = db[k].filter((x) => x.w != id); });
  save(); sheet(); R();
}

/* ---------- مالی: مساعده، کرایه ماشین، پرداخت/تسویه ---------- */
const FL = { adv: ['مساعده', 'مساعده‌ها'], trn: ['کرایه ماشین', 'کرایه‌ها'], pay: ['پرداخت (تسویه)', 'پرداخت‌ها'], exp: ['هزینه', 'هزینه‌ها'] };
const FS = { adv: 'مساعده', trn: 'کرایه', pay: 'پرداخت', exp: 'هزینه' };
function vFin() {
  const k = S.fin, j = J(S.sel), L_ = FL[k][0];
  const all = db[k].filter((x) => !S.ff || x.w == S.ff).filter((x) => qm(S.fq, workerName(db, x.w), x.note)).sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0));
  const mt = all.filter((x) => { const q = J(x.d); return q.y == j.y && q.m == j.m; }).reduce((s, x) => s + x.amt, 0);
  const bal = k == 'pay' && db.workers.length ? `<div class=card><b>مانده حساب نیروها (تا امروز)</b><small>عدد مثبت: مبلغ قابل پرداخت به نیرو · عدد منفی: پرداخت بیش از استحقاق</small>${db.workers.map((w) => { const b = balOf(w); return `<div class=row style="margin-top:8px"><span>${esc(w.name)}</span><span class="${b < 0 ? 'bad' : ''}"><b>${money(b)}</b> ${curL()} ${b > 0 ? `<button onclick="payFill('${w.id}')">تسویه</button>` : ''}</span></div>`; }).join('')}</div>` : '';
  return `<div class=card><div class=seg>${['adv', 'trn', 'pay', 'exp'].map((q) => `<button class="${k == q ? 'on2' : ''}" onclick="S.fin='${q}';R()">${FS[q]}</button>`).join('')}</div>
${fl(k == 'exp' ? 'نیرو (اختیاری)' : 'نیرو', `<select id=fw onchange="S.fw=this.value">${opts(db.workers, S.fw, k == 'exp' ? 'از جیب نیرو نیست — ' + ownerName(db) : 'نیرو را انتخاب کنید')}</select>`)}${k == 'exp' ? '<small>اگر نیرو انتخاب نشود، مبلغ از دستمزد یا حساب هیچ نیرویی کم یا زیاد نمی‌شود.</small>' : ''}
${fl('تاریخ (سال / ماه / روز) — پیش‌فرض: روز انتخاب‌شده در تقویم', `<div class=r3><input id=fy value="${fa(j.y)}" inputmode=numeric aria-label="سال"><input id=fm value="${fa(j.m)}" inputmode=numeric aria-label="ماه"><input id=fd value="${fa(j.d)}" inputmode=numeric aria-label="روز"></div>`)}
${k == 'exp' ? fl('محل کار / پروژه (اختیاری)', `<select id=fp>${opts(db.places, S.fp, 'بدون محل')}</select>`) : ''}${fl('مبلغ (' + curL() + ')', `<input id=fa placeholder="مبلغ را وارد کنید" inputmode=decimal value="${S.fa ? fa(S.fa) : ''}">`)}${fl(k == 'exp' ? 'شرح خرید' : 'توضیحات (اختیاری)', `<input id=fn placeholder="${k == 'exp' ? 'چه چیزی و برای کدام کار خریده شد؟' : 'مثلاً بابت هفتهٔ دوم'}">`)}${k == 'exp' ? `<label class="lbl pri ghost" style="margin-top:10px">${ic('cam')} عکس رسید / فاکتور (اختیاری)<input id=fph type=file accept="image/*" hidden onchange="phPick(this,'fphn')"></label><small id=fphn></small>` : ''}<button class=pri onclick="fAdd()">ثبت ${L_}</button></div>${bal}
<div class=card><div class=row><b>${FL[k][1]}</b><select style="width:auto;margin:0;max-width:55%" onchange="S.ff=this.value;R()">${opts(db.workers, S.ff, 'همهٔ نیروها')}</select></div><small style="margin-top:6px">جمع ${MN[j.m - 1]} ${fa(j.y)}: <b>${money(mt)}</b> ${curL()}</small>${db[k].length > 5 ? srch('fq', 'جستجو در نام یا توضیحات…') : ''}`
    + (all.length ? '' : emp('موردی ثبت نشده است', k == 'adv' ? 'مساعده‌های پرداخت‌شده به هر نیرو را اینجا ثبت کنید؛ مبلغ آن از حقوق نیرو کسر می‌شود.' : k == 'trn' ? 'کرایهٔ رفت‌وآمد جدا از دستمزد محاسبه می‌شود. کرایهٔ روزانه را می‌توانید از «جزئیات» همان روز در بخش حضور هم ثبت کنید.' : k == 'exp' ? 'هزینه‌های پروژه را اینجا ثبت کنید. اگر نیرویی از جیب خودش خریده، او را انتخاب کنید تا مبلغ به حسابش اضافه شود؛ بدون انتخاب نیرو، مبلغ فقط در هزینه‌ها و گزارش‌ها نمایش داده می‌شود.' : 'هر پرداخت به نیرو را اینجا ثبت کنید؛ مانده حساب هر ماه به ماه بعد منتقل می‌شود.'))
    + all.slice(0, 60).map((x) => `<div class=row style="margin-top:8px"><div>${esc(workerName(db, x.w))}<small>${jd(x.d)}${x.pl ? ' · ' + esc(placeName(db, x.pl)) : ''} ${esc(x.note || '')}</small></div><div><b>${money(x.amt)}</b> ${x.ph ? `<button onclick="phView('${x.id}')" aria-label="رسید">${ic('cam')}</button> ` : ''}<button onclick="fEdit('${x.id}')" aria-label="ویرایش">ویرایش</button> <button class=dng onclick="fDel('${x.id}')" aria-label="حذف">${ic('trash')}</button></div></div>`).join('')
    + (all.length > 60 ? `<small style="margin-top:8px">${fa(all.length - 60)} مورد قدیمی‌تر در این فهرست نمایش داده نمی‌شود، اما در گزارش‌ها محاسبه می‌شود.</small>` : '') + '</div>';
}
function payFill(w) { S.fin = 'pay'; S.fw = w; const x = db.workers.find((q) => q.id == w); S.fa = x ? Math.max(0, rnd(balOf(x))) : 0; R(); scrollTo(0, 0); }
async function fAdd() {
  const w = $('#fw').value, a = rnd(num($('#fa').value)), y = num($('#fy').value), m = num($('#fm').value), d = num($('#fd').value);
  if (S.fin == 'exp' ? !(a > 0) : (!w || !(a > 0))) return toast(S.fin == 'exp' ? 'لطفاً مبلغ را وارد کنید' : 'لطفاً نیرو را انتخاب و مبلغ را وارد کنید');
  if (!validJ(y, m, d)) return toast('تاریخ واردشده معتبر نیست');
  const it = { id: uid(), w, d: jIso(y, m, d), amt: a, note: $('#fn').value.trim().slice(0, 120) };
  if (S.fin == 'exp') {
    const pl = $('#fp').value; if (pl) it.pl = pl; S.fp = pl;
    const fl = $('#fph') && $('#fph').files[0];
    if (fl) { try { await phPut(it.id, await phShrink(fl)); it.ph = 1; } catch (e) { toast('ذخیرهٔ تصویر انجام نشد'); } }
  }
  db[S.fin].push(it);
  S.fw = w; S.fa = 0; save(); R(); toast('با موفقیت ثبت شد');
}
function fEdit(id) {
  const x = db[S.fin].find((q) => q.id == id);
  if (!x) return;
  const j = J(x.d);
  sheet(`<h3>ویرایش ${FL[S.fin][0]}</h3>${fl(S.fin == 'exp' ? 'نیرو (اختیاری)' : 'نیرو', `<select id=ew>${opts(db.workers, x.w, S.fin == 'exp' ? 'از جیب نیرو نیست — ' + ownerName(db) : null)}</select>`)}${fl('تاریخ (سال / ماه / روز)', `<div class=r3><input id=ey value="${fa(j.y)}" inputmode=numeric aria-label="سال"><input id=em value="${fa(j.m)}" inputmode=numeric aria-label="ماه"><input id=ed value="${fa(j.d)}" inputmode=numeric aria-label="روز"></div>`)}${S.fin == 'exp' ? fl('محل کار / پروژه (اختیاری)', `<select id=ep>${opts(db.places, x.pl, 'بدون محل')}</select>`) : ''}${fl('مبلغ (' + curL() + ')', `<input id=ea inputmode=decimal value="${x.amt}">`)}${fl('توضیحات', `<input id=en value="${esc(x.note)}">`)}${S.fin == 'exp' ? `${x.ph ? `<div class=row style="margin-top:10px"><button onclick="phView('${id}')">${ic('cam')} مشاهدهٔ رسید</button><button class=dng onclick="phRemove('${id}')">حذف عکس</button></div>` : ''}<label class="lbl pri ghost" style="margin-top:10px">${ic('cam')} ${x.ph ? 'جایگزینی عکس رسید' : 'افزودن عکس رسید'}<input id=eph type=file accept="image/*" hidden onchange="phPick(this,'efn')"></label><small id=efn></small>` : ''}<button class=pri onclick="fSave('${id}')">ذخیره تغییرات</button>`);
}
async function fSave(id) {
  const x = db[S.fin].find((q) => q.id == id);
  if (!x) return sheet();
  const a = rnd(num($('#ea').value)), y = num($('#ey').value), m = num($('#em').value), d = num($('#ed').value);
  if (!(a > 0)) return toast('مبلغ باید بیشتر از صفر باشد');
  if (!validJ(y, m, d)) return toast('تاریخ واردشده معتبر نیست');
  if (S.fin == 'exp') { const pl = $('#ep').value; if (pl) x.pl = pl; else delete x.pl; }
  Object.assign(x, { w: S.fin == 'exp' ? $('#ew').value : ($('#ew').value || x.w), d: jIso(y, m, d), amt: a, note: $('#en').value.trim().slice(0, 120) });
  const fl = S.fin == 'exp' && $('#eph') && $('#eph').files[0];
  if (fl) { try { await phPut(id, await phShrink(fl)); x.ph = 1; } catch (e) { toast('ذخیرهٔ تصویر انجام نشد'); } }
  save(); sheet(); R(); toast('تغییرات ذخیره شد');
}
function fDel(id) { if (confirm('این مورد حذف شود؟')) { if (S.fin == 'exp') phDel(id); db[S.fin] = db[S.fin].filter((x) => x.id != id); save(); R(); } }
function phPick(el, id) { const f = el.files[0], n = $('#' + id); if (n) n.textContent = f ? 'تصویر انتخاب شد ✓' : ''; }
async function phView(id) {
  const d = await phGet(id);
  if (typeof d != 'string' || !/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(d)) return toast('تصویر رسید یافت نشد');
  sheet(`<h3>رسید خرید</h3><img src="${d}" alt="رسید" style="width:100%;border-radius:12px;margin-top:8px"><button class="pri ghost" onclick="sheet()">بستن</button>`);
}
async function phRemove(id) {
  if (!confirm('تصویر این رسید حذف شود؟')) return;
  await phDel(id);
  const x = db.exp.find((q) => q.id == id); if (x) delete x.ph;
  save(); sheet(); R();
}

/* ---------- فیش حقوق ---------- */
const waNum = (p) => {
  let d = String(p || '').replace(/[۰-۹]/g, (c) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(c)).replace(/[٠-٩]/g, (c) => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('00')) d = d.slice(2); else if (d.startsWith('0')) d = ({ IRT: '98', AFN: '93' }[db.set.cur] || '') + d.slice(1);
  return d.length >= 9 && d.length <= 15 ? d : '';
};
const slipR = () => monthRange(S.ry, S.rm, S.rf, S.rt);
function slipSheet(id) {
  const w = db.workers.find((x) => x.id == id);
  if (!w) return;
  const r = slipR(), s = buildSlip(db, w, r.f, r.t), ph = waNum(w.ph);
  sheet(`<h3>فیش حقوق ${esc(w.name)}</h3><small>دورهٔ فیش: ${jd(r.f)} تا ${jd(r.t)} — برای تغییر بازه به بخش «گزارش» بروید.</small>
<div class=kp><div><small>مبلغ این دوره</small><b>${money(s.net)}</b></div><div><small>مانده قابل پرداخت</small><b class="${s.close < 0 ? 'bad' : ''}">${money(s.close)}</b></div></div>
<button class=pri onclick="slipPdf('${id}')">${ic('pdf')} دریافت فیش به‌صورت PDF ${isPro() ? '' : '🔒'}</button>
<button class="pri ghost" onclick="slipShare('${id}')">${ic('msg')} ارسال فیش به‌صورت پیام متنی</button>
${ph ? `<a class=btn href="https://wa.me/${ph}?text=${encodeURIComponent(slipText(db, w, r.f, r.t))}" target=_blank rel=noopener>ارسال متن فیش در واتساپ به ${esc(w.ph)}</a>` : '<small style="margin-top:8px">با ثبت شمارهٔ موبایل نیرو، امکان ارسال مستقیم فیش در واتساپ نیز فعال می‌شود.</small>'}`);
}
async function slipPdf(id) {
  if (!isPro()) return upsell('x');
  const w = db.workers.find((x) => x.id == id);
  if (!w || exporting) return;
  exporting = true; toast('در حال تهیهٔ فیش…');
  try {
    await new Promise((r) => setTimeout(r, 30));
    const r = slipR();
    await ext(() => saveFile(`payslip-${S.ry}-${pad(S.rm)}-${db.workers.indexOf(w) + 1}.pdf`, toPdf([buildSlip(db, w, r.f, r.t)], db.set)));
  } catch (e) { toast('تهیهٔ فیش انجام نشد: ' + ((e && e.message) || e)); }
  exporting = false;
}
async function slipAll() {
  if (!isPro()) return upsell('x');
  if (exporting) return;
  const r = slipR(), ps = db.workers.map((w) => buildSlip(db, w, r.f, r.t)).filter((p) => p.tables.length || p.net || p.close);
  if (!ps.length) return toast('در این بازه موردی برای صدور فیش وجود ندارد');
  exporting = true; toast('در حال تهیهٔ فیش‌ها…');
  try {
    await new Promise((q) => setTimeout(q, 30));
    await ext(() => saveFile(`payslips-${S.ry}-${pad(S.rm)}.pdf`, toPdf(ps, db.set)));
  } catch (e) { toast('تهیهٔ فیش انجام نشد: ' + ((e && e.message) || e)); }
  exporting = false;
}
async function slipShare(id) {
  const w = db.workers.find((x) => x.id == id);
  if (!w) return;
  const r = slipR(), text = slipText(db, w, r.f, r.t), SH = plug('Share');
  try {
    if (SH) await ext(() => SH.share({ title: 'فیش حقوق', text, dialogTitle: 'ارسال فیش' }));
    else if (navigator.share) await navigator.share({ title: 'فیش حقوق', text });
    else { await navigator.clipboard.writeText(text); toast('متن فیش کپی شد'); }
  } catch (e) { if (!/cancel|abort/i.test(String((e && e.message) || e))) toast('ارسال انجام نشد'); }
}
const slipCard = () => db.workers.length ? `<div class=card><b>فیش حقوق</b><small style="margin-top:6px">برای هر نیرو یک فیش یک‌صفحه‌ای شامل کارکرد، مساعده، هزینه‌ها، پرداخت‌ها و مانده حساب تهیه کنید و در واتساپ یا تلگرام ارسال کنید.</small>${S.rw != 'all' && db.workers.some((w) => w.id == S.rw) ? `<button class=pri onclick="slipSheet('${S.rw}')">فیش ${esc(workerName(db, S.rw))}</button>` : ''}<button class="pri ghost" onclick="slipAll()">${ic('pdf')} فیش همهٔ نیروها (در یک فایل PDF) ${isPro() ? '' : '🔒'}</button></div>` : '';

/* ---------- روند ماهانه ---------- */
const shortN = (n) => (Math.abs(n) >= 1e6 ? fa((n / 1e6).toFixed(1).replace(/\.0$/, '')) + 'م' : Math.abs(n) >= 1e4 ? fa(Math.round(n / 1e3)) + 'هزار' : money(n));
function trendCard() {
  const T = monthTrend(db, S.ry, S.rm, 6), mx = Math.max(1, ...T.map((x) => x.cost)), cur = T[5], prev = T[4];
  if (!T.some((x) => x.cost || x.days)) return '';
  const ch = prev.cost > 0 ? Math.round(((cur.cost - prev.cost) / prev.cost) * 100) : null, avg = rnd(T.reduce((a, x) => a + x.cost, 0) / T.length);
  return `<div class=card><b>روند هزینه‌ها — ۶ ماه منتهی به ${MN[cur.m - 1]}</b><div class=kp><div><small>هزینهٔ ${MN[cur.m - 1]}</small><b>${money(cur.cost)}</b></div><div><small>نسبت به ${MN[prev.m - 1]}</small><b class="${ch > 0 ? 'bad' : ''}">${ch == null ? '—' : (ch > 0 ? '+' : '') + fa(ch) + '٪'}</b></div></div><div class=trd>${T.map((x) => `<div class="tb${x === cur ? ' cur' : ''}"><small>${shortN(x.cost)}</small><div class=bar><i style="height:${Math.max(3, Math.round((x.cost / mx) * 100))}%"></i></div><small>${MN[x.m - 1]}</small></div>`).join('')}</div><small>میانگین ماهانه: ${money(avg)} ${curL()} · هزینه = دستمزد + کرایه + خریدها − کسر تاخیر</small></div>`;
}

/* ---------- گزارش‌ها ---------- */
const tH = (t) => `${t.t ? `<b>${esc(t.t)}</b>` : ''}<div class=w><table><tr>${t.h.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>${t.r.map((r) => '<tr>' + r.map((c) => `<td>${esc(cv(c))}</td>`).join('') + '</tr>').join('')}${t.f.map((r) => '<tr>' + r.map((c) => `<th class=tf>${esc(cv(c))}</th>`).join('') + '</tr>').join('')}</table></div>`;
function dash(W, lbl) {
  if (!W.length) return '';
  const s = (k) => W.reduce((a, x) => a + x[k], 0), mx = Math.max(1, ...W.map((x) => x.net));
  const pr = [['gross', 'دستمزد', '#4f46e5'], ['tt', 'کرایه', '#0ea5e9'], ['ld', 'کسر تاخیر', '#f59e0b'], ['adv', 'مساعده', '#ef4444']], tot = pr.reduce((a, p) => a + s(p[0]), 0) || 1;
  return `<div class=card><b>${lbl ? 'خلاصهٔ هزینه‌ها' : 'خلاصهٔ کارکرد'}</b><div class=kp style="margin-top:10px"><div><small>${lbl || 'مجموع این دوره'}</small><b style="color:var(--p)">${money(s('net'))}</b></div><div><small>مجموع دستمزد</small><b>${money(s('gross'))}</b></div><div><small>روز کارکرد</small><b>${dys(s('days'))}</b></div><div><small>مساعده</small><b>${money(s('adv'))}</b></div></div><div class=stk>${pr.map((p) => `<div style="width:${(s(p[0]) / tot) * 100}%;background:${p[2]}"></div>`).join('')}</div><div class=lg>${pr.map((p) => `<span><i style="background:${p[2]}"></i>${p[1]}: ${money(s(p[0]))}</span>`).join('')}</div>`
    + W.slice().sort((a, b) => b.net - a.net).map((x) => `<div class=bw><div class=row><span><b>${esc(x.wname)}</b> <small style="display:inline">${dys(x.days)} روز</small></span><b>${money(x.net)}</b></div><div class=tr><div style="width:${Math.max(2, (Math.max(0, x.net) / mx) * 100)}%"></div></div></div>`).join('') + '</div>';
}
const repArgs = () => ({ y: S.ry, m: S.rm, from: S.rf, to: S.rt, worker: S.rw, place: S.rpl });
const repPages = () => (S.rk == 'p' ? (db.workers.length ? buildPlaceReports(db, repArgs()) : []) : (db.workers.length ? buildReports(db, repArgs()) : []));
function vRep() {
  const P = S.rk == 'p', ps = repPages(), p = ps[0], ys = [S.ry - 1, S.ry, S.ry + 1], R_ = monthRange(S.ry, S.rm, S.rf, S.rt);
  const sel = P ? `<select onchange="S.rpl=this.value;R()"><option value=all>همهٔ محل‌ها</option>${opts(db.places, S.rpl)}<option value=none ${S.rpl == 'none' ? 'selected' : ''}>بدون محل</option></select>`
    : `<select onchange="S.rw=this.value;R()"><option value=all>همهٔ نیروها</option>${opts(db.workers, S.rw)}</select>`;
  const dd = P ? dash(ps.filter((x) => !x.isSummary).map((x) => ({ wname: x.name, days: x.days, net: x.net, gross: x.gross, tt: x.tt, ld: x.ld, adv: 0 })), 'جمع هزینه') : p ? dash(p.isSummary ? ps.slice(1) : ps) : '';
  return `<div class=card><div class=seg><button class="${P ? '' : 'on2'}" onclick="S.rk='w';R()">بر اساس نیرو</button><button class="${P ? 'on2' : ''}" onclick="S.rk='p';R()">بر اساس محل کار</button></div>${sel}<div class=r3><select onchange="S.ry=+this.value;R()">${ys.map((y) => `<option ${y == S.ry ? 'selected' : ''} value=${y}>${fa(y)}</option>`).join('')}</select><select onchange="S.rm=+this.value;R()">${MN.map((m, i) => `<option value=${i + 1} ${i + 1 == S.rm ? 'selected' : ''}>${m}</option>`).join('')}</select><div></div></div><div class=r3><input value="${fa(R_.a)}" inputmode=numeric onchange="S.rf=num(this.value)||1;R()"><input value="${fa(R_.b)}" inputmode=numeric onchange="S.rt=num(this.value)||31;R()"><div></div></div><small>از روز / تا روز (این ماه ${fa(R_.len)} روز دارد)</small><div class=seg><button class=on2 onclick="exp('pdf')">${ic('pdf')} خروجی PDF${isPro() ? '' : ' 🔒'}</button><button class=on1 onclick="exp('xlsx')">${ic('xls')} خروجی Excel${isPro() ? '' : ' 🔒'}</button></div></div>`
    + (p ? dd + (P ? '' : trendCard() + slipCard()) : '')
    + (p ? `<div class=card><b>${esc(p.title)}</b><small>${esc(p.sub.join(' | '))}</small>${p.tables.map(tH).join('')}${p.sum.map(([l, v, u], i) => `<div class=row style="margin-top:8px;${i == p.sum.length - 1 ? 'font-weight:700;color:var(--p)' : ''}"><span>${esc(l)}</span><span>${fv(v, u)}</span></div>`).join('')}${ps.length > 1 ? '<small>برای مشاهدهٔ جزئیات هر مورد، آن را از فهرست بالا انتخاب یا خروجی تهیه کنید.</small>' : ''}</div>`
      : db.workers.length ? '<div class=card>' + emp('داده‌ای در این بازه وجود ندارد', P ? 'برای این ماه هیچ حضوری ثبت نشده است.' : 'در این بازه نیروی فعال یا رکوردی ثبت‌شده یافت نشد.') + '</div>' : '<div class=card>' + emp('هنوز گزارشی وجود ندارد', 'پس از ثبت نیروها و حضور روزانه، گزارش ماهانه و خروجی PDF و Excel در این بخش آماده می‌شود.', "go('wk')", 'افزودن نیرو') + '</div>');
}
let exporting = false;
async function exp(k) {
  if (exporting) return;
  if (!isPro()) return upsell('x');
  const ps = repPages();
  if (!ps.length) return toast('داده‌ای برای تهیهٔ گزارش وجود ندارد');
  exporting = true; toast('در حال تهیهٔ فایل…');
  try {
    await new Promise((r) => setTimeout(r, 30)); // اجازهٔ نمایش پیام
    const n = `report-${S.rk == 'p' ? 'places-' : ''}${S.ry}-${pad(S.rm)}${S.rk != 'p' && S.rw != 'all' ? '-' + (db.workers.findIndex((w) => w.id == S.rw) + 1) : ''}`;
    await ext(() => saveFile(n + '.' + k, k == 'pdf' ? toPdf(ps, db.set) : toXlsx(ps, db.set)));
  } catch (e) { toast('تهیهٔ فایل انجام نشد: ' + ((e && e.message) || e)); }
  exporting = false;
}

/* ---------- تنظیمات ---------- */
const sf = (k, l, kind) => `<small style="margin-top:8px">${l}</small><input value="${esc(db.set[k] == null ? '' : db.set[k])}" ${kind == 'num' ? 'inputmode=decimal' : ''} onchange="setS('${k}',this.value,'${kind || 'text'}')">`;
function setS(k, v, kind) {
  if (kind == 'num') {
    v = num(v);
    const ok = k == 'hpd' ? v > 0 && v <= 24 : k == 'of' ? v >= 0 && v <= 10 : v >= 0 && v <= 10;
    if (!ok) { toast('مقدار واردشده مجاز نیست'); return R(); }
  }
  db.set[k] = v; save();
}
function setCurS(c) { db.set.cur = c; setCur(c); save(); R(); }
const SSEC = [['acc', 'حساب'], ['cfg', 'گزارش و محاسبه'], ['bk', 'امنیت و پشتیبان']];
function vSet() {
  const lb = db.set.lastBackup, days = lb ? Math.floor((Date.now() - lb) / DAY_MS) : null;
  const stale = db.workers.length && (days === null || days >= 14), k = S.ss;
  const nav = `<div class=sec role=tablist>${SSEC.map(([id, t]) => `<button role=tab aria-selected="${k == id}" class="${k == id ? 'a' : ''}" onclick="S.ss='${id}';R();scrollTo(0,0)">${t}</button>`).join('')}</div>`;
  if (k == 'cfg') return nav + `<div class=card><b>سربرگ گزارش‌ها</b><small style="margin-top:4px">این اطلاعات در بالای PDF و Excel چاپ می‌شود.</small>${sf('h1', 'عنوان اصلی (نام شرکت یا کارگاه) — در بالای برنامه و گزارش‌ها نمایش داده می‌شود')}${sf('h2', 'زیرعنوان')}${sf('h3', 'تلفن یا نشانی')}${sf('ft', 'متن پایین صفحه')}<small style="margin-top:8px">رنگ سربرگ</small><input type=color value="${esc(db.set.col)}" onchange="db.set.col=this.value;save();R()"></div>
<div class=card><b>واحد پول</b><select onchange="setCurS(this.value)">${Object.keys(CURS).map((q) => `<option value=${q} ${db.set.cur == q ? 'selected' : ''}>${CURS[q].l}</option>`).join('')}</select><small style="margin-top:6px">تغییر واحد فقط برچسب و شیوهٔ نمایش را عوض می‌کند و مبالغ ثبت‌شده تبدیل نمی‌شوند.</small></div>
<div class=card><b>قوانین محاسبه</b>${sf('hpd', 'ساعت کار در یک روز', 'num')}${sf('lf', 'ضریب کسر تاخیر (۱ = هر ساعت تاخیر معادل یک ساعت دستمزد؛ تاخیر کمتر از یک ساعت محاسبه نمی‌شود)', 'num')}${sf('of', 'ضریب اضافه‌کار (۱ = بدون افزایش؛ ۱٫۴ = ۴۰٪ بیشتر از دستمزد ساعتی)', 'num')}</div>${vRem()}`;
  if (k == 'bk') return nav + `${vPin()}<div class="card${stale ? ' warn' : ''}"><b>پشتیبان‌گیری</b><small style="margin-top:6px">${days === null ? 'هنوز نسخهٔ پشتیبان تهیه نکرده‌اید.' : days === 0 ? 'آخرین نسخهٔ پشتیبان: امروز' : 'آخرین نسخهٔ پشتیبان: ' + fa(days) + ' روز پیش'}${stale ? ' — برای جلوگیری از از دست رفتن اطلاعات، یک نسخهٔ پشتیبان تهیه و در تلگرام یا ایمیل خود نگه دارید.' : ''}</small><button class=pri onclick="backup()">${ic('save')} تهیهٔ نسخهٔ پشتیبان (فایل)</button><label class="pri grn lbl">${ic('up')} بازیابی از فایل پشتیبان<input type=file accept=".json,application/json" hidden onchange="restore(this)"></label></div>${vDrive()}<div class=card><b>پاک‌سازی اطلاعات</b><small style="margin-top:6px">همهٔ نیروها، حضورها و سوابق مالی از این دستگاه حذف می‌شود. پیش از این کار نسخهٔ پشتیبان بگیرید.</small><button class="pri ghost dng" onclick="wipeAll()">پاک‌کردن همهٔ اطلاعات</button></div>`;
  return nav + vProf() + vAbout();
}
const HOME_URL = 'https://shahyadra.github.io/RadLedger/index.html';
const PRIVACY_URL = 'https://shahyadra.github.io/RadLedger/privacy.html';
const vAbout = () => `<div class=card><div class=hl><img src=icon.png alt="" style="width:56px;height:56px"><div><b style="font-size:17px">RadLedger</b><small>نسخهٔ ${VER}</small></div></div><div class=wr style="margin-top:10px"><small>توسعه‌دهنده</small><b>شهیاد رحمانی</b><a class=btn href="${HOME_URL}" target=_blank rel=noopener>درباره</a><a class=btn href="${PRIVACY_URL}" target=_blank rel=noopener>سیاست حریم خصوصی</a><a class=btn href="${SUP}" target=_blank rel=noopener>تلگرام</a></div></div>`;

/* ---------- راه‌اندازی ---------- */
async function boot() {
  initState();
  const recovered = await loadDb();
  await pinLoad();
  await loadLicense();
  await devCode().catch(() => {});
  PV = L.lic ? await vfy(L.lic) : null;
  L.seen = Math.max(L.seen || 0, Date.now());
  lsave();
  R();
  pinBoot();
  setTimeout(onbMaybe, 400);
  if (recovered) toast('اطلاعات شما از نسخهٔ پشتیبان داخلی بازیابی شد');
  syncAndRefresh();
  startPoll();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) syncAndRefresh(); });
  // دکمهٔ بازگشت اندروید
  const A = plug('App');
  if (A && A.addListener) {
    A.addListener('backButton', () => {
      if (pinLocked()) return;
      if ($('#sh').innerHTML) return sheet();
      if (!needLock() && S.tab != 'cal') return go('cal');
      A.exitApp();
    });
  }
}
