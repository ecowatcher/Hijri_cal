/* app.js: UI — state, rendering, sheets, prayer card, export, update prompt. — part of التقويم الهجري. Loaded as a classic script; shares globals with the other files. */
"use strict";
/* prayer helpers (PR_ROWS, fmtPray, prayCoords, tzFor, cityNow, prayerTimesFor, nextPrayer) live in core.js and data.js */
function prayCountdown(mins){return mins>=60?('بعد '+arNum(Math.floor(mins/60))+':'+arNum(String(mins%60).padStart(2,'0'))):('بعد '+arNum(mins)+' دقيقة');}
/* Theme: the one place the resolved theme is known. 'auto' follows the system and updates live. */
const darkMQ=window.matchMedia?window.matchMedia('(prefers-color-scheme: dark)'):null;
function resolvedTheme(){return (S.theme==='light'||S.theme==='dark')?S.theme:((darkMQ&&darkMQ.matches)?'dark':'light');}
function applyTheme(){const h=document.documentElement;const t=resolvedTheme();h.setAttribute('data-theme',t);window.__theme=t;
  const bg=getComputedStyle(h).getPropertyValue('--bg').trim();if(bg)document.querySelectorAll('meta[name=theme-color]').forEach(m=>m.setAttribute('content',bg));
  syncBars(t,bg);}
/* Android: paint the status and navigation bars in the page background with readable icons.
   Bars exists in 5.0+ APKs only; on the web and on older APKs this does nothing. */
function cssColorToHex(c){c=(c||'').trim();if(!c)return null;if(/^#[0-9a-f]{6}$/i.test(c))return c.toUpperCase();
  try{const x=document.createElement('canvas').getContext('2d');if(!x)return null;x.fillStyle='#010203';x.fillStyle=c;
    if(x.fillStyle==='#010203'&&!/^#010203$/i.test(c))return null;x.fillRect(0,0,1,1);const d=x.getImageData(0,0,1,1).data;
    return '#'+[d[0],d[1],d[2]].map(n=>(n<16?'0':'')+n.toString(16)).join('').toUpperCase();}catch(e){return null;}}
function syncBars(t,bg){try{const C=window.Capacitor;if(!C||typeof C.isNativePlatform!=='function'||!C.isNativePlatform())return;
  const P=C.Plugins||{},dark=t==='dark',hex=cssColorToHex(bg)||(dark?'#071718':'#F5F0E6');
  if(P.SystemBars&&typeof P.SystemBars.setStyle==='function')Promise.resolve(P.SystemBars.setStyle({style:dark?'DARK':'LIGHT'})).catch(()=>{});
  if(P.Bars&&typeof P.Bars.setColors==='function')Promise.resolve(P.Bars.setColors({color:hex,dark:dark})).catch(()=>{});}catch(e){}}
if(darkMQ){const onMQ=()=>{if(S.theme==='auto')applyTheme();};if(darkMQ.addEventListener)darkMQ.addEventListener('change',onMQ);else if(darkMQ.addListener)darkMQ.addListener(onMQ);}
applyTheme();

/* ---------- platform ---------- */
/* true inside the Android app (Capacitor), which ships without sw.js and with version.json bundled. */
const IS_NATIVE=!!(window.Capacitor&&typeof window.Capacitor.isNativePlatform==='function'&&window.Capacitor.isNativePlatform());

/* ---------- state ---------- */
let today=new Date();                                   // updated in place at midnight (see the minute tick at the end)
let todayKey=today.getFullYear()+'-'+(today.getMonth()+1)+'-'+today.getDate();
let cur=gregToHijri(dayUTC(today.getFullYear(),today.getMonth(),today.getDate())); // today's hijri
let ref=store.get('ref','hijri');if(ref!=='hijri'&&ref!=='greg')ref='hijri';   // 'hijri' | 'greg'
let focal=dayUTC(today.getFullYear(),today.getMonth(),today.getDate()); // anchor day (UTC)
let selKey=null;
const cleanTxt=v=>String(v==null?'':v).replace(/[<>]/g,''); // user text is shown via innerHTML
let userEvents=readUserList('userEvents',validUserEvent).map(u=>Object.assign({},u,{t:cleanTxt(u.t)})); // [{d:'YYYY-M-D', t:'title', c:'colorKey'}]
let userLeaves=readUserList('userLeaves',validUserLeave).map(u=>Object.assign({},u,{t:cleanTxt(u.t)})); // [{s:'YYYY-MM-DD', e:'YYYY-MM-DD', t, c}]
let dayNotes=readDayNotes();     // {'YYYY-M-D': 'note text'}
store.onFail=function(){toast('تعذّر الحفظ: مساحة التخزين ممتلئة أو محجوبة');};
/* personal colours: stored keys stay the same; the hues are CSS tokens (--p-<key>, -soft, -ink) so both themes stay legible */
const MARK_COLORS={v:'var(--p-v)',b:'var(--p-b)',t:'var(--p-t)',o:'var(--p-o)',r:'var(--p-r)'};
function mkey(c){return MARK_COLORS[c]?c:'v';}
const SWATCH_NAMES={v:'بنفسجي',b:'أزرق',t:'فيروزي',o:'برتقالي',r:'أحمر',g:'أخضر'};
function mcol(c){return 'var(--p-'+mkey(c)+')';}
function mcolSoft(c){return 'var(--p-'+mkey(c)+'-soft)';}
function mcolInk(c){return 'var(--p-'+mkey(c)+'-ink)';}
/* resolve a 'var(--x)' colour for canvas drawing */
function cssColor(v){const m=/^var\((--[\w-]+)\)$/.exec(v||'');return m?(getComputedStyle(document.documentElement).getPropertyValue(m[1]).trim()||'#888'):v;}
/* seasons: colour through tokens, icon by key */
const SEASON_KEY={'الربيع':'spring','الصيف':'summer','الخريف':'autumn','الشتاء':'winter'};
function seasonKey(dt){return SEASON_KEY[seasonOf(dt.getUTCMonth(),dt.getUTCDate()).n]||'winter';}
function seasonVar(dt){return 'var(--season-'+seasonKey(dt)+')';}
function hijriToGreg(hy,hm,hd){return new Date(firstGregOfHijri(hy,hm).getTime()+(hd-1)*86400000);}
const LEAVE_COLORS={g:{dot:'var(--p-g)',soft:'var(--p-g-soft)',ink:'var(--p-g-ink)'},o:{dot:'var(--p-o)',soft:'var(--p-o-soft)',ink:'var(--p-o-ink)'},v:{dot:'var(--p-v)',soft:'var(--p-v-soft)',ink:'var(--p-v-ink)'},r:{dot:'var(--p-r)',soft:'var(--p-r-soft)',ink:'var(--p-r-ink)'}};
function lcol(c){return LEAVE_COLORS[c]||LEAVE_COLORS.g;}
function isoKey(dt){return dt.getUTCFullYear()+'-'+String(dt.getUTCMonth()+1).padStart(2,'0')+'-'+String(dt.getUTCDate()).padStart(2,'0');}
function leaveAt(dt){const iso=isoKey(dt);return userLeaves.find(L=>L.s<=iso&&iso<=L.e)||null;}
function refIsHijri(){return ref==='hijri';}
function gregDayShort(dt){return dt.getUTCDate()+' '+GMONTHS[dt.getUTCMonth()].slice(0,3);}
function hijriDayShort(h){return h.d===1?arNum(h.d)+' '+HMONTHS[h.m-1].split(' ')[0]:arNum(h.d);}

/* ---------- render ---------- */
const $=id=>document.getElementById(id);
/* icons (js/icons.js). <i data-icon="name"> placeholders in the markup are swapped for the SVG once at start-up. */
function ic(name,o){return (window.TQIcons&&window.TQIcons.svg(name,o))||'';}
function hydrateIcons(root){(root||document).querySelectorAll('i[data-icon]').forEach(el=>{const s=ic(el.dataset.icon,{size:+el.dataset.size||undefined,cls:el.className||undefined});if(s)el.outerHTML=s;});}
hydrateIcons();
/* escape user text before it goes into innerHTML or an attribute */
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function seasonIcon(dt,o){return '<span class="sico" style="color:'+seasonVar(dt)+'">'+ic('season-'+seasonKey(dt),o||{size:16})+'</span>';}
/* bind only if the element exists: a missing element must never stop the rest of the app from starting */
function on(id,evt,fn){const el=document.getElementById(id);if(el)el.addEventListener(evt,fn);return el;}
function gkey(dt){return dt.getUTCFullYear()+'-'+(dt.getUTCMonth()+1)+'-'+dt.getUTCDate();}
/* keyboard and screen readers: a day's full name (what the dots and tints only show), and the clickable rows as buttons.
   Names go in with setAttribute, so user titles need no escaping there. */
function dayLabel(h,dt,evs){const L=leaveAt(dt);
  return arNum(h.d)+' '+HMONTHS[h.m-1]+' '+arNum(h.y)+' هـ، '+WDAYS[dt.getUTCDay()]+' '+dt.getUTCDate()+' '+GMONTHS[dt.getUTCMonth()]+' '+dt.getUTCFullYear()+
    (evs.length?'، '+evs.map(e=>e.label).join('، '):'')+(L?'، إجازة: '+L.t:'')+(dayNotes[gkey(dt)]?'، فيه ملاحظة':'');}
function rowButton(row,fk,label,h,dt,dc){row.setAttribute('role','button');row.tabIndex=0;row.dataset.fk=fk;
  row.setAttribute('aria-label',label+'، '+arNum(h.d)+' '+HMONTHS[h.m-1]+'، '+WDAYS[dt.getUTCDay()]+' '+dt.getUTCDate()+' '+GMONTHS[dt.getUTCMonth()]+' '+dt.getUTCFullYear()+'، '+dc.t);}
/* segmented controls: the selected button is .on visually and aria-pressed for screen readers */
function pressSeg(box){if(box)box.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.classList.contains('on')?'true':'false'));}
/* one Enter/Space handler for every role=button that is not a real <button> (rows, year cards, SVG wheel segments) */
document.addEventListener('keydown',e=>{
  if(e.defaultPrevented||e.repeat||(e.key!=='Enter'&&e.key!==' '))return;
  const t=e.target;if(!t||!t.getAttribute||t.getAttribute('role')!=='button'||/^(BUTTON|INPUT|SELECT|TEXTAREA|A)$/.test(t.tagName))return;
  e.preventDefault();t.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}));
});

let mode='month';
let yearMode=store.get('yearMode','matrix');if(['matrix','grid','wheel','stats'].indexOf(yearMode)<0)yearMode='matrix';
function render(){ renderTodayCard(); if(mode==='year') renderYear(); else renderMonth(); }

/* nearest upcoming event (today or later), scanning up to ~400 days */
function nextEvent(){
  const base=dayUTC(today.getFullYear(),today.getMonth(),today.getDate());
  for(let i=0;i<=400;i++){
    const dt=new Date(base.getTime()+i*86400000);
    const h=gregToHijri(dt);
    const evs=eventsFor(h,dt);
    if(evs.length){
      // priority: national/religious > salary > user
      const e=evs.find(x=>x.type==='n')||evs.find(x=>x.type==='f')||evs.find(x=>x.type==='p')||evs[0];
      const color=e.type==='n'?'var(--nat)':e.type==='f'?'var(--fest)':e.type==='p'?'var(--pay)':mcol(e.c);
      return {label:e.label,greg:dt,h,color};
    }
  }
  return null;
}
/* moon phase from the Hijri day: age ≈ day − ½ (an Umm al-Qura month starts about a day after conjunction) */
function moonPhase(hd){return Math.min(.999,Math.max(0,(hd-.5)/29.53));}
function moonName(hd){return hd<=6?'هلال':hd<=8?'تربيع أول':hd<=13?'أحدب متزايد':hd<=15?'بدر':hd<=21?'أحدب متناقص':hd<=23?'تربيع أخير':'هلال متناقص';}
/* the lit part of the disc; waxing is lit on the right. Pure geometry, no image. */
function moonSVG(hd,size){
  const p=moonPhase(hd),r=40,k=(1-Math.cos(2*Math.PI*p))/2,rx=(r*Math.abs(1-2*k)).toFixed(2);
  const wax=p<.5,cres=k<.5;
  const outer=wax?1:0, term=wax?(cres?0:1):(cres?1:0);
  const lit='M0 '+(-r)+'A'+r+' '+r+' 0 0 '+outer+' 0 '+r+'A'+rx+' '+r+' 0 0 '+term+' 0 '+(-r)+'Z';
  return '<svg class="moon" viewBox="-50 -50 100 100" width="'+size+'" height="'+size+'" aria-hidden="true" focusable="false">'+
    '<circle r="'+r+'" class="moon-dark"/><path d="'+lit+'" class="moon-lit"/><circle r="'+(r+5)+'" class="moon-halo"/></svg>';
}
/* the day as the sun's path: sunrise→maghrib above the horizon (dhuhr, solar noon, sits at the top),
   fajr and isha just below it at the two ends. Time flows right→left, like the text. */
function sunPathSVG(t,nowH,np){
  const W=320,H=118,cx=160,hy=92,rx=136,ry=72,cap=.34,span=t.maghrib-t.sunrise;
  const ang=x=>{if(x<t.sunrise)return -Math.min(cap,Math.PI*(t.sunrise-x)/span);if(x>t.maghrib)return Math.PI+Math.min(cap,Math.PI*(x-t.maghrib)/span);return Math.PI*(x-t.sunrise)/span;};
  const pt=a=>[cx+rx*Math.cos(a),hy-ry*Math.sin(a)];
  const path=(a0,a1)=>{let d='';const n=Math.max(2,Math.ceil(Math.abs(a1-a0)/.06));for(let i=0;i<=n;i++){const q=pt(a0+(a1-a0)*i/n);d+=(i?'L':'M')+q[0].toFixed(1)+' '+q[1].toFixed(1);}return d;};
  const aS=ang(t.fajr),aE=ang(t.isha),aN=Math.max(aS,Math.min(aE,ang(nowH)));
  let s='<svg class="sunpath" viewBox="0 0 '+W+' '+H+'" aria-hidden="true" focusable="false">'+
    '<line class="sp-horizon" x1="10" y1="'+hy+'" x2="'+(W-10)+'" y2="'+hy+'"/>'+
    '<path class="sp-future" d="'+path(aN,aE)+'"/>'+
    (aN>aS?'<path class="sp-past" pathLength="1" d="'+path(aS,aN)+'"/>':'');
  PR_ROWS.forEach(r=>{const q=pt(ang(t[r[1]]));const past=nowH>=t[r[1]];const next=np&&!np.tomorrow&&np.key===r[1];
    s+='<circle class="sp-node'+(next?' next':past?' past':'')+'" cx="'+q[0].toFixed(1)+'" cy="'+q[1].toFixed(1)+'" r="'+(next?5.5:3.6)+'"/>';});
  const m=pt(aN),day=nowH>=t.sunrise&&nowH<=t.maghrib;
  if(day)s+='<circle class="sp-glow" cx="'+m[0].toFixed(1)+'" cy="'+m[1].toFixed(1)+'" r="13"/><circle class="sp-sun" cx="'+m[0].toFixed(1)+'" cy="'+m[1].toFixed(1)+'" r="7.5"/>';
  else s+='<g transform="translate('+m[0].toFixed(1)+' '+m[1].toFixed(1)+')"><path class="sp-moon" d="M-.33-6.99A7 7 0 1 0 6.33 2.99A6 6 0 0 1-.33-6.99Z"/></g>';
  return s+'</svg>';
}
let heroDrawn=false;
let prayLiveKey=null;   // the next prayer last spoken; the countdown itself is never announced
function renderTodayCard(){
  const card=$('todayCard');if(!card)return;
  const dt=dayUTC(today.getFullYear(),today.getMonth(),today.getDate());
  const ses=seasonOf(dt.getUTCMonth(),dt.getUTCDate());
  const gStr=WDAYS[dt.getUTCDay()]+'، '+dt.getUTCDate()+' '+GMONTHS[dt.getUTCMonth()]+' '+dt.getUTCFullYear()+' م';
  const white=cur.d>=13&&cur.d<=15;
  card.innerHTML=
    '<div class="hero-main">'+
      '<div class="hero-lock"><div class="hero-d display">'+arNum(cur.d)+'</div>'+
        '<div class="hero-my"><div class="hero-m display">'+HMONTHS[cur.m-1]+'</div><div class="hero-y">'+arNum(cur.y)+' هـ</div></div></div>'+
      '<div class="hero-moon">'+moonSVG(cur.d,64)+'<div class="hero-moon-n">'+moonName(cur.d)+'</div></div>'+
    '</div>'+
    '<div class="hero-g">'+gStr+'</div>'+
    '<div class="hero-foot"><span class="hchip">'+ic('season-'+seasonKey(dt),{size:16})+ses.n+'</span>'+
      (white?'<span class="hchip gold">'+ic('moon-full',{size:16})+'من الأيام البيض</span>':'')+'</div>';
  card.setAttribute('aria-label','اليوم '+arNum(cur.d)+' '+HMONTHS[cur.m-1]+' '+arNum(cur.y)+' هـ، '+gStr+'. افتح تفاصيل اليوم');
  card.hidden=false;
  card.onclick=()=>{focal=dayUTC(today.getFullYear(),today.getMonth(),today.getDate());selKey=gkey(focal);if(mode!=='month'){mode='month';}showTab('cal');render();openDay(cur,focal,eventsFor(cur,focal));};
  card.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();card.onclick();}};
  /* city chip in the header */
  const cc=$('cityChip');if(cc){cc.hidden=!S.prOn;const n=prayCoords().n;$('cityName').textContent=n;cc.setAttribute('aria-label','المدينة: '+n+'. تغيير من الإعدادات');}
  /* prayer card */
  const pc=$('prayCard');
  if(pc){
    if(S.prOn){
      const np=nextPrayer();const t=prayerTimesFor(cur,dt);
      const cn=cityNow();const nowH=cn.getUTCHours()+cn.getUTCMinutes()/60+cn.getUTCSeconds()/3600;
      const fri=dt.getUTCDay()===5;
      const nm=(k,n)=>(fri&&k==='dhuhr')?'الجمعة':n;
      const items=PR_ROWS.map(r=>{const on=(!np.tomorrow&&np.key===r[1]);const past=!np.tomorrow&&!on&&nowH>=t[r[1]];
        return '<div class="tp-cell'+(on?' on':past?' past':'')+'">'+ic('prayer-'+r[1],{size:20})+'<span class="tp-n">'+nm(r[1],r[0])+'</span><span class="tp-t">'+fmtPray(t[r[1]])+'</span></div>';}).join('');
      const nextT=np.tomorrow?null:t[np.key];
      const npKey=np.key+(np.tomorrow?'+1':'');
      if(prayLiveKey!==null&&prayLiveKey!==npKey)$('prayLive').textContent='الصلاة القادمة: '+nm(np.key,np.name)+(np.tomorrow?' غدًا':'')+(nextT!=null?'، '+fmtPray(nextT):'');
      prayLiveKey=npKey;
      pc.innerHTML='<div class="pc-head"><div class="pc-l"><div class="pc-name">'+nm(np.key,np.name)+(np.tomorrow?' <small>غدًا</small>':'')+'</div>'+
          '<div class="pc-sub">'+(nextT!=null?fmtPray(nextT)+' · ':'')+esc(prayCoords().n)+'</div></div>'+
          '<div class="pc-cd num" aria-live="off">'+prayCountdown(np.mins)+'</div></div>'+
        sunPathSVG(t,nowH,np)+'<div class="tp-row">'+items+'</div>'+ramadanLine();
      if(!heroDrawn){heroDrawn=true;pc.classList.add('draw');}else pc.classList.remove('draw');
      pc.hidden=false;
    }else{pc.hidden=true;prayLiveKey=null;}
  }
  const pp=$('prayPrompt');if(pp)pp.hidden=!!S.prOn;
  renderUpcoming();
}

function setChrome(year){
  if(year){const yrNow=refIsHijri()?gregToHijri(focal).y===cur.y:focal.getUTCFullYear()===today.getFullYear();$('todayBtn').hidden=yrNow;}
  $('bigTitle').classList.toggle('yr',!!year);
  ['cal','legend'].forEach(id=>$(id).style.display=year?'none':'');
  $('yearGrid').style.display=year?'block':'none';
  $('seasonChip').hidden=year;
  $('viewToggle').innerHTML=year?ic('month'):ic('year-grid');
  $('viewToggle').setAttribute('aria-label',year?'عرض الشهر':'عرض السنة');
}

const MDOW=['ح','ن','ث','ر','خ','ج','س'];
function miniCard(title,lead,items,isCur){
  let h='<h4>'+title+'</h4><div class="mdow">'+MDOW.map((x,i)=>'<span'+(i>=5?' class="we"':'')+'>'+x+'</span>').join('')+'</div><div class="mg">';
  for(let i=0;i<lead;i++)h+='<span class="mc"></span>';
  items.forEach(o=>{const wd=o.greg.getUTCDay();const k=gkey(o.greg);
    const cls='mc'+((wd===5||wd===6)?' we':'')+(k===todayKey?' today':'');
    const hh=gregToHijri(o.greg);const evs=eventsFor(hh,o.greg);let col=null;
    if(evs.some(e=>e.type==='n'))col='var(--nat)';
    else if(evs.some(e=>e.type==='f'))col='var(--fest)';
    else if(evs.some(e=>e.type==='p'))col='var(--pay)';
    else{const ue=evs.find(e=>e.type==='u');const lv=leaveAt(o.greg);
      if(ue)col=mcol(ue.c||'v');else if(lv)col=lcol(lv.c).dot;else if(dayNotes[k])col='var(--ink3)';}
    const dot=col?'<i class="md" style="background:'+col+'"></i>':'';
    h+='<span class="'+cls+'">'+o.label+dot+'</span>';});
  h+='</div>';
  const card=document.createElement('div');card.className='mini'+(isCur?' cur':'');card.innerHTML=h;
  card.setAttribute('role','button');card.tabIndex=0;card.setAttribute('aria-label','افتح شهر '+title+(isCur?'، الشهر الحالي':''));return card;
}
function renderYear(){
  setChrome(true);
  // header (year title + opposite-calendar range)
  if(refIsHijri()){
    const hy=gregToHijri(focal).y;
    $('bigTitle').textContent='عام '+arNum(hy)+' هـ';
    const fg=firstGregOfHijri(hy,1);const lm=buildMonth(hy,12);const lg=lm.days[lm.days.length-1].greg;
    $('subTitle').textContent=GMONTHS[fg.getUTCMonth()]+' '+fg.getUTCFullYear()+' – '+GMONTHS[lg.getUTCMonth()]+' '+lg.getUTCFullYear()+' م';
    $('mlText').textContent=arNum(hy)+' هـ';
  }else{
    const gy=focal.getUTCFullYear();
    $('bigTitle').textContent='عام '+gy+' م';
    const fh=gregToHijri(dayUTC(gy,0,1)),lh=gregToHijri(dayUTC(gy,11,31));
    $('subTitle').textContent=HMONTHS[fh.m-1]+' '+arNum(fh.y)+' – '+HMONTHS[lh.m-1]+' '+arNum(lh.y)+' هـ';
    $('mlText').textContent=gy+' م';
  }
  const yg=$('yearGrid');yg.innerHTML='';
  const seg=document.createElement('div');seg.className='ov-seg';seg.setAttribute('role','group');seg.setAttribute('aria-label','شكل عرض السنة');
  seg.innerHTML='<button data-ym="matrix"'+(yearMode==='matrix'?' class="on"':'')+'>شامل</button>'+
                '<button data-ym="grid"'+(yearMode==='grid'?' class="on"':'')+'>شبكة</button>'+
                '<button data-ym="wheel"'+(yearMode==='wheel'?' class="on"':'')+'>دائري</button>'+
                '<button data-ym="stats"'+(yearMode==='stats'?' class="on"':'')+'>إحصائيات</button>';
  pressSeg(seg);
  seg.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{yearMode=b.dataset.ym;store.set('yearMode',yearMode);renderYear();
    const nb=document.querySelector('.ov-seg [data-ym="'+yearMode+'"]');if(nb)nb.focus();}));   // the redraw replaced the button
  yg.appendChild(seg);
  if(yearMode==='grid')renderYearGrid(yg);
  else if(yearMode==='wheel')renderWheel(yg);
  else if(yearMode==='stats')renderStats(yg);
  else renderOverview(yg);
}

function renderYearGrid(yg){
  const wrap=document.createElement('div');wrap.className='mini-wrap';
  if(refIsHijri()){
    const hy=gregToHijri(focal).y;
    for(let m=1;m<=12;m++){const b=buildMonth(hy,m);
      const card=miniCard(HMONTHS[m-1],b.lead,b.days.map(o=>({greg:o.greg,label:arNum(o.hd)})),(m===cur.m&&hy===cur.y));
      card.addEventListener('click',()=>{mode='month';focal=firstGregOfHijri(hy,m);selKey=null;render();});
      wrap.appendChild(card);}
  }else{
    const gy=focal.getUTCFullYear();
    for(let m0=0;m0<12;m0++){const b=buildGregMonth(gy,m0);
      const card=miniCard(GMONTHS[m0],b.lead,b.days.map(dt=>({greg:dt,label:String(dt.getUTCDate())})),(m0===today.getMonth()&&gy===today.getFullYear()));
      card.addEventListener('click',()=>{mode='month';focal=dayUTC(gy,m0,1);selKey=null;render();});
      wrap.appendChild(card);}
  }
  yg.appendChild(wrap);
}

/* ----- Year wheel (circular months) ----- */
const HMON_WHEEL=['محرم','صفر','ربيع ١','ربيع ٢','جمادى ١','جمادى ٢','رجب','شعبان','رمضان','شوال','ذو القعدة','ذو الحجة'];
function polar(cx,cy,r,deg){const a=(deg-90)*Math.PI/180;return[cx+r*Math.cos(a),cy+r*Math.sin(a)];}
function arcPath(cx,cy,rO,rI,a0,a1){
  const [x0,y0]=polar(cx,cy,rO,a0),[x1,y1]=polar(cx,cy,rO,a1);
  const [x2,y2]=polar(cx,cy,rI,a1),[x3,y3]=polar(cx,cy,rI,a0);
  const large=(a1-a0)>180?1:0;
  return`M${x0.toFixed(1)} ${y0.toFixed(1)} A${rO} ${rO} 0 ${large} 1 ${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)} A${rI} ${rI} 0 ${large} 0 ${x3.toFixed(1)} ${y3.toFixed(1)} Z`;
}
function renderWheel(yg){
  const hijri=refIsHijri();
  const cx=160,cy=160,rO=150,rI=92;
  let months=[]; // {label, color, curMonth, jump}
  let curIdx=-1, curFrac=0, centerBig='', centerSub='';
  if(hijri){
    const hy=gregToHijri(focal).y;
    for(let m=1;m<=12;m++){const b=buildMonth(hy,m);const mid=b.days[Math.floor(b.days.length/2)].greg;
      months.push({label:HMON_WHEEL[m-1],color:seasonVar(mid),jump:firstGregOfHijri(hy,m)});}
    if(hy===cur.y){curIdx=cur.m-1;const dim=buildMonth(hy,cur.m).days.length;curFrac=(cur.d-0.5)/dim;}
    centerBig=arNum(cur.d); centerSub=HMONTHS[cur.m-1];
  }else{
    const gy=focal.getUTCFullYear();
    for(let m0=0;m0<12;m0++){const mid=dayUTC(gy,m0,15);
      months.push({label:GMONTHS[m0],color:seasonVar(mid),jump:dayUTC(gy,m0,1)});}
    if(gy===today.getFullYear()){curIdx=today.getMonth();const dim=new Date(gy,today.getMonth()+1,0).getDate();curFrac=(today.getDate()-0.5)/dim;}
    centerBig=String(today.getDate()); centerSub=GMONTHS[today.getMonth()];
  }
  let segs='',labels='';
  for(let i=0;i<12;i++){
    const a0=i*30,a1=a0+30,mid=a0+15;
    const isCur=(i===curIdx);
    const col=months[i].color;
    segs+='<path class="wh-seg" data-i="'+i+'" role="button" tabindex="0" aria-label="'+esc('افتح شهر '+(hijri?HMONTHS[i]:GMONTHS[i])+(isCur?'، الشهر الحالي':''))+'" d="'+arcPath(cx,cy,rO,rI,a0,a1)+'" fill="'+col+'" fill-opacity="'+(isCur?'0.95':'0.20')+'" stroke="var(--surface)" stroke-width="2"></path>';
    const [lx,ly]=polar(cx,cy,(rO+rI)/2,mid);
    labels+='<text aria-hidden="true" x="'+lx.toFixed(1)+'" y="'+(ly+3.5).toFixed(1)+'" text-anchor="middle" font-size="10" font-weight="700" fill="'+(isCur?'var(--on-solid)':'var(--ink)')+'">'+months[i].label+'</text>';
  }
  // today marker
  let marker='';
  if(curIdx>=0){const ang=curIdx*30+curFrac*30;const [mx,my]=polar(cx,cy,rO+9,ang);const [bx,by]=polar(cx,cy,rO,ang);
    marker='<circle cx="'+mx.toFixed(1)+'" cy="'+my.toFixed(1)+'" r="6" fill="var(--accent)"></circle>'+
           '<line x1="'+mx.toFixed(1)+'" y1="'+my.toFixed(1)+'" x2="'+bx.toFixed(1)+'" y2="'+by.toFixed(1)+'" stroke="var(--accent)" stroke-width="2.5"></line>';}
  const wrap=document.createElement('div');wrap.className='wheel-wrap';
  wrap.innerHTML='<svg viewBox="0 0 320 320" xmlns="http://www.w3.org/2000/svg">'+
    segs+labels+marker+
    '<circle cx="160" cy="160" r="'+(rI-6)+'" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"></circle>'+
    '<text x="160" y="150" text-anchor="middle" font-size="40" font-weight="800" fill="var(--ink)">'+centerBig+'</text>'+
    '<text x="160" y="178" text-anchor="middle" font-size="15" font-weight="700" fill="var(--accent-ink)">'+centerSub+'</text>'+
    (curIdx>=0?'<text x="160" y="198" text-anchor="middle" font-size="11" fill="var(--ink3)">اليوم</text>':'')+
    '</svg><div class="wheel-hint">اضغط أي شهر لفتحه</div>';
  wrap.querySelectorAll('.wh-seg').forEach(p=>p.addEventListener('click',()=>{
    const i=+p.dataset.i;mode='month';focal=months[i].jump;selKey=null;render();}));
  yg.appendChild(wrap);
}

/* ----- Year statistics ----- */
function renderStats(yg){
  const hijri=refIsHijri();
  let days=[],label='';
  if(hijri){const hy=gregToHijri(focal).y;label=arNum(hy)+' هـ';
    for(let m=1;m<=12;m++)buildMonth(hy,m).days.forEach(o=>days.push({greg:o.greg,h:{d:o.hd,m,y:hy}}));}
  else{const gy=focal.getUTCFullYear();label=gy+' م';
    for(let m0=0;m0<12;m0++)buildGregMonth(gy,m0).days.forEach(dt=>days.push({greg:dt,h:gregToHijri(dt)}));}
  let nFest=0,nNat=0,nPay=0,nSchool=0,nWeekend=0,nUser=0,nLeaveDays=0,nNotes=0;
  days.forEach(o=>{
    const evs=eventsFor(o.h,o.greg);
    if(evs.some(e=>e.type==='f'))nFest++;
    if(evs.some(e=>e.type==='n'))nNat++;
    if(evs.some(e=>e.type==='p'))nPay++;
    if(evs.some(e=>e.type==='u'))nUser+=evs.filter(e=>e.type==='u').length;
    if(isSchool(o.h,o.greg))nSchool++;
    const wd=o.greg.getUTCDay();if(wd===5||wd===6)nWeekend++;
    if(leaveAt(o.greg))nLeaveDays++;
    if(dayNotes[gkey(o.greg)])nNotes++;
  });
  const cards=[
    {n:days.length,l:'إجمالي الأيام',c:'var(--accent)'},
    {n:nSchool,l:'أيام إجازات المدارس',c:'var(--school)'},
    {n:nWeekend,l:'أيام نهاية الأسبوع',c:'var(--weekend-ink)'},
    {n:nPay,l:'مرّات صرف الرواتب',c:'var(--pay)'},
    {n:nFest,l:'مناسبات دينية',c:'var(--fest)'},
    {n:nNat,l:'مناسبات وطنية',c:'var(--nat)'},
    {n:nUser,l:'مناسباتي الخاصة',c:'var(--user)'},
    {n:nLeaveDays,l:'أيام إجازاتي',c:'var(--p-o)'},
    {n:nNotes,l:'أيام بها ملاحظات',c:'var(--ink3)'},
  ];
  const wrap=document.createElement('div');
  let html='<div class="stats-title">إحصائيات عام '+label+'</div><div class="stats-grid">';
  cards.forEach(c=>{html+='<div class="stat-card"><div class="st-top"><span class="st-dot" style="background:'+c.c+'"></span><span class="st-num">'+arNum(c.n)+'</span></div><div class="st-lab">'+c.l+'</div></div>';});
  html+='</div>';
  wrap.innerHTML=html;
  yg.appendChild(wrap);
}

function renderOverview(yg){
  const hijri=refIsHijri();
  const rows=[]; // {label, lead, days:[{greg,h,num,sub}], jump}
  if(hijri){const hy=gregToHijri(focal).y;
    for(let m=1;m<=12;m++){const b=buildMonth(hy,m);
      rows.push({label:HMONTHS[m-1],lead:b.days[0].greg.getUTCDay(),
        days:b.days.map(o=>({greg:o.greg,h:{d:o.hd,m,y:hy},num:arNum(o.hd),sub:o.greg.getUTCDate()})),
        jump:firstGregOfHijri(hy,m)});}
  }else{const gy=focal.getUTCFullYear();
    for(let m0=0;m0<12;m0++){const b=buildGregMonth(gy,m0);
      rows.push({label:GMONTHS[m0],lead:b.days[0].getUTCDay(),
        days:b.days.map(dt=>{const h=gregToHijri(dt);return{greg:dt,h,num:String(dt.getUTCDate()),sub:arNum(h.d)};}),
        jump:dayUTC(gy,m0,1)});}
  }
  let ncols=0;rows.forEach(r=>ncols=Math.max(ncols,r.lead+r.days.length));
  const wrap=document.createElement('div');wrap.className='ov-wrap';
  const grid=document.createElement('div');grid.className='ov';
  grid.style.gridTemplateColumns='56px repeat('+ncols+',minmax(30px,1fr))';
  grid.style.minWidth=(56+ncols*30)+'px';
  const frag=document.createDocumentFragment();
  // corner + header
  const corner=document.createElement('div');corner.className='corner hd';corner.style.gridArea='1 / 1';frag.appendChild(corner);
  for(let c=0;c<ncols;c++){const hd=document.createElement('div');const wd=c%7;
    hd.className='hd'+((wd===5||wd===6)?' we':'');hd.textContent=MDOW[wd];
    hd.style.gridRow='1';hd.style.gridColumn=(c+2);frag.appendChild(hd);}
  // rows (keyboard: the month names are buttons; the days are one tab stop, moved with the arrow keys)
  const keyMap=[];let firstTab=null;
  rows.forEach((r,ri)=>{
    const lab=document.createElement('div');lab.className='mlab';lab.textContent=r.label;
    lab.setAttribute('role','button');lab.tabIndex=0;lab.setAttribute('aria-label','افتح شهر '+r.label);
    lab.style.gridRow=(ri+2);lab.style.gridColumn='1';lab.title='افتح الشهر';
    keyMap[ri]=[];
    lab.addEventListener('click',()=>{mode='month';focal=r.jump;selKey=null;render();});
    frag.appendChild(lab);
    r.days.forEach((d,idx)=>{
      const col=r.lead+idx, wd=d.greg.getUTCDay(), k=gkey(d.greg);
      const evs=eventsFor(d.h,d.greg);
      const occ=evs.find(e=>e.type==='n')||evs.find(e=>e.type==='f');
      const isPay=evs.some(e=>e.type==='p');
      const userEv=evs.some(e=>e.type==='u');
      const Lv=leaveAt(d.greg);
      let bg='',full=false;
      if(isSchool(d.h,d.greg))bg='var(--school-soft)';
      if(Lv && !occ && !isPay)bg=lcol(Lv.c).soft;
      if(isPay){bg='var(--pay)';full=true;}            // الراتب يملأ الخلية
      if(occ){bg=(occ.type==='n')?'var(--nat)':'var(--fest)';full=true;}  // المناسبة تملأ الخلية
      const cell=document.createElement('div');
      cell.className='oc'+((wd===5||wd===6)?' we':'')+(k===todayKey?' today':'')+(full?' full':'');
      cell.style.gridRow=(ri+2);cell.style.gridColumn=(col+2);
      if(bg)cell.style.background=bg;
      cell.style.borderBottomColor=seasonVar(d.greg);   // الفصل كخط سفلي
      // personal mark box under each day
      const uEv=evs.find(e=>e.type==='u');
      const hasNote=!!dayNotes[k];
      const markColor = uEv ? mcol(uEv.c) : (Lv ? lcol(Lv.c).dot : (hasNote ? 'var(--ink3)' : ''));
      cell.innerHTML='<span class="n">'+d.num+'</span>'+
        (S.greg?'<span class="g">'+d.sub+'</span>':'')+
        '<span class="mbox'+(markColor?(' filled" style="background:'+markColor+'"'):'"')+'></span>';
      cell.setAttribute('role','button');cell.tabIndex=-1;cell.dataset.fk='day:'+k;cell.dataset.r=ri;cell.dataset.c=col;
      cell.setAttribute('aria-label',dayLabel(d.h,d.greg,evs));if(k===todayKey){cell.setAttribute('aria-current','date');firstTab=cell;}
      keyMap[ri].push({c:col,el:cell});
      cell.addEventListener('click',()=>{selKey=k;openDay(d.h,d.greg,evs);});
      frag.appendChild(cell);
    });
  });
  (firstTab||(keyMap[0]&&keyMap[0][0]&&keyMap[0][0].el)||{}).tabIndex=0;
  grid.addEventListener('keydown',e=>{
    const el=e.target.closest&&e.target.closest('.oc');if(!el)return;
    const r=+el.dataset.r,c=+el.dataset.c,row=keyMap[r],i=row.findIndex(x=>x.el===el);
    const near=rr=>{const R=keyMap[rr];if(!R||!R.length)return null;return R.reduce((b,x)=>Math.abs(x.c-c)<Math.abs(b.c-c)?x:b).el;};
    const step=d=>{const j=i+d;if(row[j])return row[j].el;const R=keyMap[r+d];return R&&R.length?(d>0?R[0]:R[R.length-1]).el:null;};
    let t;
    switch(e.key){
      case 'ArrowLeft':t=step(1);break;     // right-to-left: the next day is on the left
      case 'ArrowRight':t=step(-1);break;
      case 'ArrowDown':t=near(r+1);break;
      case 'ArrowUp':t=near(r-1);break;
      case 'Home':t=row[0].el;break;
      case 'End':t=row[row.length-1].el;break;
      default:return;
    }
    e.preventDefault();
    if(t){el.tabIndex=-1;t.tabIndex=0;t.focus();try{t.scrollIntoView({block:'nearest',inline:'nearest'});}catch(x){}}
  });
  grid.appendChild(frag);wrap.appendChild(grid);yg.appendChild(wrap);
  // legend
  const lg=document.createElement('div');lg.className='legend ov-legend';
  lg.innerHTML=
    '<span class="lg"><i class="line" style="background:var(--season-spring)"></i>الربيع</span>'+
    '<span class="lg"><i class="line" style="background:var(--season-summer)"></i>الصيف</span>'+
    '<span class="lg"><i class="line" style="background:var(--season-autumn)"></i>الخريف</span>'+
    '<span class="lg"><i class="line" style="background:var(--season-winter)"></i>الشتاء</span>'+
    (S.school?'<span class="lg"><i style="background:var(--school)"></i>إجازات المدارس</span>':'')+
    (S.nat?'<span class="lg"><i style="background:var(--nat)"></i>مناسبة رسمية/وطنية</span>':'')+
    (S.fest?'<span class="lg"><i style="background:var(--fest)"></i>مناسبة دينية</span>':'')+
    (S.pay?'<span class="lg"><i style="background:var(--pay)"></i>الرواتب</span>':'')+
    '<span class="lg"><i style="background:var(--user)"></i>مناسبة/علامة شخصية</span>';
  yg.appendChild(lg);
}

function renderMonth(){
  setChrome(false);
  let lead, cells=[], curShown=false;
  if(refIsHijri()){
    const h0=gregToHijri(focal),hy=h0.y,hm=h0.m;const b=buildMonth(hy,hm);lead=b.lead;
    cells=b.days.map(o=>({greg:o.greg,hijri:{d:o.hd,m:hm,y:hy},big:arNum(o.hd),small:gregDayShort(o.greg)}));
    $('bigTitle').textContent=HMONTHS[hm-1];
    const first=b.days[0].greg,last=b.days[b.days.length-1].greg;
    const gA=GMONTHS[first.getUTCMonth()]+' '+first.getUTCFullYear(),gB=GMONTHS[last.getUTCMonth()]+' '+last.getUTCFullYear();
    $('subTitle').textContent=arNum(hy)+' هـ · '+(gA===gB?gA:gA+' – '+gB);
    $('mlText').textContent=HMONTHS[hm-1]+' '+arNum(hy);
    curShown=(hm===cur.m&&hy===cur.y);
  }else{
    const gy=focal.getUTCFullYear(),gm0=focal.getUTCMonth();const b=buildGregMonth(gy,gm0);lead=b.lead;
    cells=b.days.map(dt=>{const h=gregToHijri(dt);return{greg:dt,hijri:h,big:String(dt.getUTCDate()),small:hijriDayShort(h)};});
    $('bigTitle').textContent=GMONTHS[gm0];
    const fh=gregToHijri(b.days[0]),lh=gregToHijri(b.days[b.days.length-1]);
    const hr=(fh.m===lh.m)?HMONTHS[fh.m-1]+' '+arNum(fh.y):HMONTHS[fh.m-1]+' – '+HMONTHS[lh.m-1]+' '+arNum(lh.y);
    $('subTitle').textContent=gy+' م · '+hr+' هـ';
    $('mlText').textContent=GMONTHS[gm0]+' '+gy;
    curShown=(gm0===today.getMonth()&&gy===today.getFullYear());
  }
  // season — reflect the month's real span (first→last day); show transition if it crosses seasons
  const sF=seasonOf(cells[0].greg.getUTCMonth(),cells[0].greg.getUTCDate());
  const sL=seasonOf(cells[cells.length-1].greg.getUTCMonth(),cells[cells.length-1].greg.getUTCDate());
  const sc=$('seasonChip');sc.hidden=false;
  sc.innerHTML=seasonIcon(cells[0].greg)+((sF.n===sL.n)?('الموسم: <b>'+sF.n+'</b>'):('الموسم: <b>'+sF.n+' ← '+sL.n+'</b>'));
  // dow
  const dow=$('dow');dow.innerHTML='';
  for(let i=0;i<7;i++){const s=document.createElement('span');s.textContent=WSHORT[i];if(i===5||i===6)s.className='we';dow.appendChild(s);}
  // grid
  const grid=$('grid');grid.innerHTML='';
  for(let i=0;i<lead;i++){const e=document.createElement('div');e.className='cell empty';e.setAttribute('aria-hidden','true');grid.appendChild(e);}
  $('todayBtn').hidden=curShown;
  if(calDir){grid.classList.remove('anim-n','anim-p');void grid.offsetWidth;grid.classList.add(calDir>0?'anim-n':'anim-p');calDir=0;}
  const monthEvents=[];
  cells.forEach(o=>{
    const dt=o.greg,wd=dt.getUTCDay();
    const evs=eventsFor(o.hijri,dt);
    if(evs.length)monthEvents.push({greg:dt,hijri:o.hijri,big:o.big,evs});
    const c=document.createElement('button');c.type='button';
    c.className='cell'+((wd===5||wd===6)?' we':'');
    const k=gkey(dt);
    if(k===todayKey){c.classList.add('today');c.setAttribute('aria-current','date');}
    c.setAttribute('aria-label',dayLabel(o.hijri,dt,evs));c.dataset.fk='day:'+k;
    if(k===selKey)c.classList.add('sel');
    let dots='';const seen=new Set();
    evs.forEach(e=>{
      if(e.type==='u'){dots+='<span class="dot" style="background:'+mcol(e.c)+'"></span>';return;}
      if(!seen.has(e.type)){seen.add(e.type);dots+='<span class="dot '+e.type+'"></span>';}
    });
    const L=leaveAt(dt);
    if(L){if(k!==todayKey)c.style.background=lcol(L.c).soft;dots+='<span class="dot" style="background:'+lcol(L.c).dot+'"></span>';}
    if(dayNotes[k])dots+='<span class="dot" style="background:var(--ink3)"></span>';
    c.innerHTML='<span class="hd">'+o.big+'</span>'+
      (S.greg?'<span class="gd">'+o.small+'</span>':'')+
      (dots?'<span class="dots">'+dots+'</span>':'');
    c.addEventListener('click',()=>{selKey=k;openDay(o.hijri,dt,evs);render();});
    grid.appendChild(c);
  });
  // legend
  $('legend').innerHTML=
    '<span class="lg"><i style="background:var(--today)"></i>اليوم</span>'+
    '<span class="lg"><i style="background:var(--weekend-ink)"></i>نهاية الأسبوع</span>'+
    (S.fest?'<span class="lg"><i style="background:var(--fest)"></i>مناسبة دينية</span>':'')+
    (S.nat?'<span class="lg"><i style="background:var(--nat)"></i>مناسبة وطنية</span>':'')+
    (S.pay?'<span class="lg"><i style="background:var(--pay)"></i>الرواتب</span>':'');
  // events list
  const eh=$('evHead');if(eh)eh.textContent='مناسبات '+$('mlText').textContent;
  const el=$('evList');el.innerHTML='';
  if(!monthEvents.length){el.innerHTML='<div class="empty-ev"><div>لا مناسبات في '+$('mlText').textContent+'</div><button class="btn ghost empty-cta" type="button">'+ic('calendar-plus',{size:20})+'أضف مناسبتك من التقويم</button></div>';
    el.querySelector('.empty-cta').addEventListener('click',()=>showTab('cal'));}
  monthEvents.forEach(m=>{
    const badgeMo=refIsHijri()?HMONTHS[m.hijri.m-1].split(' ')[0]:GMONTHS[m.greg.getUTCMonth()].slice(0,3);
    m.evs.forEach(e=>{
      const row=document.createElement('div');const dc=daysCounter(m.greg);row.className='ev'+(dc.cls==='past'?' past':'');
      row.innerHTML='<div class="badge '+e.type+'"><div class="d">'+m.big+'</div><div class="mo">'+badgeMo+'</div></div>'+
        '<div class="meta"><div class="t">'+(e.leave?ic('palm',{size:16})+' ':'')+esc(e.label)+'</div><div class="s">'+WDAYS[m.greg.getUTCDay()]+' · '+m.greg.getUTCDate()+' '+GMONTHS[m.greg.getUTCMonth()]+' '+m.greg.getUTCFullYear()+'</div>'+
        '<span class="daycount '+dc.cls+'">'+dc.t+'</span></div>';
      rowButton(row,'ev:'+gkey(m.greg)+':'+m.evs.indexOf(e),(e.leave?'إجازة: ':'')+e.label,m.hijri,m.greg,dc);
      row.addEventListener('click',()=>{selKey=gkey(m.greg);openDay(m.hijri,m.greg,m.evs);render();});
      el.appendChild(row);
    });
  });
}

/* ---------- day sheet ---------- */
let sheetDay=null;
function openDay(h,dt,evs){
  sheetDay={h,dt};
  $('dsTitle').textContent=arNum(h.d)+' '+HMONTHS[h.m-1]+' '+arNum(h.y)+' هـ';
  $('dsMoon').innerHTML=moonSVG(h.d,44);$('dsMoon').title=moonName(h.d);
  $('dsGreg').textContent=WDAYS[dt.getUTCDay()]+'، '+dt.getUTCDate()+' '+GMONTHS[dt.getUTCMonth()]+' '+dt.getUTCFullYear()+' م';
  const dc=daysCounter(dt);$('dsGreg').innerHTML+=' <span class="daycount '+dc.cls+'">'+dc.t+'</span>';
  const tg=$('dsTags');tg.innerHTML='';
  const wd=dt.getUTCDay();
  if(wd===5||wd===6)tg.innerHTML+='<span class="tag w">نهاية الأسبوع</span>';
  evs.forEach(e=>{
    if(e.type==='u')tg.innerHTML+='<span class="tag" style="background:'+mcolSoft(e.c)+';color:'+mcolInk(e.c)+'">'+esc(e.label)+'</span>';
    else tg.innerHTML+='<span class="tag '+e.type+'">'+esc(e.label)+'</span>';
  });
  const Lv=leaveAt(dt);
  if(Lv)tg.innerHTML+='<span class="tag" style="background:'+lcol(Lv.c).soft+';color:'+lcol(Lv.c).ink+'">'+ic('palm',{size:16})+esc(Lv.t)+'</span>';
  $('dsWeekday').textContent=WDAYS[wd];
  $('dsGregFull').textContent=dt.getUTCDate()+'/'+(dt.getUTCMonth()+1)+'/'+dt.getUTCFullYear();
  const ses=seasonOf(dt.getUTCMonth(),dt.getUTCDate());$('dsSeason').innerHTML=seasonIcon(dt)+ses.n;
  const pe=$('dsPrayer');
  if(S.prOn){const t=prayerTimesFor(h,dt);const c=prayCoords();
    pe.innerHTML='<div class="dp-h">أوقات الصلاة · '+esc(c.n)+(h.m===9?' (رمضان)':'')+'</div><div class="dp-grid">'+
      PR_ROWS.map(r=>'<div class="dp-cell"><span class="dp-n">'+r[0]+'</span><span class="dp-t">'+fmtPray(t[r[1]])+'</span></div>').join('')+'</div>';
    pe.hidden=false;}
  else pe.hidden=true;
  $('dsAddRow').style.display='none';$('dsMarkColors').style.display='none';$('dsEvTitle').value='';$('dsAddEvBtn').classList.remove('on');$('dsAddEvBtn').setAttribute('aria-expanded','false');
  $('dsNote').value=dayNotes[gkey(dt)]||'';
  openSheet('daySheet');
}
/* ---------- ICS export (the iCalendar builders are in core.js) ---------- */
function remTrigger(){ // VALARM TRIGGER relative to all-day DTSTART (midnight)
  switch(S.reminder){
    case 'morning':return 'PT8H';      // 8:00 AM on the day
    case 'd1':return '-PT4H';          // day before 8:00 PM
    case 'd2':return '-P1DT4H';        // 2 days before 8:00 PM
    case 'd3':return '-P2DT4H';        // 3 days before 8:00 PM
    default:return null;               // 'none'
  }
}
function buildICS(events){return icsCalendar(events,{trigger:remTrigger(),nowMs:Date.now()});}
/* ---------- export a file ----------
   1) inside the APK (5.0+): write it to the app cache with Capacitor Filesystem and open the native share sheet;
   2) Web Share with files, where the browser supports it; 3) a download link.
   Returns 'shared' | 'downloaded' | 'cancelled' | 'failed' | 'unsure' (an APK without the share plugins, where
   a download link may silently do nothing). The user closing a share sheet is 'cancelled', never an error. */
function isShareCancel(e){return !!e&&(e.name==='AbortError'||/cancel/i.test(String(e.message||e.errorMessage||e)));}
function downloadBlob(name,blob){
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;
  document.body.appendChild(a);a.click();setTimeout(()=>{a.remove();URL.revokeObjectURL(a.href);},1500);
}
// payload: a string (text file) or a canvas (PNG)
async function exportFile(name,mime,payload,title){
  const isCanvas=typeof payload!=='string';
  const P=window.Capacitor&&window.Capacitor.Plugins;
  if(IS_NATIVE&&P&&P.Filesystem&&P.Share){
    try{
      const opts={path:'taqweemi-'+name,directory:'CACHE',data:isCanvas?payload.toDataURL(mime).split(',')[1]:payload};
      if(!isCanvas)opts.encoding='utf8';
      const r=await P.Filesystem.writeFile(opts);
      await P.Share.share({title,files:[r.uri]});        // always the cache file Filesystem returned
      return 'shared';
    }catch(e){return isShareCancel(e)?'cancelled':'failed';}
  }
  let blob;
  try{blob=isCanvas?await new Promise(res=>payload.toBlob(res,mime)):new Blob([payload],{type:mime+';charset=utf-8'});}catch(e){blob=null;}
  if(!blob)return 'failed';
  let file=null;try{file=new File([blob],name,{type:mime});}catch(e){}
  if(file&&navigator.canShare&&navigator.canShare({files:[file]})){
    try{await navigator.share({files:[file],title});return 'shared';}
    catch(e){if(isShareCancel(e))return 'cancelled';}         // any other error: try the download link
  }
  try{downloadBlob(name,blob);}catch(e){return 'failed';}
  return IS_NATIVE?'unsure':'downloaded';
}
// true when the file reached a share sheet or a download, so the caller can say so; failures toast here
async function shareOrDownloadICS(name,text){
  const r=await exportFile(name,'text/calendar',text,'مناسبات التقويم');
  if(r==='failed')toast('تعذّر التصدير');
  else if(r==='unsure')toast('إن لم يُحفظ الملف، حدّث التطبيق لآخر إصدار');
  return r==='shared'||r==='downloaded';
}

/* prayer-times export: timed events in UTC with alarms, Friday-aware */
function buildPrayerICS(startDt,days){return icsPrayerCalendar(S,startDt,days,Date.now());}
function exportPrayerICS(){
  if(!S.prOn){toast('فعّل أوقات الصلاة أولًا');return;}
  const start=dayUTC(today.getFullYear(),today.getMonth(),today.getDate());
  const c=prayCoords();
  shareOrDownloadICS('prayer-times-'+icsDate(start)+'.ics',buildPrayerICS(start,365))
    .then(ok=>{if(ok)toast('تم تجهيز أوقات الصلاة لسنة كاملة');});
}
function toast(msg){let t=$('toast');if(!t){t=document.createElement('div');t.id='toast';t.className='toast';t.setAttribute('role','status');t.setAttribute('aria-live','polite');document.body.appendChild(t);}
  t.textContent='';clearTimeout(toast._s);   // empty first: screen readers speak a live region's change, not an element that arrives full
  toast._s=setTimeout(()=>{t.textContent=msg;t.className='toast show';clearTimeout(toast._t);toast._t=setTimeout(()=>t.className='toast',1900);},60);}

on('dsAdd','click',()=>{
  if(!sheetDay)return;const {h,dt}=sheetDay;const evs=eventsFor(h,dt);
  const hijriLabel=arNum(h.d)+' '+HMONTHS[h.m-1]+' '+arNum(h.y)+' هـ';
  const gregLabel=dt.getUTCDate()+' '+GMONTHS[dt.getUTCMonth()]+' '+dt.getUTCFullYear()+' م';
  const summary=evs.length?evs.map(e=>e.label).join(' · '):hijriLabel;
  shareOrDownloadICS('day-'+icsDate(dt)+'.ics',buildICS([{greg:dt,summary,desc:hijriLabel+' — '+gregLabel}]))
    .then(ok=>{if(ok)toast('جاهز — اختر تطبيق التقويم لإضافته');});
});

/* share the day as a styled image */
function roundRect(ctx,x,y,w,hh,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+hh,r);ctx.arcTo(x+w,y+hh,x,y+hh,r);ctx.arcTo(x,y+hh,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}
/* the share image always sits on the brand teal, so it uses the night palette (fixed, not theme tokens) */
const SHARE_INK={cream:'#FAF0DC',dim:'rgba(250,240,220,.74)',faint:'rgba(250,240,220,.45)',gold:'#E0B23A',f:'#EBC55E',n:'#6CCB93',p:'#A9B6C4',
  v:'#B9A0F5',b:'#7FB2E5',t:'#63CDBF',o:'#F0A060',r:'#F08A8A',g:'#6FCF97'};
function drawShareImage(h,dt){
  const W=1080,H=1350;const cv=document.createElement('canvas');cv.width=W;cv.height=H;
  const ctx=cv.getContext('2d');const K=SHARE_INK,cx=W/2;
  const PLEX='"IBM Plex Sans Arabic",system-ui,sans-serif',AMIRI='Amiri,"IBM Plex Sans Arabic",serif';
  const g=ctx.createLinearGradient(0,0,W*.6,H);g.addColorStop(0,'#0A5552');g.addColorStop(1,'#0B3B3C');
  ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  ctx.strokeStyle='rgba(224,178,58,.10)';ctx.lineWidth=2;
  for(let i=0;i<3;i++){ctx.beginPath();ctx.arc(W-40,120,190+i*80,0,Math.PI*2);ctx.stroke();}
  ctx.direction='rtl';ctx.textAlign='center';ctx.textBaseline='alphabetic';
  const icon=(n,x,y,s,c)=>{try{if(window.TQIcons)TQIcons.draw(ctx,n,x,y,s,{color:c});}catch(e){}};
  // wordmark
  ctx.font='700 58px '+AMIRI;const wm='تقويمي';const ww=ctx.measureText(wm).width;
  ctx.fillStyle=K.cream;ctx.fillText(wm,cx-26,150);icon('crescent-star',cx+ww/2-10,104,52,K.gold);
  // tonight's moon
  ctx.save();ctx.translate(cx,300);ctx.scale(1.7,1.7);
  ctx.fillStyle='rgba(250,240,220,.10)';ctx.beginPath();ctx.arc(0,0,40,0,Math.PI*2);ctx.fill();
  const lit=(moonSVG(h.d,1).match(/class="moon-dark"\/><path d="([^"]+)"/)||[])[1];
  if(lit&&window.Path2D){ctx.fillStyle=K.cream;ctx.fill(new Path2D(lit));}
  ctx.strokeStyle='rgba(224,178,58,.6)';ctx.lineWidth=1.4;ctx.beginPath();ctx.arc(0,0,45,0,Math.PI*2);ctx.stroke();
  ctx.restore();
  ctx.fillStyle=K.dim;ctx.font='500 34px '+PLEX;ctx.fillText(moonName(h.d),cx,430);
  // the date
  ctx.fillStyle=K.cream;ctx.font='700 190px '+AMIRI;ctx.fillText(arNum(h.d),cx,640);
  ctx.font='700 92px '+AMIRI;ctx.fillText(HMONTHS[h.m-1],cx,760);
  ctx.font='600 46px '+PLEX;ctx.fillStyle=K.dim;ctx.fillText(arNum(h.y)+' هـ',cx,830);
  ctx.strokeStyle='rgba(224,178,58,.45)';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(cx-220,878);ctx.lineTo(cx+220,878);ctx.stroke();
  ctx.fillStyle=K.cream;ctx.font='600 50px '+PLEX;ctx.fillText(WDAYS[dt.getUTCDay()],cx,950);
  ctx.font='500 40px '+PLEX;ctx.fillStyle=K.dim;
  const ses=seasonOf(dt.getUTCMonth(),dt.getUTCDate());
  ctx.fillText(dt.getUTCDate()+' '+GMONTHS[dt.getUTCMonth()]+' '+dt.getUTCFullYear()+' م · '+ses.n,cx,1010);
  // occasions (up to three) and the note
  const evs=eventsFor(h,dt).slice(0,3);const Lv=leaveAt(dt);const items=[];
  evs.forEach(e=>items.push({t:e.label,c:e.type==='u'?(K[mkey(e.c)]||K.v):(K[e.type]||K.cream)}));
  if(Lv)items.push({t:Lv.t,c:K[Lv.c]||K.g});
  let yy=1100;
  items.slice(0,3).forEach(it=>{ctx.font='600 40px '+PLEX;const tw=Math.min(760,ctx.measureText(it.t).width);
    ctx.fillStyle=it.c;ctx.beginPath();ctx.arc(cx+tw/2+28,yy-13,11,0,Math.PI*2);ctx.fill();
    ctx.fillStyle=K.cream;ctx.fillText(it.t,cx,yy,760);yy+=64;});
  const note=dayNotes[gkey(dt)];
  if(note&&yy<1250){ctx.fillStyle=K.dim;ctx.font='400 34px '+PLEX;const nt=note.length>60?note.slice(0,60)+'…':note;ctx.fillText(nt,cx,yy,800);}
  ctx.fillStyle=K.faint;ctx.font='500 30px '+PLEX;
  ctx.fillText('ecowatcher.github.io/Hijri_cal',cx,H-60);
  return cv;
}
on('dsShare','click',async ()=>{
  if(!sheetDay)return;const {h,dt}=sheetDay;
  try{if(document.fonts&&document.fonts.load)await Promise.all(['700 100px Amiri','600 40px "IBM Plex Sans Arabic"','500 40px "IBM Plex Sans Arabic"'].map(f=>document.fonts.load(f)));}catch(e){}
  let cv;try{cv=drawShareImage(h,dt);}catch(e){toast('تعذّر إنشاء الصورة');return;}
  const r=await exportFile('hijri-'+icsDate(dt)+'.png','image/png',cv,'تقويمي');
  if(r==='downloaded')toast('تم حفظ الصورة');
  else if(r==='failed')toast('تعذّر حفظ الصورة');
  else if(r==='unsure')toast('إن لم تُحفظ الصورة، حدّث التطبيق لآخر إصدار');
});

/* add custom event for the open day */
let markColorSel='v';
function renderMarkColors(){const c=$('dsMarkColors');c.innerHTML='';
  Object.keys(MARK_COLORS).forEach(k=>{const b=document.createElement('button');
    b.style.background=MARK_COLORS[k];b.type='button';b.setAttribute('aria-label','لون '+(SWATCH_NAMES[k]||k));b.setAttribute('aria-pressed',k===markColorSel?'true':'false');if(k===markColorSel)b.className='on';
    b.addEventListener('click',()=>{markColorSel=k;swatchPick(c,b);});c.appendChild(b);});}
function swatchPick(box,b){box.querySelectorAll('button').forEach(x=>{const on=x===b;x.classList.toggle('on',on);x.setAttribute('aria-pressed',on?'true':'false');});}   // in place: focus stays put
$('dsAddEvBtn').addEventListener('click',()=>{const r=$('dsAddRow');const show=r.style.display!=='flex';$('dsAddEvBtn').classList.toggle('on',show);$('dsAddEvBtn').setAttribute('aria-expanded',show?'true':'false');
  r.style.display=show?'flex':'none';
  $('dsMarkColors').style.display=show?'flex':'none';
  if(show){markColorSel='v';renderMarkColors();$('dsEvTitle').focus();}});
on('dsEvSave','click',()=>{
  if(!sheetDay)return;const t=cleanTxt($('dsEvTitle').value.trim());if(!t){$('dsEvTitle').focus();return;}
  userEvents.push({d:gkey(sheetDay.dt),t,c:markColorSel});
  if(!saveUserList('userEvents',userEvents)){userEvents.pop();return;}   // not saved: don't pretend it was
  openDay(sheetDay.h,sheetDay.dt,eventsFor(sheetDay.h,sheetDay.dt));
  render();toast('أُضيفت المناسبة');
});
/* daily note auto-save: debounced, kept per day (typing on another day never cancels a pending save), and
   flushed when the sheet closes or the app goes to the background */
const notePending=new Map();   // day key → latest text not saved yet
let noteTimer=null;
function flushNotes(){
  clearTimeout(noteTimer);noteTimer=null;
  if(!notePending.size)return;
  notePending.forEach((v,k)=>{if(v.trim())dayNotes[k]=v;else delete dayNotes[k];});
  notePending.clear();
  saveDayNotes(dayNotes);render();
}
on('dsNote','input',()=>{
  if(!sheetDay)return;
  notePending.set(gkey(sheetDay.dt),$('dsNote').value);
  clearTimeout(noteTimer);noteTimer=setTimeout(flushNotes,450);
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)flushNotes();});
window.addEventListener('pagehide',flushNotes);

/* my events management */
function renderMyEvents(){
  const el=$('myEvList');el.innerHTML='';
  if(!userEvents.length){el.innerHTML='<div class="empty-ev">لا مناسبات مخصّصة بعد.<br>اضغط أي يوم في التقويم ثم «مناسبة لهذا اليوم».</div>';return;}
  userEvents.slice().sort((a,b)=>a.d.localeCompare(b.d)).forEach(u=>{
    const p=u.d.split('-').map(Number);const dt=dayUTC(p[0],p[1]-1,p[2]);const h=gregToHijri(dt);
    const row=document.createElement('div');row.className='ev';
    row.innerHTML='<div class="badge u"><div class="d">'+dt.getUTCDate()+'</div><div class="mo">'+GMONTHS[dt.getUTCMonth()].slice(0,3)+'</div></div>'+
      '<div class="meta" style="flex:1"><div class="t">'+esc(u.t)+'</div><div class="s">'+arNum(h.d)+' '+HMONTHS[h.m-1]+' '+arNum(h.y)+' هـ · '+WDAYS[dt.getUTCDay()]+'</div></div>'+
      '<button class="del" aria-label="حذف">'+ic('trash',{size:20})+'</button>';
    row.querySelector('.del').setAttribute('aria-label','حذف «'+u.t+'»');
    row.querySelector('.del').addEventListener('click',()=>{
      const before=userEvents;userEvents=userEvents.filter(x=>x!==u);   // this entry only, not every same-day duplicate
      if(!saveUserList('userEvents',userEvents)){userEvents=before;return;}
      const at=[...$('myEvList').querySelectorAll('.del')].indexOf(row.querySelector('.del'));
      renderMyEvents();render();focusAfterDelete('myEvList','myEvH',at);});
    el.appendChild(row);
  });
}
function focusAfterDelete(listId,headId,at){const d=[...$(listId).querySelectorAll('.del')];const t=d[Math.min(at,d.length-1)]||$(headId);
  if(t){if(!t.matches('button'))t.setAttribute('tabindex','-1');t.focus();}}
on('rowMyEv','click',()=>{swapSheets();renderMyEvents();openSheet('myEvSheet');});
on('myEvClose','click',closeSheets);

/* ---------- my leaves (date ranges) ---------- */
let lfColor='g';
function renderLfColors(){const c=$('lfColors');c.innerHTML='';
  Object.keys(LEAVE_COLORS).forEach(k=>{const b=document.createElement('button');
    b.style.background=LEAVE_COLORS[k].dot;b.type='button';b.setAttribute('aria-label','لون '+(SWATCH_NAMES[k]||k));b.setAttribute('aria-pressed',k===lfColor?'true':'false');if(k===lfColor)b.className='on';
    b.addEventListener('click',()=>{lfColor=k;swatchPick(c,b);});c.appendChild(b);});}
function openLeaveForm(startIso){
  const todayIso=isoKey(dayUTC(today.getFullYear(),today.getMonth(),today.getDate()));
  const s=startIso||todayIso;
  $('lfTitle').value='';$('lfStart').value=s;$('lfEnd').value=s;lfColor='g';renderLfColors();
  swapSheets();openSheet('leaveFormSheet');setTimeout(()=>$('lfTitle').focus(),60);
}
on('lfCancel','click',closeSheets);
on('lfSave','click',()=>{
  const t=cleanTxt($('lfTitle').value.trim())||'إجازة';let s=$('lfStart').value,e=$('lfEnd').value;
  if(!s||!e){toast('حدّد تاريخ البداية والنهاية');return;}
  if(s>e){const tmp=s;s=e;e=tmp;}
  userLeaves.push({s,e,t,c:lfColor});
  if(!saveUserList('userLeaves',userLeaves)){userLeaves.pop();return;}
  closeSheets();render();toast('أُضيفت الإجازة');
});
function renderMyLeaves(){
  const el=$('myLeaveList');el.innerHTML='';
  if(!userLeaves.length){el.innerHTML='<div class="empty-ev">لا إجازات بعد.<br>اضغط «إضافة إجازة» أو حدّد يومًا واختر «إجازة تبدأ من هنا».</div>';return;}
  userLeaves.slice().sort((a,b)=>a.s.localeCompare(b.s)).forEach(L=>{
    const sp=L.s.split('-').map(Number),ep=L.e.split('-').map(Number);
    const sdt=dayUTC(sp[0],sp[1]-1,sp[2]),edt=dayUTC(ep[0],ep[1]-1,ep[2]);
    const sh=gregToHijri(sdt),eh=gregToHijri(edt);
    const days=Math.round((edt-sdt)/86400000)+1;
    const row=document.createElement('div');row.className='ev';
    row.innerHTML='<div class="badge" style="background:'+lcol(L.c).soft+';color:'+lcol(L.c).ink+'"><div class="d">'+days+'</div><div class="mo">يوم</div></div>'+
      '<div class="meta" style="flex:1"><div class="t">'+esc(L.t)+'</div><div class="s">'+sdt.getUTCDate()+' '+GMONTHS[sdt.getUTCMonth()].slice(0,3)+' – '+edt.getUTCDate()+' '+GMONTHS[edt.getUTCMonth()].slice(0,3)+' '+edt.getUTCFullYear()+' · '+arNum(sh.d)+' '+HMONTHS[sh.m-1].split(' ')[0]+' – '+arNum(eh.d)+' '+HMONTHS[eh.m-1].split(' ')[0]+' هـ</div></div>'+
      '<button class="del" aria-label="حذف">'+ic('trash',{size:20})+'</button>';
    row.querySelector('.del').setAttribute('aria-label','حذف «'+L.t+'»');
    row.querySelector('.del').addEventListener('click',()=>{
      const before=userLeaves;userLeaves=userLeaves.filter(x=>x!==L);
      if(!saveUserList('userLeaves',userLeaves)){userLeaves=before;return;}
      const at=[...$('myLeaveList').querySelectorAll('.del')].indexOf(row.querySelector('.del'));
      renderMyLeaves();render();focusAfterDelete('myLeaveList','myLeaveH',at);});
    el.appendChild(row);
  });
}
on('rowMyLeaves','click',()=>{swapSheets();renderMyLeaves();openSheet('myLeaveSheet');});
on('myLeaveClose','click',closeSheets);
on('leaveAddBtn','click',()=>openLeaveForm(null));
on('dsAddLeaveBtn','click',()=>{if(sheetDay)openLeaveForm(isoKey(sheetDay.dt));});

/* export displayed year as ICS */
function exportYearICS(){
  const hijri=refIsHijri();let label,evlist=[];
  const collect=(greg,h)=>{const evs=eventsFor(h,greg);if(evs.length){
    const hl=arNum(h.d)+' '+HMONTHS[h.m-1]+' '+arNum(h.y)+' هـ';
    evs.forEach(e=>evlist.push({greg,summary:e.label,desc:hl}));}};
  if(hijri){const hy=gregToHijri(focal).y;label=arNum(hy)+'هـ';
    for(let m=1;m<=12;m++)buildMonth(hy,m).days.forEach(o=>collect(o.greg,{d:o.hd,m,y:hy}));}
  else{const gy=focal.getUTCFullYear();label=gy+'م';
    for(let m0=0;m0<12;m0++)buildGregMonth(gy,m0).days.forEach(dt=>collect(dt,gregToHijri(dt)));}
  // include leaves overlapping the displayed span (as multi-day events)
  let spanS,spanE;
  if(hijri){const hy=gregToHijri(focal).y;spanS=isoKey(firstGregOfHijri(hy,1));const lm=buildMonth(hy,12);spanE=isoKey(lm.days[lm.days.length-1].greg);}
  else{const gy=focal.getUTCFullYear();spanS=gy+'-01-01';spanE=gy+'-12-31';}
  userLeaves.forEach(L=>{if(L.e>=spanS&&L.s<=spanE){
    const sp=L.s.split('-').map(Number),ep=L.e.split('-').map(Number);
    evlist.push({greg:dayUTC(sp[0],sp[1]-1,sp[2]),end:dayUTC(ep[0],ep[1]-1,ep[2]),summary:L.t,desc:'إجازة'});}});
  if(!evlist.length){toast('لا مناسبات للتصدير');return;}
  shareOrDownloadICS('hijri-'+label+'.ics',buildICS(evlist))
    .then(ok=>{if(ok)toast('تم تجهيز '+evlist.length+' مناسبة');});
}
on('rowExport','click',exportYearICS);

/* ---------- date converter / calculator ---------- */
function fillConvMonths(){const s=$('convHM');if(s.options.length)return;
  for(let m=1;m<=12;m++){const o=document.createElement('option');o.value=m;o.textContent=HMONTHS[m-1];s.appendChild(o);}}
function convFromGreg(){const v=$('convG').value;const out=$('convGOut');
  if(!v){out.className='conv-out empty';out.textContent='اختر تاريخًا ميلاديًا';return;}
  const p=v.split('-').map(Number);const dt=dayUTC(p[0],p[1]-1,p[2]);const h=gregToHijri(dt);
  out.className='conv-out';out.textContent=WDAYS[dt.getUTCDay()]+' · '+arNum(h.d)+' '+HMONTHS[h.m-1]+' '+arNum(h.y)+' هـ';}
function convFromHijri(){const y=parseInt($('convHY').value,10),m=parseInt($('convHM').value,10),d=parseInt($('convHD').value,10);
  const out=$('convHOut');
  if(!y||!m||!d){out.className='conv-out empty';out.textContent='أدخل تاريخًا هجريًا';return;}
  if(d<1||d>30){out.className='conv-out empty';out.textContent='اليوم بين ١ و ٣٠';return;}
  if(y<1300||y>1600){out.className='conv-out empty';out.textContent='السنة بين ١٣٠٠ و ١٦٠٠ هـ';return;}   // the Umm al-Qura table's range
  const dt=hijriToGreg(y,m,d);const chk=gregToHijri(dt);
  if(chk.y!==y||chk.m!==m||chk.d!==d){out.className='conv-out empty';out.textContent='تاريخ غير موجود في هذا الشهر';return;}
  out.className='conv-out';out.textContent=WDAYS[dt.getUTCDay()]+' · '+dt.getUTCDate()+' '+GMONTHS[dt.getUTCMonth()]+' '+dt.getUTCFullYear()+' م';}
function convDiff(){const a=$('convD1').value,b=$('convD2').value;const out=$('convDOut');
  if(!a||!b){out.className='conv-out empty';out.textContent='حدّد التاريخين';return;}
  const pa=a.split('-').map(Number),pb=b.split('-').map(Number);
  const da=Date.UTC(pa[0],pa[1]-1,pa[2]),db=Date.UTC(pb[0],pb[1]-1,pb[2]);
  const days=Math.round((db-da)/86400000);const abs=Math.abs(days);
  const word=n=>n===1?'يوم':n===2?'يومين':(n>=3&&n<=10)?'أيام':'يومًا';
  let extra='';
  if(abs>=30){const mo=Math.floor(abs/30.4375);const rem=abs-Math.round(mo*30.4375);
    extra=' · ≈ '+arNum(mo)+' '+(mo===1?'شهر':mo===2?'شهرين':(mo>=3&&mo<=10)?'أشهر':'شهرًا')+(rem>0?' و'+arNum(rem)+' '+word(rem):'');}
  const dir=days===0?'اليوم نفسه':(days>0?'فرق':'فرق (سابق)');
  out.className='conv-out';out.textContent=(days===0?'اليوم نفسه (٠ يوم)':(arNum(abs)+' '+word(abs)+extra));}
function openConverter(){closeSheets();fillConvMonths();
  const t=dayUTC(today.getFullYear(),today.getMonth(),today.getDate());
  $('convG').value=isoKey(t);$('convHY').value=cur.y;$('convHM').value=cur.m;$('convHD').value=cur.d;
  $('convD1').value=isoKey(t);$('convD2').value=isoKey(t);
  convFromGreg();convFromHijri();convDiff();openSheet('convSheet');}
on('rowConvert','click',openConverter);
(function(){var b=document.getElementById('btnConvert');if(b)b.addEventListener('click',openConverter);})();
on('convClose','click',closeSheets);
on('convG','change',convFromGreg);
['convHY','convHM','convHD'].forEach(id=>on(id,'input',convFromHijri));
['convD1','convD2'].forEach(id=>on(id,'change',convDiff));
$('convSeg').querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{
  $('convSeg').querySelectorAll('button').forEach(x=>x.classList.remove('on'));b.classList.add('on');
  const c=b.dataset.c;$('paneConv').classList.toggle('on',c==='conv');$('paneDiff').classList.toggle('on',c==='diff');pressSeg($('convSeg'));}));
pressSeg($('convSeg'));
function norm(s){return String(s).toLowerCase()
  .replace(/[\u064B-\u0652\u0670]/g,'').replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه')
  .replace(/\s+/g,' ').trim();}
let searchIndex=[];
function buildSearchIndex(){
  const idx=[],seen=new Set();
  const add=(greg,h)=>{eventsFor(h,greg).forEach(e=>{const key=gkey(greg)+'|'+e.label;
    if(seen.has(key))return;seen.add(key);idx.push({greg:new Date(greg.getTime()),h,label:e.label,type:e.type});});};
  if(refIsHijri()){const hy=gregToHijri(focal).y;for(let m=1;m<=12;m++)buildMonth(hy,m).days.forEach(o=>add(o.greg,{d:o.hd,m,y:hy}));}
  else{const gy=focal.getUTCFullYear();for(let m0=0;m0<12;m0++)buildGregMonth(gy,m0).days.forEach(dt=>add(dt,gregToHijri(dt)));}
  userEvents.forEach(u=>{const p=u.d.split('-').map(Number);const dt=dayUTC(p[0],p[1]-1,p[2]);const key=gkey(dt)+'|'+u.t;
    if(!seen.has(key)){seen.add(key);idx.push({greg:dt,h:gregToHijri(dt),label:u.t,type:'u'});}});
  userLeaves.forEach(L=>{const p=L.s.split('-').map(Number);const dt=dayUTC(p[0],p[1]-1,p[2]);
    idx.push({greg:dt,h:gregToHijri(dt),label:L.t,type:'u',leave:true});});
  searchIndex=idx;
}
function renderSearch(q){
  const el=$('searchResults');el.innerHTML='';const nq=norm(q);
  let list=nq?searchIndex.filter(e=>norm(e.label).includes(nq)):searchIndex;
  list=list.slice().sort((a,b)=>a.greg-b.greg).slice(0,60);
  if(!list.length){el.innerHTML='<div class="empty-ev">'+(nq?'لا نتائج مطابقة':'اكتب للبحث في مناسبات السنة المعروضة')+'</div>';return;}
  list.forEach(e=>{const dt=e.greg,h=e.h;const dc=daysCounter(dt);
    const row=document.createElement('div');row.className='ev';
    row.innerHTML='<div class="badge '+e.type+'"><div class="d">'+arNum(h.d)+'</div><div class="mo">'+HMONTHS[h.m-1].split(' ')[0]+'</div></div>'+
      '<div class="meta" style="flex:1"><div class="t">'+(e.leave?ic('palm',{size:16})+' ':'')+esc(e.label)+'</div><div class="s">'+WDAYS[dt.getUTCDay()]+' · '+dt.getUTCDate()+' '+GMONTHS[dt.getUTCMonth()]+' '+dt.getUTCFullYear()+'</div>'+
      '<span class="daycount '+dc.cls+'">'+dc.t+'</span></div>';
    rowButton(row,'sr:'+gkey(dt)+':'+e.label,(e.leave?'إجازة: ':'')+e.label,h,dt,dc);
    row.addEventListener('click',()=>{focal=new Date(dt.getTime());mode='month';selKey=gkey(dt);swapSheets();render();openDay(h,dt,eventsFor(h,dt));});
    el.appendChild(row);});
}
function openSearch(){buildSearchIndex();$('searchInput').value='';renderSearch('');openSheet('searchSheet');setTimeout(()=>$('searchInput').focus(),60);}
$('btnSearch').addEventListener('click',openSearch);
$('searchInput').addEventListener('input',()=>renderSearch($('searchInput').value));
$('searchClose').addEventListener('click',closeSheets);

/* ---------- offline service worker (only when hosted over http/https; the Android app ships without sw.js) ---------- */
if(!IS_NATIVE && 'serviceWorker' in navigator && location.protocol.indexOf('http')===0){
  navigator.serviceWorker.register('sw.js').catch(()=>{});
}

/* ---------- sheets ---------- */
const SHEET_IDS=['daySheet','pickSheet','myEvSheet','searchSheet','myLeaveSheet','leaveFormSheet','convSheet'];
let sheetPushed=false, ignorePop=false;
let curTab='today', tabPushed=false;
/* focus and the page behind a sheet: an opening sheet takes focus (its heading), everything behind it goes inert,
   and closing hands focus back to whatever opened it (or to its successor, if a re-render replaced it).
   notify.js's alarm sheet uses the same rules through window.TQLayer and sits above the app sheets. */
const HAS_INERT='inert' in HTMLElement.prototype;
let sheetOpener=null,layer=null,layerOpener=null,layerPushed=false;
function setInert(el,on){if(!el)return;
  if(on){el.setAttribute('inert','');if(!HAS_INERT)el.setAttribute('aria-hidden','true');}
  else{el.removeAttribute('inert');if(!HAS_INERT)el.removeAttribute('aria-hidden');}}
function syncInert(){
  const sheetOn=$('scrim').classList.contains('on'),top=!!layer;
  setInert(document.querySelector('.app'),sheetOn||top);setInert($('tabbar'),sheetOn||top);
  SHEET_IDS.forEach(id=>{const s=$(id);if(s)setInert(s,top||!s.classList.contains('on'));});
}
function focusable(el){return !!(el&&el.isConnected&&el.getClientRects().length&&!el.closest('[inert]'));}
function focusInto(box){if(!box)return;const t=box.querySelector('h2')||box;
  if(!t.hasAttribute('tabindex'))t.setAttribute('tabindex','-1');try{t.focus({preventScroll:true});}catch(e){}}
function snapOpener(){const a=document.activeElement;
  return (a&&a!==document.body&&!a.closest('.sheet,.as-card'))?{el:a,fk:(a.dataset&&a.dataset.fk)||''}:null;}
function restoreFocus(o){
  let t=o&&o.el;
  if(!focusable(t)&&o&&o.fk)t=[...document.querySelectorAll('[data-fk="'+CSS.escape(o.fk)+'"]')].find(focusable);   // re-rendered
  if(!focusable(t)){const sc=document.querySelector('.screen.on');t=sc&&(sc.querySelector('.cell.sel')||sc.querySelector('h1'));
    if(t&&!t.matches('button,[tabindex]'))t.setAttribute('tabindex','-1');}
  if(t&&t.classList.contains('oc')){t.closest('.ov').querySelectorAll('.oc[tabindex="0"]').forEach(x=>x.tabIndex=-1);t.tabIndex=0;}   // keep the matrix's single tab stop
  if(focusable(t))try{t.focus({preventScroll:true});}catch(e){}
}
function hideAllSheets(){const was=$('scrim').classList.contains('on');
  $('scrim').classList.remove('on');SHEET_IDS.forEach(id=>$(id).classList.remove('on'));syncInert();
  if(was&&!layer){const o=sheetOpener;sheetOpener=null;restoreFocus(o);}}
function openSheet(id){if(!$('scrim').classList.contains('on'))sheetOpener=snapOpener();
  $('scrim').classList.add('on');$(id).classList.add('on');syncInert();focusInto($(id));
  if(!sheetPushed){sheetPushed=true;try{history.pushState({hcsheet:1},'');}catch(e){}}}
window.TQLayer={
  open(box,dismiss){                       // again while open: swaps in the redrawn card, no second history entry
    if(!layer){layerOpener=snapOpener();if(!layerPushed){layerPushed=true;try{history.pushState({hclayer:1},'');}catch(e){}}}
    layer={box,dismiss};syncInert();focusInto(box);},
  close(){if(!layer)return;layer=null;syncInert();
    if(layerPushed){layerPushed=false;if(history.state&&history.state.hclayer){ignorePop=true;try{history.back();}catch(e){ignorePop=false;}}}
    const o=layerOpener;layerOpener=null;
    if($('scrim').classList.contains('on'))focusInto(document.querySelector('.sheet.on'));else restoreFocus(o);}
};
/* Escape closes the top sheet; Tab stays inside it (the fallback where inert is unsupported, and tidy where it is) */
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'||e.key==='Esc'){
    if(layer){e.preventDefault();layer.dismiss();}
    else if($('scrim').classList.contains('on')){e.preventDefault();closeSheets();}
    return;
  }
  if(e.key!=='Tab')return;
  const box=layer?layer.box:document.querySelector('.sheet.on');if(!box)return;
  const f=[...box.querySelectorAll('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')].filter(x=>!x.disabled&&focusable(x));
  if(!f.length){e.preventDefault();return;}
  const i=f.indexOf(document.activeElement);
  if(e.shiftKey&&(i<=0)){e.preventDefault();f[f.length-1].focus();}
  else if(!e.shiftKey&&(i===-1||i===f.length-1)){e.preventDefault();f[0].focus();}
});
/* go from one sheet straight to another: hide it but keep its history entry for the next sheet.
   closeSheets() + openSheet() raced history.back() against pushState, so Android back later left the app. */
function swapSheets(){flushNotes();hideAllSheets();}
function closeSheets(){flushNotes();if(typeof qbStop==="function"&&curTab!=='qibla')qbStop();hideAllSheets();
  if(sheetPushed){sheetPushed=false; if(history.state&&history.state.hcsheet){ignorePop=true;try{history.back();}catch(e){ignorePop=false;}}}}
window.addEventListener('popstate',function(){
  if(ignorePop){ignorePop=false;return;}
  if(layer){layerPushed=false;layer.dismiss();return;}            // Android back closes the alarm sheet first
  if(sheetPushed||$('scrim').classList.contains('on')){sheetPushed=false;hideAllSheets();return;}
  if(curTab!=='today'){tabPushed=false;showTab('today',true);}   // Android back from a tab goes to «اليوم»
});
$('scrim').addEventListener('click',closeSheets);
document.querySelectorAll('.sheet-x').forEach(b=>b.addEventListener('click',closeSheets));
$('dsClose').addEventListener('click',closeSheets);

/* ---- prayer-times settings ---- */
function prayerSubLabel(){const el=$('prayerSub');if(!el)return;const c=prayCoords();const mn=(Pray.METHODS[S.prMethod]||Pray.METHODS.umalqura).n;el.textContent=S.prOn?(c.n+' · '+mn):'مغلقة';}
(function(){
  const citySel=$('prCity');if(citySel && !citySel.options.length){
    Pray.CITY_ORDER.forEach(k=>{const o=document.createElement('option');o.value=k;o.textContent=Pray.CITIES[k].n;citySel.appendChild(o);});
    const og=document.createElement('option');og.value='gps';og.textContent='موقعي (GPS)';citySel.appendChild(og);
    const oc=document.createElement('option');oc.value='custom';oc.textContent='إحداثيات يدوية';citySel.appendChild(oc);
  }
  const mSel=$('prMethod');if(mSel && !mSel.options.length){
    Pray.METHOD_ORDER.forEach(k=>{const o=document.createElement('option');o.value=k;o.textContent=Pray.METHODS[k].n;mSel.appendChild(o);});
  }
  function syncRows(){$('prGpsRow').style.display=(S.prCity==='gps')?'flex':'none';$('prCustomRow').style.display=(S.prCity==='custom')?'flex':'none';
    if(S.prCity==='gps')$('prCoordLbl').textContent=(S.prLat&&S.prLng)?(S.prLat.toFixed(4)+' , '+S.prLng.toFixed(4)):'لم تُحدَّد بعد';}
  function applyInputs(){const on=$('prOn');if(on)on.checked=S.prOn;if(citySel)citySel.value=S.prCity;if(mSel)mSel.value=S.prMethod;
    const a=$('prAsr');if(a)a.value=S.prAsr;const fa=$('prFirstAdhan');if(fa)fa.value=String(S.firstAdhanMin);const la=$('prLat'),ln=$('prLng');if(la)la.value=S.prLat;if(ln)ln.value=S.prLng;syncRows();}
  applyInputs();   // prayer settings now live on the Settings screen
  const fa=$('prFirstAdhan');if(fa)fa.addEventListener('change',()=>{S.firstAdhanMin=parseInt(fa.value,10)||30;store.set('firstAdhanMin',S.firstAdhanMin);prayerSettingsChanged();});
  const pp=$('prPre');if(pp){pp.value=String(S.preAdhanMin);pp.addEventListener('change',()=>{S.preAdhanMin=parseInt(pp.value,10)||0;store.set('preAdhanMin',S.preAdhanMin);prayerSettingsChanged();});}
  const ps=$('prSound');if(ps){ps.value=S.prSound;ps.addEventListener('change',()=>{S.prSound=ps.value;store.set('prSound',S.prSound);prayerSettingsChanged();});}
  const pd=$('prDays');if(pd){pd.checked=!!S.prDays;pd.addEventListener('change',()=>{S.prDays=pd.checked;store.set('prDays',S.prDays);prayerSettingsChanged();});}
  const rq=$('rowQibla');if(rq)rq.addEventListener('click',openQibla);
  const rpe=$('rowPrayerExport');if(rpe)rpe.addEventListener('click',exportPrayerICS);
  const on=$('prOn');if(on)on.addEventListener('change',()=>{S.prOn=on.checked;store.set('prOn',S.prOn);prayerSubLabel();render();prayerSettingsChanged();});
  if(citySel)citySel.addEventListener('change',()=>{S.prCity=citySel.value;store.set('prCity',S.prCity);
    if(citySel.value!=='gps'&&citySel.value!=='custom'){const c=Pray.CITIES[citySel.value];S.prLat=c.lat;S.prLng=c.lng;store.set('prLat',c.lat);store.set('prLng',c.lng);}
    syncRows();prayerSubLabel();render();prayerSettingsChanged();});
  if(mSel)mSel.addEventListener('change',()=>{S.prMethod=mSel.value;store.set('prMethod',S.prMethod);prayerSubLabel();render();prayerSettingsChanged();});
  const a=$('prAsr');if(a)a.addEventListener('change',()=>{S.prAsr=a.value;store.set('prAsr',S.prAsr);render();prayerSettingsChanged();});
  const la=$('prLat'),ln=$('prLng');
  function readCoord(){const x=parseFloat(la.value),y=parseFloat(ln.value);
    if(!isNaN(x)&&(x<-90||x>90)){toast('خط العرض بين ‎-٩٠ و ٩٠');la.value=S.prLat;return;}     // out-of-range coordinates give no prayer times at all
    if(!isNaN(y)&&(y<-180||y>180)){toast('خط الطول بين ‎-١٨٠ و ١٨٠');ln.value=S.prLng;return;}
    if(!isNaN(x)){S.prLat=x;store.set('prLat',x);}if(!isNaN(y)){S.prLng=y;store.set('prLng',y);}render();prayerSettingsChanged();}
  if(la)la.addEventListener('change',readCoord);if(ln)ln.addEventListener('change',readCoord);
  const gb=$('prGpsBtn');if(gb)gb.addEventListener('click',()=>{
    if(!navigator.geolocation){toast('تحديد الموقع غير مدعوم');return;}
    gb.innerHTML='<span>…</span>';
    navigator.geolocation.getCurrentPosition(p=>{S.prLat=p.coords.latitude;S.prLng=p.coords.longitude;
      store.set('prLat',S.prLat);store.set('prLng',S.prLng);$('prCoordLbl').textContent=S.prLat.toFixed(4)+' , '+S.prLng.toFixed(4);
      gb.innerHTML=ic('gps')+'<span>تحديث</span>';prayerSubLabel();render();prayerSettingsChanged();toast('تم تحديد موقعك');},
      err=>{gb.innerHTML=ic('gps')+'<span>تحديد</span>';
        toast(err&&err.code===1?'إذن الموقع مرفوض، فعّله للتطبيق من إعدادات الجوال':err&&err.code===3?'تأخر تحديد الموقع، جرّب مرة ثانية في مكان مكشوف':'تعذّر تحديد الموقع');},
      {enableHighAccuracy:true,timeout:15000,maximumAge:600000});
  });
  prayerSubLabel();
})();
function refreshCounts(){
  $('myEvCount').textContent=userEvents.length?userEvents.length+' مناسبة محفوظة':'إضافة وحذف مناسباتك الخاصة';
  $('myLeaveCount').textContent=userLeaves.length?userLeaves.length+' إجازة محفوظة':'فترات إجازة ممتدّة (من–إلى)';
}

/* ---------- tabs ---------- */
function showTab(t,fromPop){
  if(!document.getElementById('tabbar'))return;
  if(t===curTab){window.scrollTo(0,0);return;}
  if(curTab==='qibla'&&typeof qbStop==='function')qbStop();
  curTab=t;
  document.querySelectorAll('.screen').forEach(sc=>sc.classList.toggle('on',sc.dataset.tab===t));
  document.querySelectorAll('#tabbar .tab').forEach(b=>{const on=b.dataset.tab===t;b.classList.toggle('on',on);if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
  window.scrollTo(0,0);
  if(t==='events')refreshCounts();
  if(t==='settings'){const r=$('rowAlarmSetup');if(r)r.hidden=typeof window.__alarmSetup!=='function';}
  if(t==='qibla'){qbHeading=null;qbRender();qbStart();}
  // Android back: from any tab go to «اليوم» first
  if(!fromPop){
    if(t!=='today'&&!tabPushed){tabPushed=true;try{history.pushState({hctab:1},'');}catch(e){}}
    else if(t==='today'&&tabPushed){tabPushed=false;if(history.state&&history.state.hctab){ignorePop=true;try{history.back();}catch(e){ignorePop=false;}}}
  }
}
document.querySelectorAll('#tabbar .tab').forEach(b=>b.addEventListener('click',()=>{closeSheets();showTab(b.dataset.tab);}));
(function(){const pp=$('prayPrompt');if(pp)pp.addEventListener('click',()=>showTab('settings'));
  const cc=$('cityChip');if(cc)cc.addEventListener('click',()=>{showTab('settings');const s=$('prCity');if(s)setTimeout(()=>s.focus(),60);});
  const ra=$('rowAlarmSetup');if(ra)ra.addEventListener('click',()=>{if(typeof window.__alarmSetup==='function')window.__alarmSetup();});
  const ep=$('evPrev'),en=$('evNext');if(ep)ep.addEventListener('click',()=>{if(mode==='year'){mode='month';}shift(-1);});
  if(en)en.addEventListener('click',()=>{if(mode==='year'){mode='month';}shift(1);});})();
/* next few events from today, for the «اليوم» screen */
function renderUpcoming(){
  const el=$('upList');if(!el)return;el.innerHTML='';
  const base=dayUTC(today.getFullYear(),today.getMonth(),today.getDate());let n=0;
  for(let i=0;i<=400&&n<5;i++){
    const dt=new Date(base.getTime()+i*86400000);const h=gregToHijri(dt);const evs=eventsFor(h,dt);
    evs.forEach(e=>{if(n>=5)return;n++;
      const row=document.createElement('div');row.className='ev';const dc=daysCounter(dt);
      row.innerHTML='<div class="badge '+e.type+'"><div class="d">'+arNum(h.d)+'</div><div class="mo">'+HMONTHS[h.m-1].split(' ')[0]+'</div></div>'+
        '<div class="meta"><div class="t">'+(e.leave?ic('palm',{size:16})+' ':'')+esc(e.label)+'</div><div class="s">'+WDAYS[dt.getUTCDay()]+' · '+dt.getUTCDate()+' '+GMONTHS[dt.getUTCMonth()]+' '+dt.getUTCFullYear()+'</div>'+
        '<span class="daycount '+dc.cls+'">'+dc.t+'</span></div>';
      rowButton(row,'up:'+gkey(dt)+':'+n,(e.leave?'إجازة: ':'')+e.label,h,dt,dc);
      row.addEventListener('click',()=>{focal=dt;mode='month';selKey=gkey(dt);render();openDay(h,dt,evs);});   // keep the calendar on that month
      el.appendChild(row);});
  }
  if(!n)el.innerHTML='<div class="empty-ev">لا مناسبات قادمة</div>';
}

/* ---------- nav ---------- */
let calDir=0; // set by shift(); renderMonth plays a short slide in that direction
function shift(d){
  calDir=d;
  if(mode==='year'){
    if(refIsHijri()){const hy=gregToHijri(focal).y;focal=firstGregOfHijri(hy+d,1);}
    else focal=dayUTC(focal.getUTCFullYear()+d,0,1);
    selKey=null;render();return;
  }
  if(refIsHijri()){const h=gregToHijri(focal);let m=h.m+d,y=h.y;if(m<1){m=12;y--;}if(m>12){m=1;y++;}focal=firstGregOfHijri(y,m);}
  else focal=dayUTC(focal.getUTCFullYear(),focal.getUTCMonth()+d,1);
  selKey=null;render();
}
function setRef(r){
  if(r===ref)return; ref=r;store.set('ref',r);
  document.querySelectorAll('#refSeg button').forEach(b=>b.classList.toggle('on',b.dataset.r===r));pressSeg($('refSeg'));
  render();
}
document.querySelectorAll('#refSeg button').forEach(b=>{
  b.classList.toggle('on',b.dataset.r===ref);
  b.addEventListener('click',()=>setRef(b.dataset.r));
});
pressSeg($('refSeg'));
$('viewToggle').addEventListener('click',()=>{mode=(mode==='month'?'year':'month');render();});
$('prevBtn').addEventListener('click',()=>shift(-1));
$('nextBtn').addEventListener('click',()=>shift(1));
/* ---------- date picker ---------- */
let pickYear=0;
function openPicker(){
  const hijri=refIsHijri();
  pickYear = hijri ? gregToHijri(focal).y : focal.getUTCFullYear();
  $('pickTitle').textContent = hijri ? 'انتقل إلى تاريخ هجري' : 'انتقل إلى تاريخ ميلادي';
  $('pyEra').textContent = hijri ? 'هـ' : 'م';
  renderPicker();
  openSheet('pickSheet');
}
function renderPicker(){
  const hijri=refIsHijri();
  $('pyInput').value=pickYear;
  const names=hijri?HMONTHS:GMONTHS;
  const curM = hijri ? gregToHijri(focal).m-1 : focal.getUTCMonth();
  const curY = hijri ? gregToHijri(focal).y : focal.getUTCFullYear();
  const mg=$('pickMonths');mg.innerHTML='';
  names.forEach((nm,i)=>{
    const b=document.createElement('button');
    b.textContent=nm;
    if(i===curM && +pickYear===curY){b.classList.add('cur');b.setAttribute('aria-current','true');}
    b.addEventListener('click',()=>{
      const y=parseInt($('pyInput').value,10)||pickYear;
      focal = hijri ? firstGregOfHijri(y,i+1) : dayUTC(y,i,1);
      if(mode!=='year')mode='month';
      selKey=null;closeSheets();render();
    });
    mg.appendChild(b);
  });
}
$('pyMinus').addEventListener('click',()=>{pickYear=(parseInt($('pyInput').value,10)||pickYear)-1;renderPicker();});
$('pyPlus').addEventListener('click',()=>{pickYear=(parseInt($('pyInput').value,10)||pickYear)+1;renderPicker();});
$('pyInput').addEventListener('change',()=>{pickYear=parseInt($('pyInput').value,10)||pickYear;renderPicker();});
$('todayBtn').addEventListener('click',()=>{focal=dayUTC(today.getFullYear(),today.getMonth(),today.getDate());selKey=todayKey;render();});
$('monthLabel').addEventListener('click',openPicker);

/* swipe */
let tx=0;const cal=$('cal');
cal.addEventListener('touchstart',e=>tx=e.touches[0].clientX,{passive:true});
cal.addEventListener('touchend',e=>{const dx=e.changedTouches[0].clientX-tx;if(Math.abs(dx)>55){shift(dx>0?-1:1);}},{passive:true});
const yg=$('yearGrid');
yg.addEventListener('touchstart',e=>tx=e.touches[0].clientX,{passive:true});
yg.addEventListener('touchend',e=>{if(yearMode==='matrix')return;const dx=e.changedTouches[0].clientX-tx;if(Math.abs(dx)>55){shift(dx>0?-1:1);}},{passive:true});

/* swipe a sheet downward to close it */
function attachSheetDrag(sheet){
  let sy=null,drag=false,dy=0;
  sheet.addEventListener('touchstart',e=>{
    if(e.touches.length!==1){sy=null;return;}
    sy=e.touches[0].clientY;drag=false;dy=0;
  },{passive:true});
  sheet.addEventListener('touchmove',e=>{
    if(sy===null)return;
    const d=e.touches[0].clientY-sy;
    if(!drag){
      if(d>6 && sheet.scrollTop<=0)drag=true;          // pulling sheet down from top
      else if(d<-2 || sheet.scrollTop>0){sy=null;return;} // user is scrolling content
      else return;
    }
    dy=Math.max(0,d);
    sheet.style.transition='none';
    sheet.style.transform='translateY('+dy+'px)';
    e.preventDefault();
  },{passive:false});
  function settle(){
    sheet.style.transition='';
    if(dy>90){sheet.style.transform='';closeSheets();}
    else sheet.style.transform='';
    sy=null;drag=false;dy=0;
  }
  sheet.addEventListener('touchend',settle,{passive:true});
  sheet.addEventListener('touchcancel',settle,{passive:true});
}
SHEET_IDS.forEach(id=>{const el=$(id);if(el)attachSheetDrag(el);});

/* settings handlers */
document.querySelectorAll('#themeSeg button').forEach(b=>b.addEventListener('click',()=>{
  document.querySelectorAll('#themeSeg button').forEach(x=>x.classList.remove('on'));
  b.classList.add('on');pressSeg($('themeSeg'));S.theme=b.dataset.t;store.set('theme',S.theme);applyTheme();
}));
document.querySelectorAll('#themeSeg button').forEach(b=>{if(b.dataset.t===S.theme)b.classList.add('on');else b.classList.remove('on');});pressSeg($('themeSeg'));
function bind(id,key){const el=$(id);el.checked=S[key];el.addEventListener('change',()=>{S[key]=el.checked;store.set(key,S[key]);render();});}
bind('optFest','fest');bind('optPay','pay');bind('optNat','nat');bind('optGreg','greg');bind('optSchool','school');bind('optSalaryShift','salaryShift');
(function(){var sd=$('optSalaryDay');if(sd){sd.value=S.salaryDay;sd.addEventListener('change',function(){var v=parseInt(sd.value,10);if(isNaN(v))v=25;v=Math.min(28,Math.max(1,v));sd.value=v;S.salaryDay=v;store.set('salaryDay',v);render();});}})();
(function(){var r=$('optReminder');if(r){r.value=S.reminder;r.addEventListener('change',function(){S.reminder=r.value;store.set('reminder',r.value);});}})();

if(!HIJRI_OK&&window.__showRecovery)window.__showRecovery(null,{notice:true,title:'التقويم الهجري غير مدعوم على هذا الجهاز',
  body:'متصفح الجوال لا يدعم تقويم أم القرى، فقد لا تكون التواريخ الهجرية صحيحة. حدّث «Android System WebView» أو المتصفح من المتجر.'});
try{render();}catch(e){if(window.__showRecovery)window.__showRecovery(e);}   // a failed first render shows the recovery card, and the rest still starts
if(cur.y===gregToHijri(dayUTC(today.getFullYear(),today.getMonth(),today.getDate())).y)selKey=null;
/* ---------- Ramadan mode: suhoor / iftar countdown in the today card ---------- */
function ramadanLine(){
  const cn=cityNow();const y=cn.getUTCFullYear(),m=cn.getUTCMonth(),d=cn.getUTCDate();
  const dt=dayUTC(y,m,d);const h=gregToHijri(dt);
  const nowH=cn.getUTCHours()+cn.getUTCMinutes()/60;
  const t=prayerTimesFor(h,dt);
  const tm=new Date(dt.getTime()+86400000);const h2=gregToHijri(tm);
  const fmtLeft=mins=>{mins=Math.max(0,Math.round(mins));return mins>=60?arNum(Math.floor(mins/60))+':'+arNum(String(mins%60).padStart(2,'0')):arNum(mins)+' دقيقة';};
  if(h.m===9&&nowH<t.maghrib){
    if(nowH<t.fajr)return '<div class="tc-ramadan"><span>'+ic('crescent',{size:18})+'الإمساك (الفجر) '+fmtPray(t.fajr)+'</span><span>بعد '+fmtLeft((t.fajr-nowH)*60)+'</span></div>';
    return '<div class="tc-ramadan"><span>'+ic('crescent',{size:18})+'الإفطار '+fmtPray(t.maghrib)+'</span><span>بعد '+fmtLeft((t.maghrib-nowH)*60)+'</span></div>';
  }
  if(h2.m===9&&nowH>=t.maghrib){            // the night before a Ramadan day: next suhoor
    const t2=prayerTimesFor(h2,tm);
    return '<div class="tc-ramadan"><span>'+ic('crescent',{size:18})+'السحور · الإمساك '+fmtPray(t2.fajr)+'</span><span>بعد '+fmtLeft((24-nowH+t2.fajr)*60)+'</span></div>';
  }
  return '';
}

/* ---------- Qibla compass ----------
   Sensor events only store the raw heading; one requestAnimationFrame loop smooths it on a continuous
   (unwrapped) angle so 359°→1° never spins the dial the long way, and text is written only when it changes. */
let qbHeading=null,qbListening=false;
const QB={bearing:0,dist:0,built:false,raw:null,disp:null,raf:0,aligned:false,txt:{},noSensorT:0,said:{al:false,dir:'',b:-1,at:0}};
/* screen readers: the on-screen text follows every degree; the live region speaks only the alignment and, while turning,
   at most every 4 s and only when the direction or the 15° step changes */
function qbSay(v){const el=$('qbLive');if(el)el.textContent=v;}
function qbAnnounce(al,diff,ad){const s=QB.said,now=Date.now();
  if(al){if(!s.al){s.al=true;s.at=now;qbSay('أنت باتجاه القبلة');}return;}
  const dir=diff>0?'يمينًا':'يسارًا',b=Math.round(ad/15);
  if((s.al&&now-s.at>=1500)||(!s.al&&now-s.at>=4000&&(dir!==s.dir||b!==s.b))){s.al=false;s.dir=dir;s.b=b;s.at=now;qbSay('أدر '+dir+' '+arNum(Math.round(ad))+' درجة');}}
function qbSet(id,v){if(QB.txt[id]===v)return;QB.txt[id]=v;const el=$(id);if(el)el.textContent=v;}
function qbBuild(){
  if(QB.built)return;const svg=$('qbSvg');if(!svg)return;
  let s='<circle class="qb-ring" r="150"/>';
  for(let i=0;i<72;i++){const maj=i%6===0,a=i*5*Math.PI/180,r1=146,r0=maj?130:138;
    s+='<line class="qb-tick'+(maj?' maj':'')+'" x1="'+(r0*Math.sin(a)).toFixed(1)+'" y1="'+(-r0*Math.cos(a)).toFixed(1)+'" x2="'+(r1*Math.sin(a)).toFixed(1)+'" y2="'+(-r1*Math.cos(a)).toFixed(1)+'"/>';}
  [['ش',0,' n'],['شر',90,''],['ج',180,''],['غ',270,'']].forEach(l=>{const a=l[1]*Math.PI/180,r=112;
    s+='<text class="qb-let'+l[2]+'" x="'+(r*Math.sin(a)).toFixed(1)+'" y="'+(-r*Math.cos(a)).toFixed(1)+'">'+l[0]+'</text>';});
  s+='<g id="qbNeedle" class="qb-needle"><line class="qb-needle-line" x1="0" y1="-12" x2="0" y2="-128"/>'+
     '<g transform="translate(0 -150)"><g id="qbKaaba"><circle class="qb-kaaba-bg" r="19"/><g transform="translate(-14 -14)">'+ic('kaaba',{size:28})+'</g></g></g></g>'+
     '<circle class="qb-hub" r="9"/>';
  svg.innerHTML=s;QB.built=true;
}
/* bearing and distance once per visit (the city can change between visits) */
function qbRender(){
  qbBuild();
  const c=prayCoords();QB.bearing=qiblaBearing(c.lat,c.lng);QB.dist=kaabaDistanceKm(c.lat,c.lng);
  const nd=$('qbNeedle');if(nd)nd.setAttribute('transform','rotate('+QB.bearing.toFixed(1)+')');
  qbUpright(0);
  QB.raw=null;QB.disp=null;QB.aligned=false;QB.said={al:false,dir:'',b:-1,at:0};qbSay('');
  const dial=$('qbDial');if(dial)dial.style.transform='';
  const cmp=$('qbCompass');if(cmp)cmp.classList.remove('aligned','live');
  qbSet('qbDeg',arNum(Math.round(QB.bearing))+'° من الشمال');
  qbSet('qbMeta',arNum(Math.round(QB.dist).toLocaleString('en-US'))+' كم إلى مكة المكرمة · '+c.n);
  qbSet('qbHint','وجّه أعلى الجوال نحو الشمال، والكعبة على الحلقة تدلّك على القبلة.');
}
/* the Kaaba rides the needle and the dial: turn it back by both so it always stands upright */
function qbUpright(dialDeg){const k=$('qbKaaba');if(k)k.setAttribute('transform','rotate('+(dialDeg-QB.bearing).toFixed(2)+')');}
function qbFrame(){
  QB.raf=0;if(!qbListening||QB.raw==null)return;
  if(QB.disp==null)QB.disp=QB.raw;
  const d=((QB.raw-QB.disp)%360+540)%360-180;               // shortest way round
  QB.disp+=Math.abs(d)<.2?d:d*.22;                           // low-pass on the unwrapped angle
  qbHeading=((QB.disp%360)+360)%360;
  const dial=$('qbDial');if(dial)dial.style.transform='rotate('+(-QB.disp).toFixed(2)+'deg)';
  qbUpright(QB.disp);
  const diff=((QB.bearing-qbHeading)%360+540)%360-180;      // + means turn right
  const ad=Math.abs(diff);
  const al=QB.aligned?ad<7:ad<4.5;                           // a little hysteresis, no flicker at the edge
  if(al!==QB.aligned){QB.aligned=al;const cmp=$('qbCompass');if(cmp)cmp.classList.toggle('aligned',al);
    if(al&&navigator.vibrate){try{navigator.vibrate(20);}catch(e){}}}
  qbSet('qbDeg',al?'أنت باتجاه القبلة':((diff>0?'أدر يمينًا ':'أدر يسارًا ')+arNum(Math.round(ad))+'°'));
  qbSet('qbHint',al?'ثبّت الجوال، الكعبة أمامك الآن.':'ضع الجوال مسطّحًا وأدر جسمك حتى تصل الكعبة إلى المؤشر في الأعلى.');
  qbAnnounce(al,diff,ad);
  if(Math.abs(d)>.2)QB.raf=requestAnimationFrame(qbFrame);
}
function qbOnOrient(e){
  let hd=null;
  if(typeof e.webkitCompassHeading==='number')hd=e.webkitCompassHeading;
  else if(e.absolute&&typeof e.alpha==='number')hd=(360-e.alpha)%360;
  if(hd==null)return;
  if(QB.raw==null){const cmp=$('qbCompass');if(cmp)cmp.classList.add('live');const b=$('qbStart');if(b)b.hidden=true;}
  QB.raw=hd;if(!QB.raf)QB.raf=requestAnimationFrame(qbFrame);
}
async function qbStart(){
  const btn=$('qbStart');
  try{if(window.DeviceOrientationEvent&&typeof DeviceOrientationEvent.requestPermission==='function'){
    const r=await DeviceOrientationEvent.requestPermission();
    if(r!=='granted'){qbSet('qbHint','ما سمحت بالبوصلة. الكعبة على الحلقة توضح الاتجاه من الشمال.');if(btn)btn.hidden=false;return;}}}
  catch(e){if(btn)btn.hidden=false;}
  if(qbListening)return;qbListening=true;
  if('ondeviceorientationabsolute' in window)window.addEventListener('deviceorientationabsolute',qbOnOrient);
  else window.addEventListener('deviceorientation',qbOnOrient);
  clearTimeout(QB.noSensorT);
  QB.noSensorT=setTimeout(()=>{if(qbListening&&QB.raw==null){const m='جوالك ما يعطي اتجاه البوصلة هنا. وجّه أعلى الشاشة للشمال، والكعبة على الحلقة توضح القبلة.';qbSet('qbHint',m);qbSay(m);}},2500);
}
function qbStop(){clearTimeout(QB.noSensorT);if(QB.raf){cancelAnimationFrame(QB.raf);QB.raf=0;}
  if(!qbListening)return;qbListening=false;window.removeEventListener('deviceorientationabsolute',qbOnOrient);window.removeEventListener('deviceorientation',qbOnOrient);qbHeading=null;}
function openQibla(){closeSheets();showTab('qibla');}
(function(){const d=$('qbDone');if(d)d.addEventListener('click',()=>{qbStop();closeSheets();});
  const s=$('qbStart');if(s){s.hidden=!(window.DeviceOrientationEvent&&typeof DeviceOrientationEvent.requestPermission==='function');s.addEventListener('click',qbStart);}})();

/* ---------- update prompt ----------
   On launch, when the app comes back to the foreground, and every 30 minutes, read version.json from the site.
   If it lists a newer version than APP_VERSION, show a bar asking to update; "تحديث الآن" refreshes the cache and reloads.
   When publishing a new version: raise APP_VERSION here AND "version" in version.json to the same number. */
const APP_VERSION='5.2';
(function(){
  if(location.protocol==='file:')return;
  const num=v=>String(v||'0').split('.').map(x=>parseInt(x,10)||0);
  function newer(a,b){const A=num(a),B=num(b);for(let i=0;i<Math.max(A.length,B.length);i++){const d=(A[i]||0)-(B[i]||0);if(d)return d>0;}return false;}
  let shown=false,checking=false;
  async function check(force){
    if(shown)return 'update';
    if(checking||(!force&&document.hidden))return 'skip';
    if(!navigator.onLine)return 'error';
    checking=true;let res='error';
    try{const r=await fetch('version.json?t='+Date.now(),{cache:'no-store'});if(r.ok){const j=await r.json();res='latest';if(j&&newer(j.version,APP_VERSION)){show(j);res='update';}}}catch(e){}
    checking=false;return res;
  }
  window.__checkWebUpdate=()=>check(true);
  function show(j){
    shown=true;
    const bar=document.createElement('div');bar.className='upd-bar';bar.setAttribute('role','status');
    const t=document.createElement('div');t.className='upd-t';t.textContent='تحديث جديد متوفر · الإصدار '+arNum(String(j.version));
    if(j.notes){const sm=document.createElement('small');sm.textContent=String(j.notes);t.appendChild(sm);}
    const go=document.createElement('button');go.className='upd-go';go.textContent='تحديث الآن';
    const x=document.createElement('button');x.className='upd-x';x.setAttribute('aria-label','لاحقًا');const xi=ic('close',{size:22});if(xi)x.innerHTML=xi;else x.textContent='✕';
    go.addEventListener('click',async()=>{go.disabled=true;go.textContent='جاري التحديث…';
      try{const reg=navigator.serviceWorker&&await navigator.serviceWorker.getRegistration();if(reg)await reg.update();}catch(e){}
      try{await fetch('./',{cache:'reload'});await fetch('./index.html',{cache:'reload'});}catch(e){}
      location.reload();});
    x.addEventListener('click',()=>{bar.remove();});   // asks again next launch
    bar.append(t,go,x);document.body.appendChild(bar);
  }
  if(!IS_NATIVE){            // inside the APK version.json is the bundled copy; the APK updater (notify.js) handles updates
    setTimeout(()=>check(),3000);
    setInterval(()=>check(),30*60*1000);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)check();});
  }
})();
/* ---------- «حول التطبيق»: version and a manual update check ---------- */
(function(){
  const vEl=$('aboutVer'),row=$('rowCheckUpd'),sub=$('checkUpdSub');if(!vEl||!row)return;
  vEl.textContent=arNum(APP_VERSION);
  if(IS_NATIVE)fetch('build.json',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(b=>{if(b&&b.version)vEl.textContent=arNum(String(b.version));}).catch(()=>{});   // build.json exists only in the APK
  let busy=false;
  row.addEventListener('click',async()=>{
    if(busy)return;busy=true;sub.textContent='جاري البحث…';
    let res='skip';
    try{if(typeof window.__checkApkUpdate==='function')res=await window.__checkApkUpdate();
      if(res==='skip'&&typeof window.__checkWebUpdate==='function')res=await window.__checkWebUpdate();}catch(e){res='error';}
    const msg=res==='update'?'فيه إصدار جديد، اضغط «تحديث الآن» تحت':res==='latest'?'عندك آخر إصدار':res==='ratelimited'?'خادم التحديثات مشغول الآن، حاول بعد ساعة':res==='error'?'تعذّر البحث، تأكد من الإنترنت':'عندك آخر إصدار';
    sub.textContent=msg;toast(msg);busy=false;
  });
})();
/* keep "today" and the next-prayer countdown fresh while the app stays open or comes back from the background:
   one tick on every minute boundary (skipped while hidden, caught up on return); at midnight the date moves in place,
   without a reload, so an open sheet or a half-typed form survives */
(function(){
  function dayKey(){const n=new Date();return n.getFullYear()+'-'+(n.getMonth()+1)+'-'+n.getDate();}
  function rollDay(){
    const wasOnToday=gkey(focal)===gkey(dayUTC(today.getFullYear(),today.getMonth(),today.getDate()));
    today=new Date();todayKey=dayKey();cur=gregToHijri(dayUTC(today.getFullYear(),today.getMonth(),today.getDate()));
    if(wasOnToday)focal=dayUTC(today.getFullYear(),today.getMonth(),today.getDate());   // the calendar was following today: keep following
    render();
  }
  function tick(){
    if(document.hidden)return;
    try{if(dayKey()!==todayKey)rollDay();else renderTodayCard();}catch(e){}
  }
  let timer=null;
  function next(){clearTimeout(timer);timer=setTimeout(()=>{tick();next();},60000-Date.now()%60000+50);}
  next();
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){tick();next();}});
})();
/* app.js finished starting: later errors are logged by the browser, not shown as the recovery card */
window.__bootOK=true;
if(!window.__bootFailed){try{sessionStorage.removeItem('recoverTries');}catch(e){}}
