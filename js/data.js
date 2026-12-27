/* data.js: storage, settings and calendar events/holidays. — part of التقويم الهجري. Loaded as a classic script; shares globals with the other files. */
"use strict";
/* ---------- startup safety net ----------
   If anything throws before app.js has finished starting (a missing element, a half-updated download, an engine
   without the Umm al-Qura calendar), show a recovery card instead of a blank screen. It never touches the user's
   data (localStorage); a second «إعادة التحميل» also drops this site's offline copy so every file comes fresh. */
(function(){
  if(typeof window==='undefined'||typeof document==='undefined'||!document.createElement)return;
  window.__bootOK=false;
  let card=null;
  function el(tag,css,text){const e=document.createElement(tag);e.style.cssText=css;if(text!=null)e.textContent=text;return e;}
  // opts.notice: a dismissible message (the app keeps running) instead of the failure card
  function showRecovery(err,opts){
    opts=opts||{};
    if(!opts.notice)window.__bootFailed=true;
    if(card&&!opts.notice)return;
    if(!document.body){document.addEventListener('DOMContentLoaded',()=>showRecovery(err,opts));return;}
    if(card)card.remove();
    card=el('div','position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(11,31,58,.6);direction:rtl;font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;');
    card.setAttribute('role','alertdialog');card.id='recoveryCard';
    const box=el('div','background:#fff;color:#0b1f3a;border-radius:20px;max-width:420px;width:100%;padding:22px 20px;box-shadow:0 12px 40px rgba(0,0,0,.35);text-align:right;line-height:1.75;');
    box.appendChild(el('div','font-size:19px;font-weight:800;margin-bottom:8px;',opts.title||'تعذّر تشغيل التطبيق بالكامل'));
    box.appendChild(el('div','font-size:15px;margin-bottom:6px;',opts.body||'بياناتك (المناسبات والإجازات والملاحظات والإعدادات) محفوظة على جهازك ولم يُحذف منها شيء.'));
    if(!opts.notice)box.appendChild(el('div','font-size:15px;color:#4a5b70;margin-bottom:14px;','غالبًا السبب تحديث لم يكتمل تنزيله. أعد التحميل وأنت متصل بالإنترنت.'));
    const btn=el('button','width:100%;min-height:48px;border:0;border-radius:14px;background:#0a71ba;color:#fff;font:inherit;font-size:16px;font-weight:700;cursor:pointer;',opts.notice?'متابعة':'إعادة التحميل');
    btn.addEventListener('click',async function(){
      if(opts.notice){card.remove();card=null;return;}
      btn.disabled=true;btn.textContent='جاري إعادة التحميل…';
      let tries=0;try{tries=Number(sessionStorage.getItem('recoverTries'))||0;sessionStorage.setItem('recoverTries',String(tries+1));}catch(e){}
      if(tries>=1){
        try{const dir=location.pathname.replace(/[^/]*$/,'');const keys=await caches.keys();
          await Promise.all(keys.filter(k=>k.indexOf('taqweemi:'+dir)===0||/^hijri-v/.test(k)).map(k=>caches.delete(k)));}catch(e){}
        try{const r=navigator.serviceWorker&&await navigator.serviceWorker.getRegistration();if(r)await r.update();}catch(e){}
      }
      location.reload();
    });
    box.appendChild(btn);
    const msg=err&&(err.message||String(err));
    if(msg&&!opts.notice)box.appendChild(el('div','font-size:12px;color:#8a97a8;margin-top:10px;direction:ltr;text-align:left;word-break:break-word;',msg.slice(0,200)));
    card.appendChild(box);document.body.appendChild(card);
  }
  window.__showRecovery=showRecovery;
  window.addEventListener('error',function(e){if(!window.__bootOK)showRecovery(e&&(e.error||e.message));});
})();

/* ---------- storage (safe): set() returns false when the browser refuses (full or blocked) and calls store.onFail ---------- */
const store={get(k,d){try{const v=localStorage.getItem(k);return v===null?d:JSON.parse(v);}catch(e){return d;}},
  set(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true;}catch(e){try{if(typeof store.onFail==='function')store.onFail(k,e);}catch(_){}return false;}},
  onFail:null};

const ICON_YEAR='<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/></svg>',ICON_MONTH='<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 5v-2M15 5v-2"/></svg>';
/* ---------- settings ---------- */
const S={theme:store.get('theme','auto'),fest:store.get('fest',true),pay:store.get('pay',true),nat:store.get('nat',true),greg:store.get('greg',true),school:store.get('school',true),salaryDay:store.get('salaryDay',25),salaryShift:store.get('salaryShift',true),reminder:store.get('reminder','d1'),
  prOn:store.get('prOn',true),prCity:store.get('prCity','abha'),prLat:store.get('prLat',18.2164),prLng:store.get('prLng',42.5053),prMethod:store.get('prMethod','umalqura'),prAsr:store.get('prAsr','standard'),firstAdhanMin:store.get('firstAdhanMin',30),preAdhanMin:store.get('preAdhanMin',0),prSound:store.get('prSound','adhan'),prDays:store.get('prDays',true)};
/* keep only values the app understands; anything else uses its default in memory (storage itself is not rewritten) */
(function(){
  const D={theme:'auto',fest:true,pay:true,nat:true,greg:true,school:true,salaryDay:25,salaryShift:true,reminder:'d1',
    prOn:true,prCity:'abha',prLat:18.2164,prLng:42.5053,prMethod:'umalqura',prAsr:'standard',firstAdhanMin:30,preAdhanMin:0,prSound:'adhan',prDays:true};
  const oneOf=(k,list)=>{if(list.indexOf(S[k])<0)S[k]=D[k];};
  const num=(k,lo,hi,int)=>{const v=S[k];if(typeof v!=='number'||!isFinite(v)||v<lo||v>hi||(int&&v!==Math.round(v)))S[k]=D[k];};
  oneOf('theme',['auto','light','dark']);
  ['fest','pay','nat','greg','school','salaryShift','prOn','prDays'].forEach(k=>{if(typeof S[k]!=='boolean')S[k]=D[k];});
  num('salaryDay',1,28,true);
  oneOf('reminder',['none','morning','d1','d2','d3']);
  if(typeof S.prCity!=='string'||!S.prCity)S.prCity=D.prCity;
  num('prLat',-90,90);num('prLng',-180,180);
  if(typeof S.prMethod!=='string'||!Object.prototype.hasOwnProperty.call(Pray.METHODS,S.prMethod))S.prMethod=D.prMethod;
  oneOf('prAsr',['standard','hanafi']);
  num('firstAdhanMin',1,180);num('preAdhanMin',0,120);
  oneOf('prSound',['adhan','tone','silent']);
})();
/* the prayer helpers app.js and notify.js call by these names, bound to the live settings (pure versions in core.js) */
function prayCoords(){return prayCoordsOf(S);}
function tzFor(y,m,d){return tzOf(S,y,m,d);}
function cityNow(){return cityNowOf(S,Date.now());}
function prayerTimesFor(h,dt){return prayerTimesOf(S,h,dt);}
function nextPrayer(){return nextPrayerOf(S,Date.now());}
/* ---------- user data, read defensively ----------
   An entry the app can't read is hidden from the UI but kept aside and written back untouched on the next save,
   so nothing a user stored is ever dropped by this version. Formats: userEvents [{d:'Y-M-D',t,c}],
   userLeaves [{s:'YYYY-MM-DD',e:'YYYY-MM-DD',t,c}], dayNotes {'Y-M-D':'text'}. */
const keptAside={userEvents:[],userLeaves:[],dayNotes:{}};
const isPlainObj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const DATE_PARTS=/^\d{1,4}-\d{1,2}-\d{1,2}$/;
function validUserEvent(x){return isPlainObj(x)&&typeof x.d==='string'&&DATE_PARTS.test(x.d);}
function validUserLeave(x){return isPlainObj(x)&&typeof x.s==='string'&&typeof x.e==='string'&&DATE_PARTS.test(x.s)&&DATE_PARTS.test(x.e);}
function readUserList(key,valid){
  const v=store.get(key,[]),good=[];keptAside[key]=[];
  if(!Array.isArray(v))return good;
  v.forEach(x=>{if(valid(x))good.push(x);else keptAside[key].push(x);});
  return good;
}
function readDayNotes(){
  const v=store.get('dayNotes',{}),good={};keptAside.dayNotes={};
  if(!isPlainObj(v))return good;
  Object.keys(v).forEach(k=>{if(typeof v[k]==='string')good[k]=v[k];else keptAside.dayNotes[k]=v[k];});
  return good;
}
function saveUserList(key,list){return store.set(key,list.concat(keptAside[key]||[]));}
function saveDayNotes(notes){return store.set('dayNotes',Object.assign({},keptAside.dayNotes,notes));}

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

