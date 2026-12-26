// My Quran: the daily Baqarah plan. The whole surah every day in five parts, one after each namaz.
// Used by the home page, the Baqarah reader and the service worker (sw.js), so nothing here touches the page. It needs namaz.js.
// What was read stays on this device.
self.Plan=(()=>{
'use strict';
const KEY='baq-plan',BOX='namaz-data',COPY='/plan-data.json',MIN=6e4;
// [first verse, last verse, place in Namaz.NAMES]. Every part ends where a ruku' ends and takes 23 to 25 minutes in this recitation.
const PARTS=[[1,71,0],[72,129,2],[130,188,3],[189,242,4],[243,286,5]].map(([from,to,k],i)=>({n:i+1,from,to,after:Namaz.NAMES[k]}));

// days are numbers like 20261226
const num=(y,m,d)=>y*10000+m*100+d;
const before=day=>{const t=new Date(Date.UTC(Math.floor(day/10000),Math.floor(day/100)%100-1,day%100-1));return num(t.getUTCFullYear(),t.getUTCMonth()+1,t.getUTCDate())};
const place=()=>{try{return JSON.parse(localStorage.getItem('namaz'))}catch(e){return null}};
// A day of the plan goes from Fajr to Fajr, so a part read after midnight still counts for that evening. Without a place it starts at 4 in the morning.
function dayOf(ms,p){
  const fajr=p&&Namaz.list(p,ms,1).filter(x=>x.k===0&&x.t<=ms).pop();if(fajr)return fajr.day;
  const d=new Date(ms-240*MIN);return num(d.getFullYear(),d.getMonth()+1,d.getDate());
}

// on: the plan is used. day: the day that `done` (parts read) and `at` (verse reached) belong to. days: every day the surah was finished. bell: minute of the day for the reminder, or null.
const EMPTY={on:0,day:0,done:[],at:0,days:[],bell:null};
// A new day starts with nothing read. If the clock or the place moved back a little (travel, new Fajr rule), the day that already started goes on.
const roll=(s,day)=>s.day&&(s.day===day||before(s.day)===day)?s:{...s,day,done:[],at:0};
const today=(ms=Date.now(),p=place())=>{let s={};try{s=JSON.parse(localStorage.getItem(KEY))||{}}catch(e){}return roll({...EMPTY,...s},dayOf(ms,p))};
const keep=s=>{try{localStorage.setItem(KEY,JSON.stringify(s))}catch(e){}};
// the service worker cannot read localStorage, so it gets its own copy
const copy=async()=>{const r=await(await caches.open(BOX)).match(COPY);return {...EMPTY,...(r?await r.json():{})}};
async function put(s){keep(s);if(self.caches)await(await caches.open(BOX)).put(COPY,new Response(JSON.stringify(s),{headers:{'content-type':'application/json'}}))}

const next=s=>PARTS.find(q=>!s.done.includes(q.n)); // the first part that is not read yet
const streak=s=>{let day=s.days.includes(s.day)?s.day:before(s.day),n=0;for(;s.days.includes(day);day=before(day))n++;return n}; // days in a row, up to today or yesterday
const start=()=>put({...today(),on:1});
const stop=()=>put({...today(),on:0}); // the finished days stay
const remind=bell=>put({...today(),bell});
const reach=n=>{const s=today();if(s.on)keep({...s,at:n})};
function mark(n,read){
  const s=today(),done=PARTS.map(q=>q.n).filter(i=>i===n?read:s.done.includes(i)),days=s.days.filter(d=>d!==s.day);
  return put({...s,done,days:done.length===PARTS.length?[...days,s.day]:days});
}

// ---------- the reminder: once a day at the chosen time, not on a day that is already finished ----------
async function times(p,from,to){
  const s=await copy(),d=new Date(from),out=[];if(!s.on||!Number.isInteger(s.bell))return out;
  for(let n=0;;n++){const t=+new Date(d.getFullYear(),d.getMonth(),d.getDate()+n,0,s.bell);if(t>to)return out;if(t>from&&!s.days.includes(dayOf(t,p)))out.push(t)}
}
// its words are made when it arrives, so they are right even if parts were read without internet
async function words(ms,p){
  const s=roll(await copy(),dayOf(ms,p)),left=PARTS.length-s.done.length,q=next(s),run=streak(s);
  return q?{title:`Surah Baqarah · ${left} ${left>1?'parts':'part'} left today`,body:`Next: part ${q.n}, verses ${q.from} to ${q.to}.`}
    :{title:'Surah Baqarah · finished today',body:run>1?`${run} days in a row.`:'You have read all 5 parts.'};
}
return {PARTS,today,next,streak,start,stop,remind,reach,mark,times,words,dayOf};
})();
