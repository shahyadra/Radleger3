/* ============================================================
   RadLedger — یادآوری روزانهٔ ثبت حضور (اعلان محلی؛ بدون سرور)
   ============================================================ */
'use strict';

let RM = {};
try { RM = JSON.parse(localStorage.getItem('rem') || '{}') || {}; } catch (e) { RM = {}; }
const rmSave = () => lsSet('rem', JSON.stringify(RM));
const RM_ID = 7100;

async function rmApply() {
  const N = plug('LocalNotifications');
  if (!N) return;
  try {
    await N.cancel({ notifications: [1, 2, 3, 4, 5, 6, 7].map((d) => ({ id: RM_ID + d })) });
    if (!RM.on) return;
    let p = await N.checkPermissions();
    if (p.display !== 'granted') p = await ext(() => N.requestPermissions());
    if (p.display !== 'granted') { RM.on = 0; rmSave(); R(); toast('اجازهٔ نمایش اعلان داده نشد؛ آن را از تنظیمات گوشی فعال کنید'); return; }
    const [h, m] = String(RM.t || '17:00').split(':').map(Number);
    // weekday در Capacitor: ۱ = یکشنبه … ۶ = جمعه … ۷ = شنبه
    const days = [1, 2, 3, 4, 5, 6, 7].filter((d) => d != 6 || RM.fri);
    await N.schedule({ notifications: days.map((d) => ({ id: RM_ID + d, title: 'RadLedger', body: 'زمان ثبت حضور و غیاب امروز است.', schedule: { on: { weekday: d, hour: h || 0, minute: m || 0 }, allowWhileIdle: true } })) });
  } catch (e) { toast('تنظیم یادآوری انجام نشد'); }
}
async function rmSet(on) { RM.on = on ? 1 : 0; if (!RM.t) RM.t = '17:00'; rmSave(); await rmApply(); R(); }
function rmTime(v) { if (!/^\d{2}:\d{2}$/.test(v)) return; RM.t = v; rmSave(); rmApply(); toast('ساعت یادآوری ذخیره شد'); }
function rmFri(v) { RM.fri = v ? 1 : 0; rmSave(); rmApply(); }
function vRem() {
  const h = '<div class=card><b>یادآوری روزانه</b>';
  if (!NATIVE()) return h + '<small style="margin-top:6px">یادآوری روزانه فقط در نسخهٔ اندروید برنامه در دسترس است.</small></div>';
  return h + `<small style="margin-top:6px">هر روز در ساعت انتخابی، اعلانی برای ثبت حضور و غیاب نمایش داده می‌شود.</small><div class=seg><button class="${RM.on ? 'on2' : ''}" onclick="rmSet(1)">روشن</button><button class="${RM.on ? '' : 'on0'}" onclick="rmSet(0)">خاموش</button></div>${RM.on ? `<small style="margin-top:10px">ساعت یادآوری</small><input type=time value="${esc(RM.t || '17:00')}" onchange="rmTime(this.value)"><label class=row style="margin-top:10px"><span>یادآوری در روزهای جمعه</span><input type=checkbox style="width:auto;margin:0" ${RM.fri ? 'checked' : ''} onchange="rmFri(this.checked)"></label>` : ''}</div>`;
}
setTimeout(() => { if (RM.on) rmApply(); }, 2500);
