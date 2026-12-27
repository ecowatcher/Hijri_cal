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
  return{lead:g1.getUTCDay(),days};
}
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
  if(h.m===10&&h.d===1)return{key:'fitr',title:'🎉 عيد الفطر غدًا',body:'غدًا عيد الفطر حسب تقويم أم القرى. عساكم من عواده.'};
  if(h.m===12&&h.d===9)return{key:'arafah',title:'🤲 يوم عرفة غدًا',body:'غدًا يوم عرفة، ويُستحب صيامه لغير الحاج.'};
  if(h.m===12&&h.d===10)return{key:'adha',title:'🐑 عيد الأضحى غدًا',body:'غدًا عيد الأضحى حسب تقويم أم القرى. عساكم من عواده.'};
  if(h.m===1&&h.d===9)return{key:'tasua',title:'📿 تاسوعاء غدًا',body:'غدًا تاسوعاء وبعده عاشوراء، ويُستحب صيامهما.'};
  if(h.m===1&&h.d===10)return{key:'ashura',title:'📿 عاشوراء غدًا',body:'غدًا يوم عاشوراء، ويُستحب صيامه.'};
  if(h.d===13&&h.m!==9&&h.m!==12)return{key:'white',title:'🌕 الأيام البيض تبدأ غدًا',body:'الأيام البيض: ١٣ و١٤ و١٥ '+M[h.m-1]+'.'};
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
