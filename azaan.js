// My Quran: the azaan. Used by the home page and by every surah page. It needs namaz.js for the times.
// While the app is open, the azaan plays by itself when a namaz time comes. While it is closed, a phone allows only the alert; a tap on the alert opens the app and plays the azaan.
self.Azaan=(()=>{
'use strict';
const BOX='azaan-v1',LAST='azaan-last',MIN=6e4,ALL=[0,2,3,4,5];
// Two recordings to choose from; `voice` in the settings says which one. Fajr has its own azaan, with As-salatu khayrun minan-nawm. The other four share one.
const SETS={
  makkah:{name:'Makkah',mb:6,files:['/azaan/fajr.mp3','/azaan/azaan.mp3']},
  doha:{name:'Doha',mb:4,files:['/azaan/doha-fajr.mp3','/azaan/doha.mp3']}};
const chosen=()=>SETS[(place()||{}).voice]||SETS.makkah;
const aud=new Audio();aud.preload='auto'; // not 'none': Safari then loads the sound only after a second tap
let bar=null,cur=null,run=0,playing=false,over=null,awake=null,minute=0;
const place=()=>{try{return JSON.parse(localStorage.getItem('namaz'))}catch(e){return null}};
// iPhone: 'ambient' is silent when the phone is on silent, 'playback' is not
const kind=t=>{try{navigator.audioSession.type=t}catch(e){}};

async function sound(k){
  const c=await caches.open(BOX),f=chosen().files[k?1:0];let r=await c.match(f);
  if(!r){r=await fetch(f);if(!r.ok)throw new Error('azaan '+r.status);await c.put(f,r.clone()).catch(()=>{})}
  return URL.createObjectURL(await r.blob());
}
// keeps both files of one recording on this device, so they also play without internet
async function save(tick,which){
  try{await navigator.storage.persist()}catch(e){}
  const c=await caches.open(BOX);let n=0;
  for(const f of (SETS[which]||chosen()).files){tick(n,2);if(!await c.match(f)){const r=await fetch(f,{cache:'reload'});if(!r.ok)throw new Error('azaan '+r.status);await c.put(f,r)}n++}
}

// ---------- the bar at the bottom of the screen, with a button to stop ----------
const CSS=`.azb{position:fixed;z-index:60;left:50%;bottom:calc(14px + env(safe-area-inset-bottom));transform:translateX(-50%);width:min(420px,calc(100vw - 20px));display:flex;align-items:center;gap:10px;padding:12px 12px 12px 18px;background:var(--card);color:var(--soft);border:1.5px solid var(--gold);border-radius:20px;box-shadow:0 8px 30px rgba(0,0,0,.3);font:14px/1.35 -apple-system,system-ui,'Segoe UI',sans-serif}
.azb[hidden]{display:none}.azb div{flex:1}.azb b{display:block;font:700 20px/1.25 Amiri,serif;color:var(--ink)}
.azb button{flex:none;min-width:44px;min-height:44px;padding:0 18px;border:1px solid var(--line);border-radius:22px;background:var(--bg);color:var(--ink);font:600 15px/1 -apple-system,system-ui,'Segoe UI',sans-serif;cursor:pointer}
.azb .do{background:var(--ink);color:var(--bg);border-color:var(--ink)}.azb button:focus-visible{outline:2px solid var(--gold);outline-offset:2px}`;
function show(what){
  if(!bar){
    const s=document.createElement('style');s.textContent=CSS;bar=document.createElement('div');bar.className='azb';bar.setAttribute('role','status');document.body.append(s,bar);
    bar.addEventListener('click',e=>{const b=e.target.closest('button');if(b)b.dataset.play?play(true):stop()});
  }
  const name=Namaz.NAMES[cur.k],title=cur.t||cur.k===0?name+' azaan':'Azaan',line={wait:'Loading…',on:cur.t?Namaz.clock(cur.t,place()||{}):cur.by,tap:name+' time has started.',none:'The azaan did not load. Check the internet.'}[what];
  bar.innerHTML=`<div><b>${title}</b>${line}</div>${what==='tap'?'<button type="button" class="do" data-play="1">Play</button><button type="button" aria-label="Close">✕</button>':what==='none'?'<button type="button">Close</button>':'<button type="button" class="do">Stop</button>'}`;
  bar.hidden=false;
}

// k: which namaz (its place in Namaz.NAMES). t: its time, or 0.
// how: 'tap' = somebody asked for it, 'self' = it starts by itself, 'offer' = only show the bar with a Play button.
// The promise ends when the sound is over or was stopped.
async function start(k,t,how){
  stop();const my=run;cur={k,t,by:chosen().name};if(how==='tap')show('wait');
  try{
    const u=await sound(k);if(my!==run)return;
    URL.revokeObjectURL(aud.src);aud.src=u;if(how==='offer')show('tap');else await play(how==='tap');
  }catch(e){if(my===run)how==='offer'?stop():show('none')}
  if(my!==run)return;
  setTimeout(()=>{if(my===run&&!playing)stop()},3*MIN); // nobody tapped: the bar goes away
  await new Promise(r=>{over=r});
}
async function play(tapped){
  const my=run,loud=!dispatchEvent(new Event('azaan',{cancelable:true})); // a surah page stops its recitation now, and says if there was one
  kind(tapped||loud?'playback':'ambient');
  try{await aud.play();if(my!==run)return;playing=true;show('on');lit(my)}
  catch(e){if(my===run)show(e.name==='NotAllowedError'?'tap':'none')} // not allowed: the phone wants a tap first
}
// the screen stays on until the end; when a phone locks itself, the sound may stop
async function lit(my){try{const w=await navigator.wakeLock.request('screen');if(my===run)awake=w;else w.release()}catch(e){}}
function stop(){
  if(!cur)return;
  run++;cur=null;playing=false;aud.pause();if(bar)bar.hidden=true;kind('auto');
  if(awake){awake.release().catch(()=>{});awake=null}
  if(over){over();over=null}
}
for(const e of ['pause','ended'])aud.addEventListener(e,()=>{if(playing)stop()}); // the end, or stopped from the lock screen

// ---------- by itself at the namaz time, once for each namaz, in one window only ----------
// opened: the app was opened just now. Up to 10 minutes after the namaz time it then offers the azaan with a Play button.
function look(opened){
  const p=place(),ms=Date.now(),x=p&&p.asr&&p.azaan&&self.Namaz&&Namaz.now(p,ms).current;if(!x)return;
  const late=ms-x.t>1.5*MIN;if(late&&!(opened&&ms-x.t<10*MIN))return;
  try{if(localStorage.getItem('namaz-on')==='1'&&(p.off||[]).includes(x.k))return}catch(e){} // the bell of this namaz is off
  const go=free=>{if(free===null||localStorage.getItem(LAST)===String(x.t))return;localStorage.setItem(LAST,x.t);return start(x.k,x.t,late?'offer':'self')};
  navigator.locks?navigator.locks.request('azaan',{ifAvailable:true},go):go();
}

// iPhone: a sound may start by itself only if its player was woken by a tap before. load() in the first tap does that, without any sound.
const TAPS=['touchend','click','keydown'];
function wake(){
  if(navigator.userActivation&&!navigator.userActivation.isActive)return;
  for(const n of TAPS)removeEventListener(n,wake,true);
  if(aud.paused)aud.load();
}
for(const n of TAPS)addEventListener(n,wake,true);

// ---------- a tapped alert ----------
// sw.js leaves a note with the namaz and its time. A new one plays the azaan, an old one only opens the app.
// The note is needed because an iPhone may open the app without saying which alert was tapped.
async function note(){
  const c=await caches.open('namaz-data'),r=await c.match('/azaan-tap.json');if(!r)return;
  const {k,t}=await r.json();if(!await c.delete('/azaan-tap.json'))return; // another window took it
  if(!ALL.includes(k)||!self.Namaz||Math.abs(Date.now()-t)>10*MIN||(playing&&cur.t===t))return;
  try{localStorage.setItem(LAST,t)}catch(e){}
  start(k,t,'tap');
}
let looks=0;
const opened=()=>{if(document.visibilityState==='visible')looks=4}; // the note may come a moment later than the page
addEventListener('focus',opened);document.addEventListener('visibilitychange',opened);opened();
setInterval(()=>{
  const m=Math.floor(Date.now()/MIN),now=m!==minute;minute=m;
  if(looks){looks--;note().catch(()=>{}).then(()=>{if(!cur)look(true)})}else if(now)look();
},1000);
if('serviceWorker' in navigator)navigator.serviceWorker.addEventListener('message',e=>{const a=e.data&&e.data.azaan;if(a==='look')look();else if(a==='tap')opened()});
return {SETS,start,stop,save};
})();
