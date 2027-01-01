/* core.js: pure calculations (prayer times, Umm al-Qura conversion, digits). No DOM, no storage. — part of التقويم الهجري. Loaded as a classic script; shares globals with the other files. */
"use strict";
/* ---------- prayer times (offline astronomical engine, Umm al-Qura defaults) ---------- */
const Pray=(function(){
  const dtr=d=>d*Math.PI/180,rtd=r=>r*180/Math.PI;
  const sin=d=>Math.sin(dtr(d)),cos=d=>Math.cos(dtr(d)),tan=d=>Math.tan(dtr(d));
  const arcsin=x=>rtd(Math.asin(x)),arccos=x=>rtd(Math.acos(x)),arccot=x=>rtd(Math.atan(1/x)),arctan2=(y,x)=>rtd(Math.atan2(y,x));
  const fix=(a,b)=>{a=a-b*Math.floor(a/b);return a<0?a+b:a;};
  const fixAngle=a=>fix(a,360),fixHour=h=>fix(h,24);
  function julian(y,m,d){if(m<=2){y-=1;m+=12;}const A=Math.floor(y/100),B=2-A+Math.floor(A/4);return Math.floor(365.25*(y+4716))+Math.floor(30.6001*(m+1))+d+B-1524.5;}
  function sunPos(jd){const D=jd-2451545.0;const g=fixAngle(357.529+0.98560028*D);const q=fixAngle(280.459+0.98564736*D);
    const L=fixAngle(q+1.915*sin(g)+0.020*sin(2*g));const e=23.439-0.00000036*D;
    const decl=arcsin(sin(e)*sin(L));let RA=arctan2(cos(e)*sin(L),cos(L))/15;RA=fixHour(RA);return[decl,q/15-RA];}
  const CITIES={
    abha:{n:'أبها',lat:18.2164,lng:42.5053},khamis:{n:'خميس مشيط',lat:18.3000,lng:42.7300},
    bisha:{n:'بيشة',lat:19.9764,lng:42.6008},najran:{n:'نجران',lat:17.4924,lng:44.1277},
    jazan:{n:'جازان',lat:16.8892,lng:42.5611},baha:{n:'الباحة',lat:20.0129,lng:41.4677},
    makkah:{n:'مكة المكرمة',lat:21.4225,lng:39.8262},madinah:{n:'المدينة المنورة',lat:24.4709,lng:39.6112},
    riyadh:{n:'الرياض',lat:24.7136,lng:46.6753},jeddah:{n:'جدة',lat:21.5429,lng:39.1728},
    taif:{n:'الطائف',lat:21.2854,lng:40.4198},dammam:{n:'الدمام',lat:26.4207,lng:50.0888},
    tabuk:{n:'تبوك',lat:28.3838,lng:36.5550},buraydah:{n:'بريدة',lat:26.3260,lng:43.9750},hail:{n:'حائل',lat:27.5114,lng:41.7208}
  };
  const CITY_ORDER=['abha','khamis','bisha','najran','jazan','baha','makkah','madinah','riyadh','jeddah','taif','dammam','tabuk','buraydah','hail'];
  const METHODS={
    umalqura:{n:'أم القرى',fajr:18.5,ishaMin:90},
    mwl:{n:'رابطة العالم الإسلامي',fajr:18,isha:17},
    egypt:{n:'الهيئة المصرية',fajr:19.5,isha:17.5},
    karachi:{n:'كراتشي',fajr:18,isha:18},
    isna:{n:'أمريكا الشمالية (ISNA)',fajr:15,isha:15}
  };
  const METHOD_ORDER=['umalqura','mwl','egypt','karachi','isna'];
  function times(y,m,d,lat,lng,tz,methodKey,asrKey,isRamadan){
    const M=METHODS[methodKey]||METHODS.umalqura;
    const asrFactor=(asrKey==='hanafi')?2:1;
    const jdate=julian(y,m,d)-lng/(15*24);
    const dec=t=>sunPos(jdate+t/24)[0];
    const eqt=t=>sunPos(jdate+t/24)[1];
    const midDay=t=>fixHour(12-eqt(t));
    const sunAngle=(ang,t,dir)=>{const D=dec(t);const N=midDay(t);
      const A=(-sin(ang)-sin(D)*sin(lat))/(cos(D)*cos(lat));return N+(dir==='ccw'?-1:1)*(1/15)*arccos(A);};
    const asrT=(f,t)=>{const D=dec(t);return sunAngle(-arccot(f+tan(Math.abs(lat-D))),t,'cw');};
    let fajr,sunrise,dhuhr,asr,sunset;
    let t={fajr:5/24,sunrise:6/24,dhuhr:12/24,asr:13/24,sunset:18/24};
    for(let i=0;i<3;i++){
      fajr=sunAngle(M.fajr,t.fajr,'ccw');sunrise=sunAngle(0.833,t.sunrise,'ccw');
      dhuhr=midDay(t.dhuhr);asr=asrT(asrFactor,t.asr);sunset=sunAngle(0.833,t.sunset,'cw');
      t={fajr:fajr/24,sunrise:sunrise/24,dhuhr:dhuhr/24,asr:asr/24,sunset:sunset/24};
    }
    let maghrib=sunset;
    let isha=(M.ishaMin!=null)?maghrib+(isRamadan?120:M.ishaMin)/60:sunAngle(M.isha,sunset/24,'cw');
    const adj=h=>fixHour(h+tz-lng/15);
    const o={fajr,sunrise,dhuhr,asr,maghrib,isha};for(const k in o)o[k]=adj(o[k]);
    if(isNaN(o.fajr))o.fajr=fixHour(o.sunrise-1.5);   // high-latitude guard (never triggers in KSA)
    if(isNaN(o.isha))o.isha=fixHour(o.maghrib+1.5);
    /* Only where the lines above still fail (none of this can happen in Saudi Arabia; tests/snapshot.test.js proves
       the preset cities are bit-identical): */
    // polar day or night, no sunrise/sunset at all: borrow the missing times from the nearest latitude that has them (±65°)
    if(Math.abs(lat)>65&&(isNaN(o.sunrise)||isNaN(o.maghrib))){
      const n=times(y,m,d,lat>0?65:-65,lng,tz,methodKey,asrKey,isRamadan);
      for(const k in o)if(isNaN(o[k]))o[k]=n[k];
    }
    // fixHour wraps times across midnight; keep each on its own prayer day (fajr may be <0 = the evening before,
    // maghrib/isha may be ≥24 = after midnight) so alarms, the countdown and exports land on the right date
    if(o.sunrise>o.dhuhr)o.sunrise-=24;
    if(o.fajr>o.sunrise)o.fajr-=24;
    if(o.asr<o.dhuhr)o.asr+=24;
    if(o.maghrib<o.asr)o.maghrib+=24;
    if(o.isha<o.maghrib)o.isha+=24;
    return o;
  }
  return {times,CITIES,CITY_ORDER,METHODS,METHOD_ORDER};
})();

/* ---------- Umm al-Qura conversion via Intl ---------- */
const fmtH=new Intl.DateTimeFormat('en-US-u-ca-islamic-umalqura',{day:'numeric',month:'numeric',year:'numeric',timeZone:'UTC'});
function gregToHijri(dt){const p=Object.fromEntries(fmtH.formatToParts(dt).map(x=>[x.type,x.value]));return{d:+p.day,m:+p.month,y:+p.year};}
const HMONTHS=['محرم','صفر','ربيع الأول','ربيع الآخر','جمادى الأولى','جمادى الآخرة','رجب','شعبان','رمضان','شوال','ذو القعدة','ذو الحجة'];
const GMONTHS=['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const WDAYS=['الأحد','الإثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
const WSHORT=['أحد','إثنين','ثلاثاء','أربعاء','خميس','جمعة','سبت'];

function dayUTC(y,m,d){return new Date(Date.UTC(y,m,d));}
/* find gregorian Date for the 1st day of a given hijri month/year (anchor + fine search) */
const ANCHOR=Date.UTC(2026,5,16); // 1 Muharram 1448 = 16 Jun 2026 (Umm al-Qura)
function firstGregOfHijri(hy,hm){
  const est=ANCHOR+Math.round(((hy-1448)*12+(hm-1))*29.530589)*86400000;
  for(let off=-25;off<=25;off++){const dt=new Date(est+off*86400000);const h=gregToHijri(dt);
    if(h.y===hy&&h.m===hm&&h.d===1)return dt;}
  for(let off=-50;off<=50;off++){const dt=new Date(est+off*86400000);const h=gregToHijri(dt);
    if(h.y===hy&&h.m===hm&&h.d===1)return dt;}
  return new Date(est);
}
function buildMonth(hy,hm){
  const g1=firstGregOfHijri(hy,hm);
  const days=[];let dt=new Date(g1.getTime());
  for(let i=0;i<31;i++){const h=gregToHijri(dt);if(h.y!==hy||h.m!==hm)break;
    days.push({hd:h.d,greg:new Date(dt.getTime())});dt=new Date(dt.getTime()+86400000);}
  if(!days.length)for(let i=0;i<29;i++)days.push({hd:i+1,greg:new Date(g1.getTime()+i*86400000)});   // no calendar data: approximate rather than crash
  return{lead:g1.getUTCDay(),days};
}
/* the Umm al-Qura calendar comes from the engine's Intl data; an engine without it silently falls back to the
   Gregorian calendar, so check once against a known date (app.js warns the user when this is false) */
const HIJRI_OK=(function(){try{if(fmtH.resolvedOptions().calendar!=='islamic-umalqura')return false;
  const h=gregToHijri(dayUTC(2026,5,16));return h.y===1448&&h.m===1&&h.d===1;}catch(e){return false;}})();
function buildGregMonth(gy,gm0){
  const first=dayUTC(gy,gm0,1);
  const days=[];let dt=new Date(first.getTime());
  while(dt.getUTCMonth()===gm0){days.push(new Date(dt.getTime()));dt=new Date(dt.getTime()+86400000);}
  return{lead:first.getUTCDay(),days};
}


function arNum(n){return String(n).replace(/[0-9]/g,d=>'٠١٢٣٤٥٦٧٨٩'[d]);}

/* ---------- Qibla (great-circle bearing and distance to the Kaaba) ---------- */
const KAABA={lat:21.422487,lng:39.826206};
function qiblaBearing(lat,lng){
  const r=Math.PI/180,f1=lat*r,f2=KAABA.lat*r,dl=(KAABA.lng-lng)*r;
  const y=Math.sin(dl)*Math.cos(f2),x=Math.cos(f1)*Math.sin(f2)-Math.sin(f1)*Math.cos(f2)*Math.cos(dl);
  return (Math.atan2(y,x)/r+360)%360;            // degrees clockwise from true north
}
function kaabaDistanceKm(lat,lng){
  const r=Math.PI/180,dLat=(KAABA.lat-lat)*r,dLng=(KAABA.lng-lng)*r;
  const a=Math.sin(dLat/2)**2+Math.cos(lat*r)*Math.cos(KAABA.lat*r)*Math.sin(dLng/2)**2;
  return 6371*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a));
}

/* ---------- days worth a reminder (Umm al-Qura dates); returns the reminder text for the evening before, or null ---------- */
function specialDayNotice(h){
  const M=['محرم','صفر','ربيع الأول','ربيع الآخر','جمادى الأولى','جمادى الآخرة','رجب','شعبان','رمضان','شوال','ذو القعدة','ذو الحجة'];
  if(h.m===9&&h.d===1)return{key:'ramadan',title:'🌙 رمضان غدًا',body:'غدًا أول أيام رمضان حسب تقويم أم القرى. تقبّل الله صيامك.'};
  if(h.m===10&&h.d===1)return{key:'fitr',title:'عيد الفطر غدًا',body:'غدًا عيد الفطر حسب تقويم أم القرى. عساكم من عواده.'};
  if(h.m===12&&h.d===9)return{key:'arafah',title:'يوم عرفة غدًا',body:'غدًا يوم عرفة، ويُستحب صيامه لغير الحاج.'};
  if(h.m===12&&h.d===10)return{key:'adha',title:'عيد الأضحى غدًا',body:'غدًا عيد الأضحى حسب تقويم أم القرى. عساكم من عواده.'};
  if(h.m===1&&h.d===9)return{key:'tasua',title:'تاسوعاء غدًا',body:'غدًا تاسوعاء وبعده عاشوراء، ويُستحب صيامهما.'};
  if(h.m===1&&h.d===10)return{key:'ashura',title:'عاشوراء غدًا',body:'غدًا يوم عاشوراء، ويُستحب صيامه.'};
  if(h.d===13&&h.m!==9&&h.m!==12)return{key:'white',title:'الأيام البيض تبدأ غدًا',body:'الأيام البيض: ١٣ و١٤ و١٥ '+M[h.m-1]+'.'};
  return null;
}

/* ---------- prayer helpers with explicit settings (pure). data.js binds them to the live settings S under the
   historic global names prayCoords / tzFor / cityNow / prayerTimesFor / nextPrayer, which app.js and notify.js call. ---------- */
const PR_ROWS=[['الفجر','fajr'],['الشروق','sunrise'],['الظهر','dhuhr'],['العصر','asr'],['المغرب','maghrib'],['العشاء','isha']];
function fmtPray(h){if(h==null||isNaN(h))return '—';h=((h%24)+24)%24;let mm=Math.round(h*60);let H=Math.floor(mm/60)%24;let M=mm%60;const am=H<12;let h12=H%12;if(h12===0)h12=12;return arNum(h12)+':'+arNum(String(M).padStart(2,'0'))+' '+(am?'ص':'م');}
function prayCoordsOf(s){if(s.prCity==='gps')return{lat:s.prLat,lng:s.prLng,n:'موقعي'};if(s.prCity==='custom')return{lat:s.prLat,lng:s.prLng,n:'إحداثيات مخصّصة'};const c=Pray.CITIES[s.prCity]||Pray.CITIES.abha;return{lat:c.lat,lng:c.lng,n:c.n};}
/* Saudi preset cities are always UTC+3 (no DST), even if the phone's time zone differs (e.g. while travelling).
   GPS / custom coordinates follow the device time zone. */
function tzOf(s,y,m,d){if(s.prCity!=='gps'&&s.prCity!=='custom')return 3;return -(new Date(y,m,d,12,0,0)).getTimezoneOffset()/60;}
function cityNowOf(s,nowMs){const n=new Date(nowMs);return new Date(nowMs+tzOf(s,n.getFullYear(),n.getMonth(),n.getDate())*3600000);} // read with getUTC*
function prayerTimesOf(s,h,dt){const y=dt.getUTCFullYear(),m=dt.getUTCMonth(),d=dt.getUTCDate();const c=prayCoordsOf(s);return Pray.times(y,m+1,d,c.lat,c.lng,tzOf(s,y,m,d),s.prMethod,s.prAsr,h.m===9);}
function nextPrayerOf(s,nowMs){const cn=cityNowOf(s,nowMs);const y=cn.getUTCFullYear(),m=cn.getUTCMonth(),d=cn.getUTCDate();
  const dt0=dayUTC(y,m,d);const t=prayerTimesOf(s,gregToHijri(dt0),dt0);
  const nowH=cn.getUTCHours()+cn.getUTCMinutes()/60+cn.getUTCSeconds()/3600;
  for(const [nm,k] of PR_ROWS){if(t[k]>nowH)return{key:k,name:nm,mins:Math.round((t[k]-nowH)*60)};}
  const dt2=new Date(dt0.getTime()+86400000);const t2=prayerTimesOf(s,gregToHijri(dt2),dt2);
  return{key:'fajr',name:'الفجر',mins:Math.round((24-nowH+t2.fajr)*60),tomorrow:true};
}

/* ---------- adhan plan: every notification the app schedules, as plain data (pure; notify.js hands it to the
   native plugin). The whole plan is built and checked before anything already scheduled is touched.
   Stable ids: a prayer keeps its id across reschedules, so an id never means a different prayer.
   Ranges: adhan 1000–1399 · pre-adhan 2000–2399 · special days 3000–3199 · renewal 3900
   (versions up to 4.x used 1–260; notify.js cancels every pending id before scheduling, whatever its range). ---------- */
const PLAN_DAYS=30, PLAN_CAP=400, PLAN_LEAD_MS=2000;   // Android refuses more than 500 alarms per app; stay well under
function adhanInstant(dtU,hoursDec,tz){return new Date(dtU.getTime()+Math.round((hoursDec-tz)*60)*60000);} // city day (UTC midnight) + city hours → instant
function buildAdhanPlan(s,nowMs,opts){
  opts=opts||{};
  const DAYS=opts.days||PLAN_DAYS,CAP=opts.cap||PLAN_CAP,soon=nowMs+PLAN_LEAD_MS;
  const plan={events:[],adhan:[],pre:[],days:[],renew:null,list:[]};
  if(!s||!s.prOn)return plan;
  const c=prayCoordsOf(s),cn=cityNowOf(s,nowMs);
  const day0=dayUTC(cn.getUTCFullYear(),cn.getUTCMonth(),cn.getUTCDate());
  const tzAt=dt=>tzOf(s,dt.getUTCFullYear(),dt.getUTCMonth(),dt.getUTCDate());
  const eday=dt=>Math.round(dt.getTime()/86400000);
  const off=(s.firstAdhanMin||30)/60;
  for(let i=0;i<DAYS;i++){
    const dtU=new Date(day0.getTime()+i*86400000),tz=tzAt(dtU);
    const h=gregToHijri(dtU),t=prayerTimesOf(s,h,dtU),fri=dtU.getUTCDay()===5;
    const rows=[[t.fajr,'الفجر','fajr',0]];
    if(fri)rows.push([t.dhuhr-off,'الأذان الأول · الجمعة','first',1],[t.dhuhr,'الجمعة · الخطبة','dhuhr',2]);
    else rows.push([t.dhuhr,'الظهر','dhuhr',2]);
    rows.push([t.asr,'العصر','asr',3],[t.maghrib,'المغرب','maghrib',4],[t.isha,'العشاء','isha',5]);
    for(const r of rows){const at=adhanInstant(dtU,r[0],tz);
      if(!isFinite(at.getTime()))continue;     // a time that can't be computed (polar day/night) gets no alarm, never a bogus one
      plan.events.push({at,name:r[1],key:r[2],slot:r[3],eday:eday(dtU),city:c.n,h,dtU,tz});}
  }
  plan.events.sort((a,b)=>a.at-b.at);
  // anything due after the next 2 s is (re)scheduled, so opening the app just before an adhan never drops it
  for(const x of plan.events){if(x.at.getTime()<=soon)continue;
    plan.adhan.push({id:1000+(x.eday%40)*10+x.slot,at:x.at,kind:'adhan',key:x.key,title:x.name,body:'حان الآن وقت '+x.name+' — '+x.city});}
  const pre=Number(s.preAdhanMin)||0;
  if(pre>0)for(const x of plan.events){if(x.key==='first')continue;
    const at=new Date(x.at.getTime()-pre*60000);if(at.getTime()<=soon)continue;
    plan.pre.push({id:2000+(x.eday%40)*10+x.slot,at,kind:'pre',key:x.key,title:x.name+' بعد '+arNum(pre)+(pre<=10?' دقائق':' دقيقة'),body:'استعد للصلاة — '+x.city});}
  if(s.prDays)for(let i=1,k=0;i<=120&&k<20;i++){           // special days: 8 PM city time the evening before
    const dtU=new Date(day0.getTime()+i*86400000),sd=specialDayNotice(gregToHijri(dtU));if(!sd)continue;
    const prev=new Date(dtU.getTime()-86400000),at=adhanInstant(prev,20,tzAt(prev));
    if(at.getTime()<=soon)continue;
    plan.days.push({id:3000+eday(dtU)%200,at,kind:'days',key:sd.key,title:sd.title,body:sd.body});k++;}
  if(plan.adhan.length){                                      // last day of the window, 9 AM: ask the user to open the app
    const last=new Date(day0.getTime()+(DAYS-1)*86400000),at=adhanInstant(last,9,tzAt(last));
    if(at.getTime()>soon)plan.renew={id:3900,at,kind:'renew',key:'renew',title:'جدّد مواعيد الأذان',body:'مواعيد الأذان المجدولة تنتهي بعد اليوم. افتح تقويمي لتجديدها.'};}
  // cap: the adhan comes first, then the renewal notice, special days, and pre-adhan reminders last
  if(plan.adhan.length>CAP-1)plan.adhan.length=Math.max(0,CAP-1);
  let room=CAP-plan.adhan.length-(plan.renew?1:0);
  plan.days=plan.days.slice(0,Math.max(0,room));room-=plan.days.length;
  plan.pre=plan.pre.slice(0,Math.max(0,room));
  plan.list=plan.adhan.concat(plan.pre,plan.days,plan.renew?[plan.renew]:[]);
  const seen=new Set();
  for(const n of plan.list){
    if(seen.has(n.id))throw new Error('duplicate notification id '+n.id);
    if(!(n.at instanceof Date)||!isFinite(n.at.getTime())||n.at.getTime()<=soon)throw new Error('bad time for id '+n.id);
    seen.add(n.id);}
  return plan;
}

/* ---------- iCalendar export (RFC 5545): CRLF, DTSTAMP, lines folded at 75 octets, stable UIDs ---------- */
function icsPad(n){return String(n).padStart(2,'0');}
function icsDate(dt){return dt.getUTCFullYear()+icsPad(dt.getUTCMonth()+1)+icsPad(dt.getUTCDate());}
function icsUTC(ms){const d=new Date(ms);return icsDate(d)+'T'+icsPad(d.getUTCHours())+icsPad(d.getUTCMinutes())+icsPad(d.getUTCSeconds())+'Z';}
function icsEsc(t){return String(t).replace(/[\\;,]/g,m=>'\\'+m).replace(/\r\n|\r|\n/g,'\\n');}
function icsHash(s){let h=5381;for(let i=0;i<s.length;i++)h=((h*33)^s.charCodeAt(i))>>>0;return h.toString(36);}
function icsFold(line){                        // ≤75 octets per line; never splits a UTF-8 character
  let out='',len=0;
  for(const ch of line){const cp=ch.codePointAt(0),b=cp<0x80?1:cp<0x800?2:cp<0x10000?3:4;
    if(len+b>75){out+='\r\n ';len=1;}
    out+=ch;len+=b;}
  return out;
}
function icsJoin(lines){return lines.map(icsFold).join('\r\n')+'\r\n';}
/* all-day events: [{greg:Date(UTC day), end?:Date(UTC day, inclusive), summary, desc?}]; opts {trigger, nowMs} */
function icsCalendar(events,opts){
  opts=opts||{};const stamp=icsUTC(opts.nowMs||Date.now()),trig=opts.trigger||null,used={};
  const L=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Taqweemi//AR//','CALSCALE:GREGORIAN'];
  events.forEach(e=>{const d=icsDate(e.greg),nx=new Date((e.end||e.greg).getTime()+86400000);
    let uid=d+'-'+icsHash(String(e.summary)+'|'+(e.end?icsDate(e.end):''));     // same event → same UID on every export
    used[uid]=(used[uid]||0)+1;if(used[uid]>1)uid+='-'+used[uid];
    L.push('BEGIN:VEVENT','UID:'+uid+'@hijrical','DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+d,'DTEND;VALUE=DATE:'+icsDate(nx),'SUMMARY:'+icsEsc(e.summary));
    if(e.desc)L.push('DESCRIPTION:'+icsEsc(e.desc));
    if(trig)L.push('BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+icsEsc(e.summary),'TRIGGER:'+trig,'END:VALARM');
    L.push('TRANSP:TRANSPARENT','END:VEVENT');});
  L.push('END:VCALENDAR');
  return icsJoin(L);
}
/* prayer times as timed events in UTC (…Z), the same instants the adhan alarms use, so they are right in any phone time zone */
function icsPrayerCalendar(s,startDt,days,nowMs){
  const stamp=icsUTC(nowMs||Date.now()),off=(s.firstAdhanMin||30)/60;
  const L=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Taqweemi//Prayer//AR//','CALSCALE:GREGORIAN','X-WR-CALNAME:'+icsEsc('أوقات الصلاة')];
  for(let i=0;i<days;i++){
    const dt=new Date(startDt.getTime()+i*86400000),tz=tzOf(s,dt.getUTCFullYear(),dt.getUTCMonth(),dt.getUTCDate());
    const t=prayerTimesOf(s,gregToHijri(dt),dt),rows=[[t.fajr,'الفجر']];
    if(dt.getUTCDay()===5)rows.push([t.dhuhr-off,'الأذان الأول · الجمعة'],[t.dhuhr,'الجمعة · الخطبة']);   // Friday: first adhan + khutbah
    else rows.push([t.dhuhr,'الظهر']);
    rows.push([t.asr,'العصر'],[t.maghrib,'المغرب'],[t.isha,'العشاء']);
    rows.forEach((r,idx)=>{const at=adhanInstant(dt,r[0],tz).getTime();if(!isFinite(at))return;
      L.push('BEGIN:VEVENT','UID:'+icsDate(dt)+'-'+idx+'-pr@hijrical','DTSTAMP:'+stamp,'DTSTART:'+icsUTC(at),'DTEND:'+icsUTC(at+5*60000),
        'SUMMARY:'+icsEsc(r[1]),'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+icsEsc(r[1]),'TRIGGER:PT0S','END:VALARM','TRANSP:TRANSPARENT','END:VEVENT');});
  }
  L.push('END:VCALENDAR');
  return icsJoin(L);
}

/* ---------- APK update check (pure helpers for notify.js) ---------- */
const APK_URL_OK=/^https:\/\/github\.com\/ecowatcher\/Taqweemi\/releases\/download\/[^/]+\/[^/]+\.apk$/;   // the only place an update may come from
function parseReleaseBuild(tag){const m=/^v[\d.]*?\.(\d+)$/.exec(String(tag||''));return m?parseInt(m[1],10):null;}   // 'v5.0.123' → 123
// 'https://github.com/ecowatcher/Taqweemi/releases/tag/v5.1.43' → 'v5.1.43' (where releases/latest redirects; this repo only)
function tagFromReleaseUrl(u){const m=/^https:\/\/github\.com\/ecowatcher\/Taqweemi\/releases\/tag\/(v[\d.]+)\/?$/.exec(String(u||''));return m?m[1]:null;}
function pickApkAsset(assets){
  const a=(Array.isArray(assets)?assets:[]).filter(x=>x&&/\.apk$/i.test(String(x.name||''))&&APK_URL_OK.test(String(x.browser_download_url||'')))[0];
  return a?a.browser_download_url:null;
}
