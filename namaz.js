// My Quran: namaz times and namaz alerts.
// Used by the home page and by the service worker (sw.js), so nothing here touches the page.
// The place stays on this device. For alerts, only the times go to the alert sender.
self.Namaz=(()=>{
'use strict';
const MIN=6e4,HOUR=36e5,DAY=864e5,RAD=Math.PI/180;
const sin=a=>Math.sin(a*RAD),cos=a=>Math.cos(a*RAD),tan=a=>Math.tan(a*RAD);
const NAMES=['Fajr','Sunrise','Zuhr','Asr','Maghrib','Isha'];

// f and i: how far the sun is below the horizon (degrees) at Fajr and at Isha. im: Isha is this many minutes after Maghrib.
// add: extra minutes that authority uses for [Fajr, Sunrise, Zuhr, Asr, Maghrib, Isha]
const RULES={
 karachi:{name:'Karachi (Pakistan, India, Bangladesh)',f:18,i:18},
 mwl:{name:'Muslim World League',f:18,i:17},
 isna:{name:'ISNA (USA, Canada)',f:15,i:15},
 makkah:{name:'Umm al-Qura (Saudi Arabia)',f:18.5,im:90},
 egypt:{name:'Egypt',f:19.5,i:17.5},
 dubai:{name:'Dubai (UAE)',f:18.2,i:18.2,add:[0,-3,2,3,3,0]},
 kuwait:{name:'Kuwait',f:18,i:17.5},
 qatar:{name:'Qatar',f:18,im:90},
 turkey:{name:'Diyanet (Turkey)',f:18,i:17,add:[0,-7,4,4,7,0]},
 asean:{name:'Singapore, Malaysia, Indonesia',f:20,i:18}
};
const BY_COUNTRY={karachi:'PK IN BD AF LK NP MV BT OM JO PS TN',makkah:'SA YE BH',dubai:'AE',qatar:'QA',kuwait:'KW',turkey:'TR',egypt:'EG SD SS LY SY LB IQ ER',asean:'SG MY ID BN',
 isna:'US CA MX GT BZ SV HN NI CR PA CU JM HT DO PR VI VG AI SX MF BL KN AG MS GP DM MQ LC VC BB GD TT TC BS BM KY AW CW BQ GY SR GF VE CO'};
const ruleFor=cc=>Object.keys(BY_COUNTRY).find(k=>BY_COUNTRY[k].split(' ').includes(cc))||'mwl';

// Where the sun is: declination (degrees) and equation of time (hours). NOAA solar formulas.
function sun(ms){
  const T=(ms-Date.UTC(2000,0,1,12))/DAY/36525;
  const L=280.46646+T*(36000.76983+T*.0003032),M=357.52911+T*(35999.05029-T*.0001537),e=.016708634-T*(.000042037+T*.0000001267);
  const C=sin(M)*(1.914602-T*(.004817+T*.000014))+sin(2*M)*(.019993-T*.000101)+sin(3*M)*.000289;
  const om=125.04-1934.136*T,lam=L+C-.00569-.00478*sin(om);
  const ob=23.4392911-T*(.0130042+T*(1.64e-7-T*5.04e-7))+.00256*cos(om),y=tan(ob/2)**2;
  const eq=y*sin(2*L)-2*e*sin(M)+4*e*y*sin(M)*cos(2*L)-y*y/2*sin(4*L)-1.25*e*e*sin(2*M);
  return {dec:Math.asin(sin(ob)*sin(lam))/RAD,eq:eq/RAD/15};
}

const dayFmt={};
// the calendar day at this moment in a time zone: [year, month, day]
function ymd(ms,tz){
  const f=dayFmt[tz]||(dayFmt[tz]=new Intl.DateTimeFormat('en-US',{timeZone:tz||undefined,year:'numeric',month:'numeric',day:'numeric'}));
  const o={};for(const p of f.formatToParts(ms))o[p.type]=+p.value;
  return [o.year,o.month,o.day];
}
const isRamadan=ms=>{try{return new Intl.DateTimeFormat('en-US-u-ca-islamic-umalqura',{month:'numeric',timeZone:'UTC'}).format(ms)==='9'}catch(e){return false}};

// The six times of one calendar day, as UTC milliseconds.
// p: {lat,lng,tz,rule,asr:1 or 2 (2 = Hanafi),adj:[minutes for each of the six]}
function day(p,y,m,d){
  const r=RULES[p.rule]||RULES.mwl;let lat=p.lat,base=Date.UTC(y,m-1,d);
  const mid=eq=>base+(12-p.lng/15-eq)*HOUR;
  const noonOf=()=>{let t=base+(12-p.lng/15)*HOUR;for(let k=0;k<3;k++)t=mid(sun(t).eq);return t};
  let noon=noonOf();
  // near the date line, noon can land on the wrong calendar day
  const [a,b,c]=ymd(noon,p.tz),off=Math.round((Date.UTC(a,b-1,c)-Date.UTC(y,m-1,d))/DAY);
  if(off){base-=off*DAY;noon=noonOf()}
  // when the sun reaches this height, before (-1) or after (1) noon; NaN if it never does that day
  const at=(alt,side)=>{let t=noon+side*5*HOUR;
    for(let k=0;k<6;k++){const s=sun(t),h=typeof alt==='function'?alt(s.dec):alt,x=(sin(h)-sin(lat)*sin(s.dec))/(cos(lat)*cos(s.dec));
      if(!(x>=-1&&x<=1))return NaN;t=mid(s.eq)+side*Math.acos(x)/RAD/15*HOUR}
    return t};
  let rise=at(-.833,-1),set=at(-.833,1);
  if(isNaN(rise)||isNaN(set)){lat=Math.sign(lat)*60;rise=at(-.833,-1);set=at(-.833,1)} // sun does not rise or set: use the nearest place where it does
  const night=DAY-(set-rise);
  // far north and south the sky may never get fully dark: then Fajr and Isha use a share of the night instead
  const share=(t,from,side,deg)=>{const max=deg/60*night;return isNaN(t)||Math.abs(t-from)>max?from+side*max:t};
  const fajr=share(at(-r.f,-1),rise,-1,r.f);
  const isha=r.im?set+(p.rule==='makkah'&&isRamadan(noon)?120:r.im)*MIN:share(at(-r.i,1),set,1,r.i);
  const asr=at(dec=>Math.atan(1/((p.asr===2?2:1)+tan(Math.abs(lat-dec))))/RAD,1);
  // whole minutes, never early: namaz times go up to the next minute, sunrise goes down
  return [fajr,rise,noon+MIN,asr,set,isha].map((t,k)=>{const v=t+((r.add||[])[k]||0)*MIN;return (k===1?Math.floor(v/MIN):Math.ceil(v/MIN))*MIN+((p.adj||[])[k]||0)*MIN});
}
const key=(y,m,d)=>y*10000+m*100+d;
// every time from the day before `from` for `days` days: [{k,t,day}] in order, k = place in NAMES
function list(p,from,days){
  const [y,m,d]=ymd(from,p.tz),out=[];
  for(let n=-1;n<days;n++){const u=new Date(Date.UTC(y,m-1,d+n)),q=[u.getUTCFullYear(),u.getUTCMonth()+1,u.getUTCDate()];day(p,...q).forEach((t,k)=>out.push({k,t,day:key(...q)}))}
  return out.sort((a,b)=>a.t-b.t);
}
// what matters right now: today's six times, the namaz that is on now (or null), and the next one
function now(p,ms){
  const all=list(p,ms,2),today=key(...ymd(ms,p.tz)),past=all.filter(x=>x.t<=ms),last=past[past.length-1];
  return {today:all.filter(x=>x.day===today).sort((a,b)=>a.k-b.k),next:all.find(x=>x.t>ms&&x.k!==1),current:last&&last.k!==1?last:null};
}
// "3:22 PM" or "15:22": what the person chose (p.clock 12 or 24), or else what is usual in their region
const usual=()=>new Intl.DateTimeFormat([],{hour:'numeric'}).resolvedOptions().hour12===false?24:12;
const clock=(ms,p)=>new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',hourCycle:(p.clock||usual())===24?'h23':'h12',timeZone:p.tz||undefined}).format(ms).replace(/\s/g,' ');

// ---------- alerts ----------
// iPhone and laptop web apps cannot set their own alarm, so a small sender on the internet pushes each alert at its minute (code: namaz-sender/worker.js).
// It gets this device's push address and the coming 60 days of times. The words of the alert are made here, on the device.
// SENDER is the sender's web address. If it is empty, the app shows the timer only and offers no alerts.
const SENDER='https://namaz.my-quran-app.workers.dev',BOX='namaz-data',PAPER='/namaz-data.json';
const load=async()=>{const r=await(await caches.open(BOX)).match(PAPER);return r?r.json():{}};
const save=async s=>(await caches.open(BOX)).put(PAPER,new Response(JSON.stringify(s),{headers:{'content-type':'application/json'}}));
const alone=f=>self.navigator.locks?navigator.locks.request('namaz',f):f(); // page and worker take turns
async function ask(path,data){const r=await fetch(SENDER+path,data?{method:'POST',body:JSON.stringify(data)}:{cache:'no-store'});if(!r.ok)throw new Error('sender '+r.status);return r.json()}
const me=s=>({endpoint:s.sub.endpoint,p256dh:s.sub.keys.p256dh,auth:s.sub.keys.auth});

// the alerts between two moments, with their words
function texts(p,from,to){
  const all=list(p,from,Math.ceil((to-from)/DAY)+2),out=[];
  all.forEach((x,n)=>{
    if(x.k===1||x.t<=from||x.t>to||(p.off||[]).includes(x.k))return;
    const nx=all[n+1],at=t=>clock(t,p),nm=NAMES[x.k];
    const jumuah=x.k===2&&new Date(Date.UTC(Math.floor(x.day/10000),Math.floor(x.day/100)%100-1,x.day%100)).getUTCDay()===5;
    out.push({k:x.k,t:x.t,title:`${nm} namaz · ${at(x.t)}`,body:`${nm} time has started.${jumuah?" Today is Jumu'ah.":''}${nx?` ${nx.k===1?'Sunrise':NAMES[nx.k]} is at ${at(nx.t)}.`:''}`});
  });
  return out;
}
// The reminders of the Baqarah plan (plan.js) travel in the same list. Their number is the one of Sunrise, which never has an alert.
const READ=1,reminders=async(p,from,to)=>self.Plan?Plan.times(p,from,to).catch(()=>[]):[];
async function fill(s){
  const t0=Date.now(),from=t0+20e3,to=t0+60*DAY,times=texts(s.p,from,to).map(a=>[a.t/1000,a.k]),taken=new Set(times.map(x=>x[0])),read=await reminders(s.p,from,to);
  for(const r of read){ // a reminder keeps 15 minutes away from a namaz that has just started
    let t=r/1000;const namaz=times.find(x=>x[1]!==READ&&t>=x[0]&&t<x[0]+900);if(namaz)t=namaz[0]+900;
    while(taken.has(t))t+=60;times.push([t,READ]); // the sender keeps one alert a minute
  }
  try{await ask('/set',{...me(s),times});s.filled=t0;s.read=read}finally{await save(s)}
  return s;
}
// are the reminders of the next days different from what the sender has? (a day was finished, another time was chosen, the time zone changed)
async function moved(s){const a=Date.now()+MIN,b=a+3*DAY;return (s.read||[]).filter(t=>t>a&&t<=b).join()!==(await reminders(s.p,a,b)).join()}
const bytes=k=>Uint8Array.from(atob(k.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
// joins this device to the push service. The permission question must already be answered with yes.
async function link(reg,old){
  const pub=(await ask('/key')).key;let sub=await reg.pushManager.getSubscription();
  if(sub&&old.pub!==pub){await sub.unsubscribe();sub=null}
  sub=sub||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes(pub)});
  return {sub:sub.toJSON(),pub};
}
const turnOn=(reg,p)=>alone(async()=>{const l=await link(reg,await load());return fill({...l,on:1,p,since:Date.now()})});
const renew=()=>alone(async()=>{const s=await load();return s.on&&await moved(s)?fill({...s,filled:0}):s}); // after a change in the plan
const change=p=>alone(async()=>{const s=await load();return s.on?fill({...s,p,filled:0,since:Date.now()}):s});
const turnOff=reg=>alone(async()=>{
  const s=await load(),sub=await reg.pushManager.getSubscription();await save({});
  if(s.sub)await ask('/stop',me(s)).catch(()=>{});
  if(sub)await sub.unsubscribe();
});
const test=()=>alone(async()=>{const s=await load();return ask('/test',me(s)).catch(async()=>{await fill(s);return ask('/test',me(s))})});
// runs when the app opens and after each alert: repairs a lost link and renews the 60 days every few days
const check=reg=>alone(async()=>{
  const s=await load();if(!s.on||!s.p)return s;
  const sub=await reg.pushManager.getSubscription(),lost=!sub||sub.endpoint!==s.sub.endpoint;
  s.missed=texts(s.p,Math.max(s.got||0,s.since||0)+MIN,Date.now()-10*MIN).length;
  if(lost||s.missed>2)Object.assign(s,await link(reg,s),{filled:0,since:Date.now()});
  return Date.now()-(s.filled||0)>4*DAY||await moved(s)?fill(s):(await save(s),s);
});
async function wordsFor(m,t,p){
  if(m.test)return {title:'Test alert',body:'Good. Your namaz alerts work.'};
  if(m.k===READ)try{return await Plan.words(t||Date.now(),p)}catch(x){return {title:'Surah Baqarah',body:'Time for your daily reading.'}}
  return (p&&t&&texts({...p,off:[]},t-1000,t+1000)[0])||{title:((NAMES[m.k]||'')+' namaz').trim(),body:`${NAMES[m.k]||'Namaz'} time has started.`};
}
// service worker: an alert has arrived. It must be shown first; the phone cancels alerts that stay silent.
async function arrived(e){
  let m={};try{m=e.data.json()}catch(x){}
  const s=await load().catch(()=>({})),t=(m.t||0)*1000,reg=self.registration,a=await wordsFor(m,t,s.p);
  const old=await reg.getNotifications().catch(()=>[]),kind=m.k===READ?'read':'namaz',tag=kind+'-'+(m.test?Date.now():m.t);
  // with the azaan on, a tap on the alert plays it (sw.js and azaan.js use `data`: which namaz, and its time)
  const azaan=s.p&&s.p.azaan&&kind==='namaz'?{k:m.test?2:m.k,t:m.test?Date.now():t}:null;
  await reg.showNotification(a.title,{body:a.body+(azaan?' Tap to hear the azaan.':''),icon:'/icon-192.png',tag,data:azaan});
  if(azaan&&!m.test)for(const w of await self.clients.matchAll({type:'window',includeUncontrolled:true}))w.postMessage({azaan:'look'}); // an open page may be asleep behind other windows
  // keep only the newest alert on the screen, but a reminder never pushes away a namaz alert that has just come
  const justCame=n=>{const [k,at]=n.tag.split('-');return k!==kind&&Math.abs(t-at*1000)<30*MIN};
  for(const n of old)if(n.tag!==tag&&!justCame(n))n.close();
  await alone(async()=>{const s=await load();if(s.on){s.got=Date.now();await save(s)}});
  await check(reg).catch(()=>{});
}
return {NAMES,RULES,ruleFor,day,list,now,clock,usual,ymd,texts,load,turnOn,turnOff,change,renew,test,check,arrived,ready:!!SENDER};
})();
