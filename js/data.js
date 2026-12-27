/* data.js: storage, settings and calendar events/holidays. — part of التقويم الهجري. Loaded as a classic script; shares globals with the other files. */
"use strict";
/* ---------- storage (safe) ---------- */
const store={get(k,d){try{const v=localStorage.getItem(k);return v===null?d:JSON.parse(v);}catch(e){return d;}},
  set(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}}};

const ICON_YEAR='<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/></svg>',ICON_MONTH='<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 5v-2M15 5v-2"/></svg>';
/* ---------- settings ---------- */
const S={theme:store.get('theme','auto'),fest:store.get('fest',true),pay:store.get('pay',true),nat:store.get('nat',true),greg:store.get('greg',true),school:store.get('school',true),salaryDay:store.get('salaryDay',25),salaryShift:store.get('salaryShift',true),reminder:store.get('reminder','d1'),
  prOn:store.get('prOn',true),prCity:store.get('prCity','abha'),prLat:store.get('prLat',18.2164),prLng:store.get('prLng',42.5053),prMethod:store.get('prMethod','umalqura'),prAsr:store.get('prAsr','standard'),firstAdhanMin:store.get('firstAdhanMin',30),preAdhanMin:store.get('preAdhanMin',0),prSound:store.get('prSound','adhan'),prDays:store.get('prDays',true)};
/* the prayer helpers app.js and notify.js call by these names, bound to the live settings (pure versions in core.js) */
function prayCoords(){return prayCoordsOf(S);}
function tzFor(y,m,d){return tzOf(S,y,m,d);}
function cityNow(){return cityNowOf(S,Date.now());}
function prayerTimesFor(h,dt){return prayerTimesOf(S,h,dt);}
function nextPrayer(){return nextPrayerOf(S,Date.now());}
/* every writer of a prayer setting calls this: re-plans the adhan alarms and the home-screen widget (debounced) */
let prayerChangeTimer=null;
function prayerSettingsChanged(){
  clearTimeout(prayerChangeTimer);
  prayerChangeTimer=setTimeout(function(){try{if(typeof window!=='undefined'&&typeof window.__rescheduleAdhan==='function')window.__rescheduleAdhan();}catch(e){}},400);
}


/* ---------- events ---------- */
function seasonOf(month0,day){ // gregorian month 0-11
  const m=month0+1;const x=m*100+day;
  if(x>=320&&x<621)return{n:'الربيع',i:'🌱'};
  if(x>=621&&x<923)return{n:'الصيف',i:'☀'};
  if(x>=923&&x<1221)return{n:'الخريف',i:'🍂'};
  return{n:'الشتاء',i:'❄'};
}
function seasonTint(dt){const m=dt.getUTCMonth()+1,d=dt.getUTCDate(),x=m*100+d;
  if(x>=320&&x<621)return'rgba(67,189,167,.16)';   // الربيع
  if(x>=621&&x<923)return'rgba(239,68,68,.10)';     // الصيف
  if(x>=923&&x<1221)return'rgba(245,158,11,.16)';   // الخريف
  return'rgba(10,113,186,.13)';}                     // الشتاء
/* School holidays — official MoE academic calendar 1448 (exact); other years approximate */
function isSchool(h,dt){
  if(!S.school)return false;
  if(h.y===1448){
    const k=h.m*100+h.d; // within the same Hijri year
    // إجازات وزارة التعليم ١٤٤٨: وطني · خريف · منتصف العام · تأسيس · عيد الفطر · عيد الأضحى
    const R=[[412,415],[610,618],[730,808],[912,915],[919,1005],[1201,1216]];
    for(let i=0;i<R.length;i++){if(k>=R[i][0]&&k<=R[i][1])return true;}
    return false;
  }
  // سنوات أخرى: تقديرية مرتبطة بالمناسبات
  if(h.m===9&&h.d>=24)return true;        // أواخر رمضان
  if(h.m===10&&h.d<=6)return true;         // إجازة عيد الفطر
  if(h.m===12&&h.d>=6&&h.d<=14)return true;// إجازة عيد الأضحى
  const gm=dt.getUTCMonth()+1,gd=dt.getUTCDate();
  if(gm===9&&gd>=22&&gd<=24)return true;   // اليوم الوطني
  if(gm===2&&gd>=21&&gd<=23)return true;   // التأسيس
  return false;
}
/* salary: configurable Gregorian day (default 25); if it lands on Fri/Sat, pay the preceding Thursday */
function salaryGregDay(y,m0){
  const d=Math.min(28,Math.max(1,S.salaryDay||25));
  if(!S.salaryShift)return d;
  const wd=new Date(Date.UTC(y,m0,d)).getUTCDay(); // 0=Sun .. 5=Fri, 6=Sat
  if(wd===5)return d-1; // الجمعة → الخميس
  if(wd===6)return d-2; // السبت → الخميس
  return d;
}
function seasonLine(dt){const m=dt.getUTCMonth()+1,d=dt.getUTCDate(),x=m*100+d;
  if(x>=320&&x<621)return'#43bda7';   // الربيع
  if(x>=621&&x<923)return'#ef4444';    // الصيف
  if(x>=923&&x<1221)return'#f59e0b';   // الخريف
  return'#0a71ba';}                     // الشتاء
function daysCounter(greg){
  const t=Date.UTC(today.getFullYear(),today.getMonth(),today.getDate());
  const diff=Math.round((Date.UTC(greg.getUTCFullYear(),greg.getUTCMonth(),greg.getUTCDate())-t)/86400000);
  const word=n=>n===1?'يوم':n===2?'يومين':(n>=3&&n<=10)?'أيام':'يومًا';
  if(diff===0)return{t:'اليوم',cls:'today'};
  if(diff>0)return{t:'بعد '+arNum(diff)+' '+word(diff),cls:''};
  const a=-diff;return{t:'منذ '+arNum(a)+' '+word(a),cls:'past'};
}
function eventsFor(h,greg){ // h={d,m,y}, greg=Date(UTC)
  const out=[];
  const gm=greg.getUTCMonth()+1, gd=greg.getUTCDate();
  if(S.fest){
    const key=h.m+'-'+h.d;
    const F={'1-1':'رأس السنة الهجرية','1-10':'عاشوراء','7-27':'الإسراء والمعراج',
      '8-15':'ليلة النصف من شعبان','9-1':'غرة شهر رمضان','9-27':'ليلة القدر (إحدى ليالي العشر)',
      '10-1':'عيد الفطر','10-2':'عيد الفطر (ثاني أيام العيد)','10-3':'عيد الفطر (ثالث أيام العيد)',
      '12-8':'يوم التروية','12-9':'يوم عرفة','12-10':'عيد الأضحى',
      '12-11':'أيام التشريق','12-12':'أيام التشريق','12-13':'أيام التشريق'};
    if(F[key])out.push({type:'f',label:F[key]});
  }
  if(S.nat){
    if(gm===9&&gd===23)out.push({type:'n',label:'اليوم الوطني السعودي'});
    if(gm===2&&gd===22)out.push({type:'n',label:'يوم التأسيس السعودي'});
    if(gm===3&&gd===11)out.push({type:'n',label:'يوم العلم السعودي'});
  }
  if(S.pay){const tg=salaryGregDay(greg.getUTCFullYear(),greg.getUTCMonth());
    if(greg.getUTCDate()===tg)out.push({type:'p',label:'صرف الرواتب'+(tg!==(S.salaryDay||25)?' (مُقدَّم)':'')});}
  const k=gkey(greg);
  userEvents.filter(u=>u.d===k).forEach(u=>out.push({type:'u',label:u.t,c:u.c||'v'}));
  return out;
}

