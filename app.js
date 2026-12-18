/* LookMaxing v1.1 — local-first tracker, shared dayRecords model (Phase 2) */
'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const ic=(n,c='')=>`<svg class="ic ${c}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const pad=n=>String(n).padStart(2,'0');
const keyOf=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const fromKey=k=>{const[a,b,c]=k.split('-').map(Number);return new Date(a,b-1,c)};
const todayKey=()=>keyOf(new Date());
const addDays=(k,n)=>{const d=fromKey(k);d.setDate(d.getDate()+n);return keyOf(d)};
const dayDiff=(a,b)=>Math.round((fromKey(b)-fromKey(a))/864e5);
const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
const DOW=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const fmtLong=k=>{const d=fromKey(k);return `${DOW[d.getDay()]}, ${MONTHS[d.getMonth()].slice(0,3)} ${d.getDate()}`};
const fmtShort=k=>{const d=fromKey(k);return `${MONTHS[d.getMonth()].slice(0,3)} ${d.getDate()}`};
const uid=p=>p+'_'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const num=v=>{const n=parseInt(v,10);return Number.isFinite(n)?n:NaN};
const LIGHTS=[['front-window','Front window','sun'],['left-window','Left-side window','sun'],['right-window','Right-side window','sun'],['indoor','Indoor lighting','bulb'],['other','Other','dots']];
const lightLabel=v=>(LIGHTS.find(l=>l[0]===v)||['','Not set','dots'])[1];
const lightIcon=v=>(LIGHTS.find(l=>l[0]===v)||['','','dots'])[2];
const VIEWS=['front','left','right'];
const TRACK_LABEL={daily:'Daily',challenge:'Challenge',unlimited:'Unlimited'};
const LS={get(k,f){try{const v=localStorage.getItem(k);return v?JSON.parse(v):f}catch(e){return f}},
 set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){toast('Storage is full — export a backup soon.','error')}}};
const SEED_NOTES=[
 {id:'n1',title:'Why 100 reps?',body:'The number is not the point. Showing up at the same hour, under the same light, and doing the work — that is the point. The reps are just proof that you kept the promise.',author:'LookMaxing'},
 {id:'n2',title:'Lighting consistency',body:'Take your front photo near the same window, at a similar time of day. Consistent light makes your journey honest — you compare effort, not shadows.',author:'LookMaxing'},
 {id:'n3',title:'Rest is part of the plan',body:'A missed day is data, not defeat. Log what happened, restart the chain, and protect tomorrow. Streaks are built by returning, never by perfection.',author:'LookMaxing'},
 {id:'n4',title:'Discipline compounds',body:'One session looks like nothing. Thirty sessions look like a different person. You are not chasing a look — you are building evidence that you keep your word.',author:'LookMaxing'},
 {id:'n5',title:'The camera is a mirror, not a judge',body:'Your photo journal exists to show change over time. No scores, no ratings, no comparisons with anyone else. The only baseline that matters is your own yesterday.',author:'LookMaxing'},
 {id:'n6',title:'Make it easy to start',body:'Lay out your gear the night before. Set the reminder. The hardest rep is the first one — shrink the distance between deciding and doing.',author:'LookMaxing'}];
const QUOTES=[
 ['A better you is just a habit away.','LookMaxing'],
 ['Discipline today builds the life you want tomorrow.','LookMaxing'],
 ['You do not rise to the level of your goals. You fall to the level of your systems.','LookMaxing'],
 ['Small reps, repeated daily, become impossible to ignore.','LookMaxing'],
 ['The streak is not the reward. Keeping your word is.','LookMaxing'],
 ['Show up on the ordinary days. That is where change lives.','LookMaxing']];
function defaults(){return{v:2,profile:null,activeTrack:'challenge',
 tracks:{daily:{goal:{title:'Do 100 reps',target:100,unit:'reps'}},
  challenge:{goal:{title:'Do 100 reps',target:100,unit:'reps'},days:30,start:null,id:null,status:'none',recorded:false},
  unlimited:{goal:{title:'Log a session',target:1,unit:'session'}}},
 records:[],notes:SEED_NOTES.map(n=>({...n})),history:[],
 prefs:{sound:true,accent:'violet',motion:true,slideInterval:3,pinnedNote:null,views:[],
  notif:{master:true,quotes:true,reminders:true,progress:true,offers:false,time:'09:00'}},
 meta:{created:Date.now(),lastQuote:null,dismissedReminder:null,seededDemo:false}}}
const App={mode:'real',state:null,route:'welcome',stack:[],seeding:false,timers:{slide:0},slide:null,lb:null,
 logDraft:null,pickSlot:null,dragNote:null,undo:null,purge:null,toastN:0,migrated:false,
 onboard:{step:1,data:{name:'',height:'',mode:'challenge30',title:'Do 100 reps',target:100,unit:'reps',time:'09:00'}},
 ui:{calY:null,calM:null,galFilter:'front',galOrder:'asc',galQ:'',compare:false,noteQ:'',noteBulk:false,noteSel:new Set(),quoteIdx:null,notifDraft:null,chTab:'active'}};
const S=()=>App.state;
const stateKey=()=>`lm.state.${App.mode}`;
function loadState(){const d=defaults();const s=LS.get(stateKey(),null);
 if(!s){App.state=d;App.migrated=false;return}
 s.tracks=Object.assign(d.tracks,s.tracks||{});
 s.prefs=Object.assign(d.prefs,s.prefs||{});
 s.prefs.notif=Object.assign(d.prefs.notif,(s.prefs||{}).notif||{});
 s.meta=Object.assign(d.meta,s.meta||{});
 const merged=Object.assign(d,s);
 const res=LMTracking.migrateState(merged);
 App.state=res.state;App.migrated=res.migrated;
 if(res.migrated)save()}
function save(){LS.set(stateKey(),S())}
function motionOK(){return S().prefs.motion&&!matchMedia('(prefers-reduced-motion: reduce)').matches}
let DB=null;const URLS=new Map();
function idb(){return new Promise((res,rej)=>{if(DB)return res(DB);
 const rq=indexedDB.open('lm-photos-'+App.mode,1);
 rq.onupgradeneeded=e=>e.target.result.createObjectStore('photos',{keyPath:'id'});
 rq.onsuccess=e=>{DB=e.target.result;res(DB)};rq.onerror=()=>rej(rq.error)})}
async function putPhoto(id,blob,meta){const db=await idb();return new Promise((res,rej)=>{
 const tx=db.transaction('photos','readwrite');tx.objectStore('photos').put({id,blob,...meta});
 tx.oncomplete=()=>res();tx.onerror=()=>rej(tx.error)})}
async function getPhoto(id){const db=await idb();return new Promise((res,rej)=>{
 const rq=db.transaction('photos').objectStore('photos').get(id);rq.onsuccess=()=>res(rq.result||null);rq.onerror=()=>rej(rq.error)})}
async function delPhotos(ids){if(!ids.length)return;const db=await idb();return new Promise((res,rej)=>{
 const tx=db.transaction('photos','readwrite');ids.forEach(i=>tx.objectStore('photos').delete(i));
 tx.oncomplete=()=>res();tx.onerror=()=>rej(tx.error)})}
async function allPhotos(){const db=await idb();return new Promise((res,rej)=>{
 const rq=db.transaction('photos').objectStore('photos').getAll();rq.onsuccess=()=>res(rq.result||[]);rq.onerror=()=>rej(rq.error)})}
async function photoURL(id){if(URLS.has(id))return URLS.get(id);const p=await getPhoto(id);if(!p)return null;
 const u=URL.createObjectURL(p.blob);URLS.set(id,u);return u}
function resetVaultCache(){URLS.forEach(u=>URL.revokeObjectURL(u));URLS.clear();if(DB){DB.close();DB=null}}
function fillPhotos(root=document){root.querySelectorAll('img[data-pid]').forEach(async img=>{
 try{const u=await photoURL(img.dataset.pid);const box=img.closest('.ph');
  if(u){img.src=u;box&&box.classList.remove('loading')}else{box&&box.classList.add('missing');img.remove()}}
 catch(e){const box=img.closest('.ph');box&&box.classList.add('missing');img.remove()}})}
function usedPhotoIds(exceptRecId){const s=new Set();S().records.forEach(r=>{if(r.id===exceptRecId)return;
 Object.values(r.photos||{}).forEach(p=>p&&s.add(p))});return s}
function samplePhoto(dateKey,view,i){return new Promise(res=>{
 const c=document.createElement('canvas');c.width=900;c.height=1200;const x=c.getContext('2d');
 const h=(258+i*7)%360;const g=x.createLinearGradient(0,0,0,1200);
 g.addColorStop(0,`hsl(${h} 70% 88%)`);g.addColorStop(.55,`hsl(${(h+28)%360} 62% 72%)`);g.addColorStop(1,`hsl(${(h+55)%360} 55% 52%)`);
 x.fillStyle=g;x.fillRect(0,0,900,1200);
 x.fillStyle='hsla(42 95% 92% / .95)';x.beginPath();x.arc(690,250,92,0,7);x.fill();
 const mt=(y,amp,col,ph)=>{x.fillStyle=col;x.beginPath();x.moveTo(0,1200);x.lineTo(0,y);
  for(let px=0;px<=900;px+=45)x.lineTo(px,y+Math.sin((px+ph)/130)*amp);x.lineTo(900,1200);x.closePath();x.fill()};
 mt(770,58,'hsla(262 45% 56% / .55)',i*40);mt(890,48,'hsla(262 46% 42% / .72)',i*70);mt(1010,38,'hsla(262 50% 28% / .88)',i*25);
 x.fillStyle='#241C38';x.beginPath();x.arc(450,668,25,0,7);x.fill();
 x.beginPath();x.moveTo(428,692);x.quadraticCurveTo(450,684,472,692);x.lineTo(478,806);x.lineTo(422,806);x.closePath();x.fill();
 x.fillStyle='rgba(255,255,255,.96)';x.font='700 62px system-ui';x.fillText(fmtShort(dateKey),46,1102);
 x.font='600 33px system-ui';x.fillText(view.toUpperCase()+' VIEW',46,1152);
 x.fillStyle='rgba(255,255,255,.85)';x.font='800 27px system-ui';x.fillText('SAMPLE',752,66);
 c.toBlob(b=>res(b),'image/jpeg',.92)})}
/* ---- tracking wrappers (shared dayRecords via LMTracking) ---- */
const recsFor=t=>LMTracking.recsFor(S(),t);
const recFor=(t,date)=>LMTracking.recFor(S(),t,date);
const isDone=(r,g)=>LMTracking.isComplete(r,g);
const doneMap=t=>LMTracking.doneMap(S(),t);
const partMap=t=>LMTracking.partMap(S(),t);
const streaks=t=>LMTracking.computeStreaks(doneMap(t),todayKey());
const challengeInfo=()=>LMTracking.challengeInfo(S(),todayKey());
const goalOf=t=>t==='unlimited'?S().tracks.unlimited.goal:LMTracking.effectiveGoal(S());
const trackChip=t=>t==='challenge'?`${S().tracks.challenge.days} Days`:t==='daily'?'Daily':'Unlimited';
function ensureChallengeHistory(){const c=S().tracks.challenge;const info=challengeInfo();
 if(info.status==='completed'&&!c.recorded){c.recorded=true;
  S().history.unshift({id:uid('h'),name:c.goal.title,days:c.days,start:c.start,end:info.end,outcome:'completed',achieved:info.achieved});
  save();burst(140);chime();toast(`Challenge complete — ${c.days}/${c.days} days! Legendary.`,'success')}}
function upsertRec(t,date,patch){const scope=LMTracking.scopeOf(t);
 let r=S().records.find(x=>x.scope===scope&&x.date===date);
 if(!r){r={id:uid('r'),scope,date,count:0,photos:{},lighting:null,note:'',ts:Date.now()};S().records.push(r)}
 Object.assign(r,patch);r.ts=Date.now();save();return r}
function toast(msg,type='info',act){const box=$('#toasts');const id='t'+(++App.toastN);
 const el=document.createElement('div');el.className=`toast ${type}`;el.id=id;
 el.innerHTML=`${ic(type==='success'?'check':type==='error'?'x':'info')}<div>${esc(msg)}</div>
  ${act?`<button class="toast-act" data-action="toast-act" data-t="${id}">${esc(act.label)}</button>`:''}
  <button class="toast-x" data-action="toast-x" data-t="${id}" aria-label="Dismiss">${ic('x')}</button>`;
 if(act)el._fn=act.fn;box.appendChild(el);
 while(box.children.length>3)box.firstChild.remove();
 el._timer=setTimeout(()=>dismissToast(id),act?6500:3800)}
function dismissToast(id){const el=document.getElementById(id);if(!el)return;clearTimeout(el._timer);
 el.classList.add('out');setTimeout(()=>el.remove(),300)}
function setUndo(label,restore){App.undo={label,restore}}
function runUndo(){if(!App.undo)return;cancelPurge();const u=App.undo;App.undo=null;u.restore();toast('Restored.','success')}
function clearPurgeTimer(){if(App.purge)clearTimeout(App.purge.timer)}
function cancelPurge(){clearPurgeTimer();App.purge=null}
function schedulePurge(ids,all=false){const prev=App.purge;clearPurgeTimer();
 const base=prev?(prev.all?{ids:[],all:true}:{ids:prev.ids.slice(),all:false}):{ids:[],all:false};
 if(all)base.all=true;else base.ids=[...new Set([...base.ids,...ids])];
 base.timer=setTimeout(async()=>{try{
  if(base.all){const ps=await allPhotos();await delPhotos(ps.map(p=>p.id))}
  else await delPhotos(base.ids)}catch(e){}
  if(App.purge===base)App.purge=null},8000);
 App.purge=base}
function openModal(html){const w=$('#modal');$('#modalCard').innerHTML=
 `<button class="iconbtn sheet-x" data-action="modal-close" aria-label="Close">${ic('x')}</button>`+html;
 w.hidden=false;document.body.style.overflow='hidden'}
function closeModal(){if(App.seeding)return;$('#modal').hidden=true;$('#modalCard').innerHTML='';document.body.style.overflow=''}
function forceCloseModal(){$('#modal').hidden=true;$('#modalCard').innerHTML='';document.body.style.overflow=''}
function confirmModal(title,body,okLabel,fn,danger=true){openModal(
 `<h3>${ic(danger?'info':'shield')}${esc(title)}</h3><p class="sub">${body}</p>
  <div class="btnrow"><button class="btn ghost" data-action="modal-close">Cancel</button>
  <button class="btn ${danger?'danger':'primary'}" id="confirmOk">${esc(okLabel)}</button></div>`);
 $('#confirmOk').onclick=()=>{forceCloseModal();fn()}}
const FX={c:null,x:null,parts:[],raf:0};
function fxInit(){FX.c=$('#fx');FX.x=FX.c.getContext('2d');fxSize();addEventListener('resize',fxSize)}
function fxSize(){const d=Math.min(devicePixelRatio||1,2);FX.c.width=innerWidth*d;FX.c.height=innerHeight*d;FX.x.setTransform(d,0,0,d,0,0)}
function burst(n=90,ox=innerWidth/2,oy=innerHeight*.32){if(!motionOK())return;
 const cols=['#7C3AED','#C026D3','#F59E0B','#16A34A','#2563EB','#F97316'];
 for(let i=0;i<n;i++)FX.parts.push({x:ox+(Math.random()-.5)*60,y:oy,vx:(Math.random()-.5)*9.5,vy:-Math.random()*9-3,
  g:.22,s:Math.random()*7+4,r:Math.random()*6.3,vr:(Math.random()-.5)*.3,c:cols[i%6],l:1,d:.011+Math.random()*.012});
 if(!FX.raf)FX.raf=requestAnimationFrame(fxLoop)}
function fxLoop(){const x=FX.x;x.clearRect(0,0,innerWidth,innerHeight);
 FX.parts=FX.parts.filter(p=>p.l>0&&p.y<innerHeight+40);
 for(const p of FX.parts){p.vy+=p.g;p.x+=p.vx;p.y+=p.vy;p.r+=p.vr;p.l-=p.d;
  x.save();x.globalAlpha=Math.max(p.l,0);x.translate(p.x,p.y);x.rotate(p.r);x.fillStyle=p.c;
  x.fillRect(-p.s/2,-p.s/2,p.s,p.s*.62);x.restore()}
 FX.raf=FX.parts.length?requestAnimationFrame(fxLoop):0;
 if(!FX.parts.length)x.clearRect(0,0,innerWidth,innerHeight)}
let AC=null;
function chime(){if(!S().prefs.sound)return;
 try{AC=AC||new(window.AudioContext||window.webkitAudioContext)();if(AC.state==='suspended')AC.resume();
  const t=AC.currentTime;[[659.25,0],[880,.13]].forEach(([f,dt])=>{const o=AC.createOscillator(),g=AC.createGain();
   o.type='sine';o.frequency.value=f;g.gain.setValueAtTime(0,t+dt);
   g.gain.linearRampToValueAtTime(.16,t+dt+.02);g.gain.exponentialRampToValueAtTime(.001,t+dt+.36);
   o.connect(g).connect(AC.destination);o.start(t+dt);o.stop(t+dt+.4)})}catch(e){}}
function applyPrefs(){const p=S().prefs;document.documentElement.dataset.accent=p.accent;
 document.documentElement.dataset.motion=p.motion?'on':'off'}
function reminderDue(){const n=S().prefs.notif;if(!n.master||!n.reminders||!S().profile)return false;
 const tk=todayKey();if(S().meta.dismissedReminder===tk)return false;
 if(isDone(recFor(S().activeTrack,tk),goalOf(S().activeTrack)))return false;
 const now=new Date();const[h,m]=n.time.split(':').map(Number);
 return now.getHours()*60+now.getMinutes()>=h*60+m}
function maybeQuoteToast(){const n=S().prefs.notif;const tk=todayKey();
 if(n.master&&n.quotes&&S().meta.lastQuote!==tk&&App.route==='home'){
  S().meta.lastQuote=tk;save();const q=QUOTES[new Date().getDate()%QUOTES.length];
  setTimeout(()=>toast(`“${q[0]}”`,'info'),1200)}}
const TITLES={home:'LookMaxing',progress:'Your Progress',log:'Log Today',challenges:'Challenges',
 motivation:'Motivation',notifications:'Notifications',settings:'Settings',goals:'Goal Settings',
 data:'Photo Vault & Data',welcome:'LookMaxing',onboard:'Set Up Your Space'};
const BACK_ROUTES=['log','goals','notifications','data','motivation','onboard'];
function nav(r){if(App.route&&App.route!==r){App.stack.push(App.route);if(App.stack.length>24)App.stack.shift()}
 location.hash='#/'+r}
function readRoute(){const r=(location.hash||'').replace('#/','')||'home';return TITLES[r]?r:'home'}
function render(){clearInterval(App.timers.slide);App.timers.slide=0;
 if(App.lb)closeLB(true);
 let r=readRoute();
 if(!S().profile&&r!=='welcome'&&r!=='onboard')r='welcome';
 if(S().profile&&r==='welcome'&&App.mode==='demo')r='home';
 App.route=r;if(r!=='progress')App.slide=null;
 ensureChallengeHistory();
 renderTop();renderSide();renderBnav();
 const views={welcome:vWelcome,onboard:vOnboard,home:vHome,log:vLog,progress:vProgress,
  challenges:vChallenges,motivation:vMotivation,notifications:vNotifications,settings:vSettings,goals:vGoals,data:vData};
 $('#main').innerHTML=views[r]();
 scrollTo({top:0});
 fillPhotos();mountRing();countUps();
 if(r==='progress')initPlayer();
 if(r==='data')fillStorage();
 if(r==='home')maybeQuoteToast();
 applyPrefs()}
function renderTop(){const r=App.route;const p=S().profile;
 const left=BACK_ROUTES.includes(r)?`<button class="iconbtn" data-action="back" aria-label="Back">${ic('arrow-l')}</button>`
  :`<span class="brandmini">${ic('crown')}</span>`;
 const right=p?`
  ${App.mode==='demo'?`<button class="demo-chip" data-action="demo-toggle" title="Exit demo">DEMO</button>`:''}
  <button class="iconbtn" data-action="sound" aria-label="Toggle sound">${ic(S().prefs.sound?'sound':'sound-off')}</button>
  <button class="iconbtn ${reminderDue()?'dot':''}" data-action="nav" data-route="notifications" aria-label="Notifications">${ic('bell')}</button>
  <button class="avatar" data-action="nav" data-route="settings" aria-label="Profile">${esc(p.name[0].toUpperCase())}</button>`
  :`<button class="iconbtn" data-action="sound" aria-label="Toggle sound">${ic(S().prefs.sound?'sound':'sound-off')}</button>`;
 $('#top').innerHTML=`<div class="top-left">${left}</div><div class="top-title">${esc(TITLES[r])}</div><div class="top-right">${right}</div>`}
function renderSide(){const el=$('#side');const p=S().profile;
 if(!p){el.innerHTML='';el.hidden=true;return}
 el.hidden=false;
 const st=streaks(S().activeTrack);const q=QUOTES[new Date().getDate()%QUOTES.length];
 const items=[['home','home','Home'],['progress','chart','Progress'],['challenges','trophy','Challenges'],['motivation','spark','Motivation'],['settings','gear','Settings']];
 el.innerHTML=`
  <div class="brand">${ic('crown')}<span class="wordmark">Look<span>Maxing</span></span></div>
  <nav class="snav">${items.map(([r,i,l])=>`<button class="snav-item ${App.route===r||(r==='home'&&App.route==='log')?'on':''}" data-action="nav" data-route="${r}">${ic(i)}${l}</button>`).join('')}
   <button class="snav-item" data-action="open-log">${ic('camera')}Log Today</button></nav>
  <div class="side-streak">${ic('flame','flame-flicker')}<div><b>${st.cur} days</b><span>CURRENT STREAK</span></div></div>
  <div class="side-quote">“${esc(q[0])}”</div>
  <div class="side-foot">v1.1.0 · shared dayRecords</div>`}
function renderBnav(){const el=$('#bnav');
 if(!S().profile){el.innerHTML='';el.hidden=true;return}
 el.hidden=false;const r=App.route;
 const it=(rt,i,l)=>`<button class="bnav-item ${r===rt?'on':''}" data-action="nav" data-route="${rt}">${ic(i)}${l}</button>`;
 el.innerHTML=it('home','home','Home')+it('progress','chart','Progress')+
  `<button class="fab ${r==='log'?'on':''}" data-action="open-log" aria-label="Log today">${ic('camera')}</button>`+
  it('challenges','trophy','Challenges')+it('settings','gear','Settings')}
function mountRing(){const r=$('#ringFg');if(!r)return;const C=+r.dataset.c,p=+r.dataset.p;
 r.style.strokeDashoffset=C;requestAnimationFrame(()=>requestAnimationFrame(()=>{r.style.strokeDashoffset=C*(1-clamp(p,0,1))}))}
function countUps(){$$('[data-countup]').forEach(el=>{const target=+el.dataset.countup;
 if(!motionOK()||target===0){el.textContent=target;return}
 const t0=performance.now(),dur=650;const step=t=>{const k=clamp((t-t0)/dur,0,1);
  el.textContent=Math.round(target*(1-Math.pow(1-k,3)));if(k<1)requestAnimationFrame(step)};
 requestAnimationFrame(step)})}
const footer=()=>`<div class="foot anim">${ic('crown')}LookMaxing · Progress, not perfection — no ratings, no comparisons.</div>`;
function modePills(){const t=S().activeTrack;const c=S().tracks.challenge;
 return `<div class="pills anim" role="tablist">
  <button class="pill ${t==='daily'?'on':''}" data-action="mode" data-track="daily">Daily</button>
  <button class="pill ${t==='challenge'?'on':''}" data-action="mode" data-track="challenge">${c.days} Days</button>
  <button class="pill ${t==='unlimited'?'on':''}" data-action="mode" data-track="unlimited">Unlimited</button></div>`}
function encourageLine(st){if(st.cur>=30)return['A month of kept promises.','You are the person who shows up. Keep going! 💪'];
 if(st.cur>=7)return['You\u2019re doing great!','A full week of consistency. Keep going, you\u2019re on the right track! 💪'];
 if(st.cur>=1)return['The chain is alive.','Every day you log makes the next one easier. 🌱'];
 return['Today is day one.','The best time to start was yesterday. The second best is now. ✨']}
function vWelcome(){const p=S().profile;
 return `<div class="hero anim">
  <svg class="hero-crown" viewBox="0 0 100 100" aria-hidden="true">
   <g fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round">
    <path d="M50 8 L31 72"/><path d="M50 8 L69 72"/><path d="M12 22 L40 72"/><path d="M12 22 L64 72"/>
    <path d="M88 22 L60 72"/><path d="M88 22 L36 72"/><path d="M22 76 Q50 85 78 76"/><path d="M30 90 Q50 99 70 90"/></g></svg>
  <h1 class="wordmark">Look<span>Maxing</span></h1>
  <p class="tag">Upgrade Your Look,<br><em>Unlock Your Best Self</em></p>
  <div class="hero-sil" aria-hidden="true">
   <svg viewBox="0 0 210 170"><defs><linearGradient id="harr" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#C4B5FD"/><stop offset="1" stop-color="#8B5CF6"/></linearGradient></defs>
    <path d="M150 20 L196 66 L172 66 L172 150 L128 150 L128 66 L104 66 Z" fill="url(#harr)" opacity=".55"/>
    <circle cx="88" cy="52" r="24" fill="#2A2140"/>
    <path d="M46 96 Q50 74 68 70 Q88 62 108 70 Q126 74 130 96 L136 170 L40 170 Z" fill="#241C38"/>
    <path d="M62 92 Q88 78 114 92" fill="none" stroke="#3B2F5C" stroke-width="5" stroke-linecap="round"/></svg></div>
  ${p?`<p class="tag" style="font-size:14px">Welcome back, <b>${esc(p.name)}</b> 👋</p>
   <button class="btn primary block" data-action="nav" data-route="home">Continue ${ic('arrow-r')}</button>
   <div class="btnrow" style="margin-top:10px">
    <button class="btn ghost" data-action="demo-toggle">Explore demo</button>
    <button class="btn ghost" data-action="welcome-reset">Start over</button></div>`
  :window.Cloud&&window.Cloud.user?`<p class="tag" style="font-size:14px">Google account connected. Create your profile to begin.</p>
   <button class="btn primary block" data-action="welcome-start">${ic('arrow-r')} Get Started</button>
   <button class="btn ghost block" data-action="cloud-signout" style="margin-top:10px">Sign out</button>`
  :`<button class="btn primary block" data-action="cloud-google">${ic('shield')} Continue with Google</button>
   <button class="btn ghost block" data-action="nav" data-route="account" style="margin-top:10px">Sign in with email</button>
   <div class="hint" style="text-align:center;margin:12px 0 4px">Sign in first, then create your LookMaxing profile.</div>
   <button class="btn ghost block" data-action="demo-toggle" style="margin-top:10px">${ic('spark')} Explore with sample data</button>`}
  <div class="feats">
   <div class="feat">${ic('check')}3 tracking modes</div>
   <div class="feat">${ic('check')}Photo journey</div>
   <div class="feat">${ic('check')}Streaks & challenges</div>
   <div class="feat">${ic('check')}Private on-device vault</div></div>
  <div class="hero-foot">${ic('flame')}Local-first · your photos never leave this device</div>
 </div>${footer()}`}
function vOnboard(){const o=App.onboard,d=o.data;
 const dots=`<div class="step-dots anim">${[1,2,3].map(i=>`<span class="sdot ${o.step===i?'on':o.step>i?'done':''}"></span>`).join('')}</div>`;
 if(o.step===1)return `${dots}<div class="card anim"><h2 class="ob-title">Who is showing up?</h2>
  <p class="ob-sub">Your profile stays on this device. Height is optional.</p>
  <div class="field" id="f-obname"><label>Your name</label>
   <input class="input" id="obName" data-inp="ob-name" maxlength="40" placeholder="e.g. Sunny" value="${esc(d.name)}">
   <span class="err-msg">Please enter a name (2–40 characters).</span></div>
  <div class="field" id="f-obheight"><label>Height <small>(optional, cm)</small></label>
   <input class="input" id="obHeight" data-inp="ob-height" type="number" inputmode="numeric" min="80" max="250" placeholder="e.g. 172" value="${esc(d.height)}">
   <span class="err-msg">Height must be between 80 and 250 cm — or leave it empty.</span></div>
  <button class="btn primary block" data-action="ob-next">Continue ${ic('arrow-r')}</button></div>${footer()}`;
 if(o.step===2){const modes=[['daily','calendar','Daily','An everyday habit. Independent streak, no end date.'],
  ['challenge30','trophy','30-Day Challenge','A fixed sprint. Miss a day and the run breaks.'],
  ['challenge60','trophy','60-Day Challenge','Double the runway, double the proof.'],
  ['unlimited','infinity','Unlimited','No target end. Keep the chain alive forever.']];
  const numeric=d.mode!=='unlimited';
  return `${dots}<div class="card anim"><h2 class="ob-title">Pick your track</h2>
  <p class="ob-sub">You can run all three later — this sets your starting focus.</p>
  <div class="modegrid">${modes.map(([m,i,t,s])=>`<button class="modecard ${d.mode===m?'on':''}" data-action="ob-mode" data-mode="${m}">${ic(i)}<b>${t}</b><span>${s}</span></button>`).join('')}</div>
  <div class="field" id="f-obtitle"><label>Goal name</label>
   <input class="input" id="obTitle" data-inp="ob-title" maxlength="60" value="${esc(d.title)}" placeholder="e.g. Do 100 reps">
   <span class="err-msg">Give your goal a name.</span></div>
  ${numeric?`<div class="frow">
   <div class="field" id="f-obtarget"><label>Daily target</label>
    <input class="input" id="obTarget" data-inp="ob-target" type="number" inputmode="numeric" min="1" max="100000" value="${esc(d.target)}">
    <span class="err-msg">Target must be 1–100000.</span></div>
   <div class="field" id="f-obunit"><label>Unit</label>
    <input class="input" id="obUnit" data-inp="ob-unit" maxlength="16" value="${esc(d.unit)}" placeholder="reps / min / pages">
    <span class="err-msg">Add a unit (max 16 chars).</span></div></div>`
  :`<p class="hint">Unlimited mode logs one session per day — a front photo keeps the chain honest.</p>`}
  <div class="btnrow"><button class="btn ghost" data-action="ob-back">${ic('arrow-l')} Back</button>
  <button class="btn primary" data-action="ob-next">Continue ${ic('arrow-r')}</button></div></div>${footer()}`}
 return `${dots}<div class="card anim"><h2 class="ob-title">Guard the habit</h2>
  <p class="ob-sub">In-app reminders are live now; system push arrives with the Android app.</p>
  <div class="field"><label>Preferred reminder time</label>
   <input class="input" id="obTime" data-inp="ob-time" type="time" value="${esc(d.time)}"></div>
  <div class="encourage" style="margin-bottom:16px">${ic('shield')}<div><b>Private by design</b><span>Photos are stored in your device vault at original quality. Nothing is uploaded, scored or compared.</span></div></div>
  <div class="btnrow"><button class="btn ghost" data-action="ob-back">${ic('arrow-l')} Back</button>
  <button class="btn primary" data-action="ob-finish">${ic('crown')} Create my space</button></div></div>${footer()}`}
function vHome(){const t=S().activeTrack,g=goalOf(t),tk=todayKey();
 const rec=recFor(t,tk);const count=rec?rec.count:0;const done=isDone(rec,g);
 const pct=g.target?count/g.target:0;const st=streaks(t);const ci=challengeInfo();
 const C=2*Math.PI*52;const enc=encourageLine(st);
 let banner;
 if(t==='challenge'){
  if(ci.status==='none')banner=`<div class="banner soft anim"><span class="b-kicker">Challenge</span>
   <h2>No active challenge</h2><p>Start a 30 or 60-day run and build unbreakable proof.</p>
   <button class="btn primary" data-action="start-ch">${ic('trophy')} Start a challenge</button></div>`;
  else if(ci.status==='broken')banner=`<div class="banner broken anim"><span class="b-kicker">Challenge broken</span>
   <h2>The chain snapped on ${fmtShort(ci.brokenAt)}</h2>
   <p>${ci.achieved}/${S().tracks.challenge.days} days were completed. The streak and the run break together — restart fresh, or keep going in Daily.</p>
   <div class="btnrow"><button class="btn ghost" data-action="ch-restart">${ic('refresh')} Restart challenge</button>
   <button class="btn ghost" data-action="mode" data-track="daily">Switch to Daily</button></div></div>`;
  else if(ci.status==='completed')banner=`<div class="banner anim"><span class="b-kicker">Challenge complete 🏆</span>
   <h2>${S().tracks.challenge.days}/${S().tracks.challenge.days} — you did it!</h2>
   <p>${esc(g.title)} every single day. Start another run when you are ready.</p>
   <button class="btn ghost" data-action="start-ch">${ic('trophy')} Start a new challenge</button><span class="b-emoji">🏆</span></div>`;
  else banner=`<div class="banner anim"><span class="b-kicker">Your daily challenge · Day ${dayDiff(S().tracks.challenge.start,tk)+1} of ${S().tracks.challenge.days}</span>
   <h2>${esc(g.title)} today! 💪</h2><p>Stay consistent, get stronger.</p><span class="b-emoji">🏋️</span></div>`}
 else if(t==='daily')banner=`<div class="banner anim"><span class="b-kicker">Daily habit</span>
  <h2>${esc(g.title)} today! 💪</h2><p>${ci.status!=='none'?'Shared with your active challenge — one log feeds both.':'An independent streak — no end date, just momentum.'}</p><span class="b-emoji">📅</span></div>`;
 else banner=`<div class="banner anim"><span class="b-kicker">Unlimited mode</span>
  <h2>Keep the chain alive ∞</h2><p>${esc(g.title)} — no time limit. Keep going!</p><span class="b-emoji">♾️</span></div>`;
 const completedStat=t==='challenge'?`${ci.achieved||0}/${S().tracks.challenge.days}`:`${st.total}`;
 const remind=reminderDue()?`<div class="remind anim">${ic('bell')}<div>Reminder: today's ${esc(g.title.toLowerCase())} isn't logged yet.</div>
  <button class="btn sm soft" data-action="open-log">Log now</button>
  <button class="iconbtn" data-action="dismiss-remind" aria-label="Dismiss">${ic('x')}</button></div>`:'';
 const canLog=!(t==='challenge'&&ci.status==='none');
 const recent=recsFor(t).filter(r=>r.photos&&r.photos.front).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,3);
 const pinned=S().prefs.pinnedNote&&S().notes.find(n=>n.id===S().prefs.pinnedNote);
 const q=pinned?[pinned.body.length>140?pinned.body.slice(0,140)+'…':pinned.body,pinned.title]:QUOTES[new Date().getDate()%QUOTES.length];
 return `${modePills()}${banner}${remind}
 <div class="statgrid anim">
  <div class="stat"><span class="stat-ico v">${ic('calendar')}</span><b>${trackChip(t)}</b><span>Target</span></div>
  <div class="stat"><span class="stat-ico g">${ic('check')}</span><b data-countup="${parseInt(completedStat)||0}">${completedStat}</b><span>Completed</span></div>
  <div class="stat"><span class="stat-ico a">${ic('flame','flame-flicker')}</span><b data-countup="${st.cur}">${st.cur}</b><span>Streak</span></div></div>
 <div class="card today-card anim"><div class="sect-title">${ic('target')}Today's Progress</div>
  <div class="row">
   <div class="ringwrap"><svg viewBox="0 0 128 128">
    <circle class="ring-bg" cx="64" cy="64" r="52"/>
    <circle class="ring-fg" id="ringFg" cx="64" cy="64" r="52" data-c="${C}" data-p="${pct}" stroke-dasharray="${C}" stroke-dashoffset="${C}"/></svg>
    <div class="ring-txt" id="ringPct">${Math.round(clamp(pct,0,1)*100)}%</div></div>
   <div class="today-info">
    <div class="today-count"><span id="cntNow">${count}</span> <small>/ ${g.target} ${esc(g.unit)}</small></div>
    <div class="bar"><i id="barFill" style="width:${clamp(pct,0,1)*100}%"></i></div>
    <div class="togo ${done?'done':''}" id="toGo">${done?'Completed — beautifully done ✓':count>=g.target?'Target hit — add your front photo to lock it in':`${g.target-count} ${esc(g.unit)} to go`}</div>
   </div></div>
  ${canLog?`<div class="stepper">
   <button class="stepbtn" data-action="qa" data-d="-1" aria-label="Minus one">${ic('minus')}</button>
   <input class="countinput" id="qaInput" data-inp="count" type="number" inputmode="numeric" min="0" value="${count}" aria-label="Today's count">
   <button class="stepbtn" data-action="qa" data-d="1">${ic('plus')}1</button>
   <button class="stepbtn" data-action="qa" data-d="5">+5</button>
   <button class="stepbtn" data-action="qa" data-d="10">+10</button>
   <span class="saved-hint" id="savedHint">Saved ✓</span></div>`:''}
  <div class="window">${ic('clock')}Day window: 12:00 AM – 11:59 PM · resets at midnight</div>
  <div class="btnrow" style="margin-top:14px">
   ${canLog?`<button class="btn primary" data-action="open-log">${ic('check')} ${done?'Update today\u2019s log':'Log Today'}</button>`:`<button class="btn primary" data-action="start-ch">${ic('trophy')} Start challenge</button>`}
   <button class="btn ghost" data-action="nav" data-route="progress">View Progress ${ic('arrow-r')}</button></div></div>
 ${recent.length?`<div class="card pad-sm anim"><div class="sect-title">${ic('image')}Recent journal</div>
  <div class="mini-photos">${recent.map(r=>`<button class="gthumb ph loading" data-action="open-day" data-date="${r.date}">
   <img data-pid="${r.photos.front}" alt="Front photo ${fmtShort(r.date)}"><span class="chip">${fmtShort(r.date)}</span></button>`).join('')}</div></div>`:''}
 <div class="card pad-sm anim" style="cursor:pointer" data-action="nav" data-route="motivation">
  <div class="sect-title">${ic('bulb')}Daily Motivation</div>
  <p style="font-size:13.5px;color:var(--muted);line-height:1.6">“${esc(q[0])}”</p>
  <div style="display:flex;justify-content:flex-end;margin-top:8px"><span class="chip">Read More ${ic('arrow-r')}</span></div></div>
 <div class="encourage anim">${ic('crown')}<div><b>${enc[0]}</b><span>${enc[1]}</span></div></div>
 ${footer()}`}
function vLog(){const t=S().activeTrack,g=goalOf(t),tk=todayKey();const ci=challengeInfo();
 if(t==='challenge'&&ci.status==='none')return `<div class="card anim"><div class="empty">
  <span class="e-ico">${ic('trophy')}</span><b>No active challenge</b><p>Start a challenge first, or switch to Daily / Unlimited to log today.</p>
  <button class="btn primary" data-action="start-ch">Start a challenge</button></div></div>`;
 const rec=recFor(t,tk);
 if(!App.logDraft||App.logDraft.date!==tk||App.logDraft.track!==t){
  App.logDraft={date:tk,track:t,count:rec?rec.count:0,lighting:rec?rec.lighting:null,note:rec?rec.note:'',photos:{...(rec?rec.photos:{})}}}
 const d=App.logDraft;const done=isDone(rec,g);
 const head=done?`<div class="great anim"><div class="bigcheck">${ic('check')}</div>
  <h2>Great Job!</h2><p>You completed your daily goal. You can still update photos or notes.</p></div>`
  :`<div class="card pad-sm anim" style="text-align:center"><b class="fd" style="font-size:17px">${fmtLong(tk)}</b>
  <p style="font-size:13px;color:var(--muted)">${esc(g.title)} · target ${g.target} ${esc(g.unit)} · ${TRACK_LABEL[t]} track</p></div>`;
 return `${head}
 <form class="card anim" data-form="log" novalidate>
  <div class="sect-title">${ic('target')}Today's count</div>
  <div class="stepper" style="margin-top:0">
   <button type="button" class="stepbtn" data-action="qa-log" data-d="-1">${ic('minus')}</button>
   <input class="countinput" id="logCount" data-inp="log-count" type="number" inputmode="numeric" min="0" value="${d.count}" aria-label="Count">
   <button type="button" class="stepbtn" data-action="qa-log" data-d="1">${ic('plus')}1</button>
   <button type="button" class="stepbtn" data-action="qa-log" data-d="5">+5</button>
   <button type="button" class="stepbtn" data-action="qa-log" data-d="10">+10</button>
   <span class="togo" style="margin-left:auto">${g.target} ${esc(g.unit)} target</span></div>
  <div class="divider"></div>
  <div class="sect-title">${ic('camera')}Upload Your Photos <small style="font-weight:500;color:var(--muted);font-size:11px">· original quality, on-device</small></div>
  <div class="slots" id="slots">${slotsHTML(d)}</div>
  <div class="field" id="f-light" style="margin-top:16px"><label>Lighting condition <small>(required)</small></label>
   <select class="select" id="logLight" data-inp="lighting">
    <option value="">Select lighting…</option>
    ${LIGHTS.map(([v,l])=>`<option value="${v}" ${d.lighting===v?'selected':''}>${l}</option>`).join('')}
   </select><span class="err-msg">Please select the lighting condition — consistency keeps your journey honest.</span></div>
  <div class="field"><label>Note <small>(optional)</small></label>
   <textarea class="textarea" id="logNote" data-inp="log-note" maxlength="200" placeholder="How did it feel today?">${esc(d.note)}</textarea>
   <div class="hint"><span id="noteLeft">${200-d.note.length}</span> characters left</div></div>
  <div class="reqlist" id="reqList">${reqListHTML(d,g)}</div>
  <button class="btn primary block" type="submit">${ic('check')} ${done?'Update today\u2019s log':'Save Progress'}</button>
  <p class="hint" style="text-align:center;margin-top:10px">${ic('shield')} Originals are kept in your private device vault — no upscaling, no compression, no uploads.</p>
 </form>
 <input type="file" id="photoInput" data-inp="photo" accept="image/*" hidden>
 ${footer()}`}
function slotsHTML(d){return VIEWS.map(v=>{const pid=d.photos[v];const req=v==='front';
 if(pid)return `<div class="slot filled ph loading" data-action="pick" data-slot="${v}" role="button" title="Tap to replace" aria-label="Replace ${v} photo">
  <img data-pid="${pid}" alt="${v} view preview">
  <button type="button" class="slot-x" data-action="slot-remove" data-slot="${v}" aria-label="Remove ${v} photo">${ic('x')}</button>
  <span class="slot-view">${v}</span></div>`;
 return `<button type="button" class="slot ${req?'req':''}" data-action="pick" data-slot="${v}">
  <span class="${req?'req-tag':'opt-tag'}">${req?'REQUIRED':'OPTIONAL'}</span>
  ${ic('image')}<span>${v==='front'?'Front view':v==='left'?'Left side':'Right side'}</span>
  <span style="font-size:10.5px;font-weight:600;color:var(--muted)">Tap to choose</span></button>`}).join('')}
function reqListHTML(d,g){const items=[[!!d.photos.front,'Front-view photo'],[!!d.lighting,'Lighting selected'],[d.count>=g.target,`Count reaches ${g.target} ${g.unit} (needed to complete the day)`]];
 return items.map(([ok,l])=>`<div class="reqline ${ok?'ok':''}">${ic('check')}${esc(l)}</div>`).join('')}
function vProgress(){const t=S().activeTrack;const st=streaks(t);const ci=challengeInfo();
 const now=new Date();if(App.ui.calY==null){App.ui.calY=now.getFullYear();App.ui.calM=now.getMonth()}
 const enc=encourageLine(st);const items=galleryItems();
 return `${modePills()}
 <div class="desk-2col">
 <div class="card anim"><div class="cal-head">
   <button class="iconbtn" data-action="cal-prev" aria-label="Previous month">${ic('chev-l')}</button>
   <b>${MONTHS[App.ui.calM]} ${App.ui.calY}</b>
   <button class="iconbtn" data-action="cal-next" aria-label="Next month">${ic('chev-r')}</button></div>
  <div class="cal-grid">${DOW.map(d=>`<span class="cal-dow">${d}</span>`).join('')}${calCells(t)}</div>
  <div class="legend"><span><i class="l-done"></i>Done</span><span><i class="l-part"></i>Partial</span>
   ${t==='challenge'?'<span><i class="l-miss"></i>Missed</span>':''}<span><i class="l-today"></i>Today</span></div></div>
 <div class="stack">
  <div class="statgrid anim">
   <div class="stat"><span class="stat-ico a">${ic('star')}</span><b data-countup="${st.cur}">${st.cur}</b><span>Current streak</span></div>
   <div class="stat"><span class="stat-ico v">${ic('trophy')}</span><b data-countup="${st.best}">${st.best}</b><span>Best streak</span></div>
   <div class="stat"><span class="stat-ico m">${ic('target')}</span><b>${trackChip(t)}</b><span>Target mode</span></div></div>
  ${t==='challenge'&&ci.status==='broken'?`<div class="banner broken anim" style="padding:15px 16px"><span class="b-kicker">Run broken · ${fmtShort(ci.brokenAt)}</span>
   <p style="margin-top:4px">${ci.achieved}/${S().tracks.challenge.days} days completed. Streak and challenge break together.</p>
   <button class="btn ghost sm" data-action="ch-restart">${ic('refresh')} Restart</button></div>`:''}
  <div class="encourage anim">${ic('crown')}<div><b>${enc[0]}</b><span>${enc[1]}</span></div></div>
 </div></div>
 <div class="card anim" id="galleryCard">
  <div class="sect-title">${ic('image')}Photo Journey</div>
  ${galleryControls()}
  <div id="galBody">${galleryBody(items)}</div></div>
 ${footer()}`}
function calCells(t){const y=App.ui.calY,m=App.ui.calM;const first=new Date(y,m,1);
 const dim=new Date(y,m+1,0).getDate();const startDow=first.getDay();const tk=todayKey();
 const dm=doneMap(t),pm=partMap(t);const c=S().tracks.challenge;const ci=challengeInfo();
 let html='';for(let i=0;i<startDow;i++)html+='<span class="day out"></span>';
 for(let d=1;d<=dim;d++){const k=keyOf(new Date(y,m,d));const future=k>tk;
  let cls='day',mark='';
  if(future)cls+=' future';
  else if(dm[k]){cls+=' done';mark=ic('check','day-mark')}
  else if(t==='challenge'&&ci.status!=='none'&&k>=c.start&&k<=ci.end&&k<tk){cls+=' missed';mark=ic('x','day-mark')}
  else if(pm[k])cls+=' partial';
  if(k===tk)cls+=' today';
  html+=`<button class="${cls}" ${future?'disabled':''} data-action="open-day" data-date="${k}" aria-label="${fmtLong(k)}">
   <span class="day-num">${d}</span>${mark}</button>`}
 return html}
function galleryControls(){const u=App.ui;const views=S().prefs.views;
 return `<div class="viewchips">
  ${['front','left','right','all'].map(v=>`<button class="vchip ${u.galFilter===v?'on':''}" data-action="gal-filter" data-v="${v}">${v==='all'?'All views':v[0].toUpperCase()+v.slice(1)}</button>`).join('')}
  <button class="vchip ${u.galOrder==='asc'?'on':''}" data-action="gal-order" title="Chronological order">${u.galOrder==='asc'?'Oldest → New':'New → Old'}</button>
  <button class="vchip ${u.compare?'on':''}" data-action="gal-compare">${ic('image')} Before / After</button></div>
 <div class="searchwrap">${ic('image')}<input class="input" data-inp="gal-q" placeholder="Search by date (e.g. Dec 12) or note…" value="${esc(u.galQ)}"></div>
 <div class="savedrow">${views.map(v=>`<span class="savedchip"><button data-action="view-apply" data-id="${v.id}">${esc(v.name)}</button>
  <button data-action="view-del" data-id="${v.id}" aria-label="Delete view">${ic('x')}</button></span>`).join('')}
  <button class="vchip" data-action="view-save-open">${ic('plus')} Save view</button></div>`}
function galleryItems(){const t=S().activeTrack;const u=App.ui;
 let recs=recsFor(t).filter(r=>r.photos&&(r.photos.front||r.photos.left||r.photos.right));
 if(u.galQ){const q=u.galQ.toLowerCase();recs=recs.filter(r=>fmtShort(r.date).toLowerCase().includes(q)||fmtLong(r.date).toLowerCase().includes(q)||(r.note||'').toLowerCase().includes(q))}
 recs.sort((a,b)=>u.galOrder==='asc'?a.date.localeCompare(b.date):b.date.localeCompare(a.date));
 const items=[];recs.forEach(r=>{const vs=u.galFilter==='all'?VIEWS:[u.galFilter];
  vs.forEach(v=>{if(r.photos[v])items.push({date:r.date,view:v,pid:r.photos[v],recId:r.id,note:r.note})})});
 return items}
function galleryBody(items){const u=App.ui;
 if(!items.length)return `<div class="empty"><span class="e-ico">${ic('camera')}</span>
  <b>No photos here yet</b><p>${u.galQ?'Nothing matches your search.':'Log today with a front photo and your journey starts building itself.'}</p>
  ${u.galQ?'':`<button class="btn primary" data-action="open-log">${ic('camera')} Log today</button>`}</div>`;
 if(u.compare){const fronts=items.filter(i=>i.view==='front');
  if(fronts.length<2)return `<div class="empty"><span class="e-ico">${ic('image')}</span><b>Need two front photos</b><p>Log at least two days to unlock Before / After.</p></div>`;
  const a=fronts[0],b=fronts[fronts.length-1];const dd=Math.abs(dayDiff(a.date,b.date));
  return `<div class="compare" style="margin-top:12px">
   <figure class="cmp-fig ph loading"><img data-pid="${a.pid}" alt="Before, ${fmtShort(a.date)}"><figcaption class="chip">Before · ${fmtShort(a.date)}</figcaption></figure>
   <figure class="cmp-fig ph loading"><img data-pid="${b.pid}" alt="After, ${fmtShort(b.date)}"><figcaption class="chip">After · ${fmtShort(b.date)}</figcaption></figure></div>
   <div class="cmp-delta"><span class="chip info">${ic('clock')} ${dd} days of showing up</span></div>${galGrid(items)}`}
 return `<div class="player">
  <div class="stage" id="stage">
   <img id="slideA" class="show" alt="Journey photo"><img id="slideB" alt="Journey photo">
   <div class="cap"><span class="chip" id="slideCap"></span><span class="chip" id="slideView"></span></div>
   <span class="idx" id="slideIdx"></span></div>
  <div class="pbar"><i id="pbarFill"></i></div>
  <div class="pcontrols">
   <button class="pbtn" data-action="slide-prev" aria-label="Previous photo">${ic('chev-l')}</button>
   <button class="pbtn big" data-action="slide-play" id="playBtn" aria-label="Play or pause">${ic('pause')}</button>
   <button class="pbtn" data-action="slide-next" aria-label="Next photo">${ic('chev-r')}</button></div>
  <div class="prow"><label>Auto-slide</label>
   <input class="slider" type="range" min="1" max="10" step="1" value="${S().prefs.slideInterval}" data-inp="interval" id="ivSlider" aria-label="Slide interval">
   <span class="ivalue" id="ivVal">${S().prefs.slideInterval}s</span></div></div>${galGrid(items)}`}
function galGrid(items){return `<div class="gal-grid">${items.map((it,i)=>`
 <button class="gthumb ph loading" data-action="lb-open" data-i="${i}" aria-label="Open ${it.view} photo from ${fmtShort(it.date)}">
  <img data-pid="${it.pid}" alt="${it.view} view, ${fmtShort(it.date)}">
  <span class="vtag">${it.view[0].toUpperCase()}</span><span class="chip">${fmtShort(it.date)}</span></button>`).join('')}</div>`}
function vChallenges(){const c=S().tracks.challenge;const ci=challengeInfo();
 const stD=streaks('daily'),stU=streaks('unlimited');
 const active=`
 ${ci.status==='none'?`<div class="card anim"><div class="empty"><span class="e-ico">${ic('trophy')}</span>
  <b>No active challenge</b><p>Fixed runs share their records with their streak — miss a day and both break together.</p>
  <button class="btn primary" data-action="start-ch">${ic('trophy')} Start a challenge</button></div></div>`
 :`<div class="card anim"><div style="display:flex;align-items:center;gap:12px">
   <span class="stat-ico a" style="width:46px;height:46px">${ic('trophy')}</span>
   <div style="flex:1"><b class="fd" style="font-size:16px">${c.days}-Day Challenge</b>
    <p style="font-size:12.5px;color:var(--muted)">${esc(c.goal.title)} daily · ${fmtShort(c.start)} → ${fmtShort(ci.end)}</p></div>
   ${ci.status==='active'?'<span class="badge warn">🔥 Active</span>':ci.status==='broken'?'<span class="badge bad">Broken</span>':'<span class="badge ok">Completed 🏆</span>'}</div>
  <div class="bar" style="margin-top:14px"><i style="width:${(ci.achieved/c.days)*100}%"></i></div>
  <div style="display:flex;justify-content:space-between;font-size:12.5px;font-weight:700;color:var(--muted)">
   <span>${ci.achieved} / ${c.days} days</span><span>${ci.status==='active'?ci.daysLeft+' days left':ci.status==='broken'?'Broke '+fmtShort(ci.brokenAt):'Finished '+fmtShort(ci.end)}</span></div>
  ${ci.status==='broken'?`<p class="hint" style="margin-top:8px">The daily streak and the challenge share completion records — they broke together on the missed day.</p>`:''}
  <div class="btnrow" style="margin-top:14px">
   <button class="btn soft" data-action="mode" data-track="challenge">${ic('chart')} Open track</button>
   ${ci.status!=='completed'?`<button class="btn ghost" data-action="ch-restart">${ic('refresh')} Restart</button>
   <button class="btn danger" data-action="ch-abandon">${ic('x')} Abandon</button>`
   :`<button class="btn primary" data-action="start-ch">${ic('trophy')} New challenge</button>`}</div></div>`}
 <div class="card anim"><div style="display:flex;align-items:center;gap:12px">
  <span class="stat-ico v" style="width:46px;height:46px">${ic('calendar')}</span>
  <div style="flex:1"><b class="fd" style="font-size:16px">Daily</b>
   <p style="font-size:12.5px;color:var(--muted)">${esc(S().tracks.daily.goal.title)} · ${ci.status!=='none'?'shared with active challenge':'independent streak'}</p></div>
  <span class="badge ok">${ci.status!=='none'?'Shared':'Independent'}</span></div>
  <div class="kv" style="margin-top:8px"><span>${ic('flame')}Streak</span><b>${stD.cur} days</b></div>
  <div class="kv"><span>${ic('check')}Total completed</span><b>${stD.total} days</b></div>
  <button class="btn soft block" style="margin-top:12px" data-action="mode" data-track="daily">Open Daily track ${ic('arrow-r')}</button></div>
 <div class="card anim"><div style="display:flex;align-items:center;gap:12px">
  <span class="stat-ico b" style="width:46px;height:46px">${ic('infinity')}</span>
  <div style="flex:1"><b class="fd" style="font-size:16px">Unlimited</b>
   <p style="font-size:12.5px;color:var(--muted)">No time limit. Keep going!</p></div>
  <span class="badge ok">∞ Independent</span></div>
  <div class="kv" style="margin-top:8px"><span>${ic('flame')}Streak</span><b>${stU.cur} days</b></div>
  <div class="kv"><span>${ic('check')}Sessions logged</span><b>${stU.total}</b></div>
  <button class="btn soft block" style="margin-top:12px" data-action="mode" data-track="unlimited">Open Unlimited track ${ic('arrow-r')}</button></div>`;
 const hist=S().history.length?`<div class="card anim"><div class="sect-title">${ic('clock')}History</div>
  ${S().history.map(h=>`<div class="hist-item">
   <span class="h-ico" style="background:${h.outcome==='completed'?'var(--ok-soft)':h.outcome==='broken'?'var(--bad-soft)':'var(--warn-soft)'};color:${h.outcome==='completed'?'var(--ok)':h.outcome==='broken'?'var(--bad)':'var(--amber)'}">${ic(h.outcome==='completed'?'trophy':h.outcome==='broken'?'x':'clock')}</span>
   <div><b>${esc(h.name)}</b><span>${h.days}-day run · ${fmtShort(h.start)} → ${fmtShort(h.end)} · ${h.achieved}/${h.days} days</span></div>
   <span class="badge ${h.outcome==='completed'?'ok':h.outcome==='broken'?'bad':'warn'}">${h.outcome}</span>
   <button class="iconbtn" data-action="hist-del" data-id="${h.id}" aria-label="Delete history entry">${ic('trash')}</button></div>`).join('')}</div>`
 :`<div class="card anim"><div class="empty"><span class="e-ico">${ic('clock')}</span><b>No history yet</b><p>Finished, broken and abandoned runs will be archived here.</p></div></div>`;
 return `<div class="pills anim">
  <button class="pill ${App.ui.chTab!=='hist'?'on':''}" data-action="ch-tab" data-tab="active">Active</button>
  <button class="pill ${App.ui.chTab==='hist'?'on':''}" data-action="ch-tab" data-tab="hist">History</button></div>
 ${App.ui.chTab==='hist'?hist:active}${footer()}`}
function vMotivation(){const u=App.ui;const idx=u.quoteIdx!=null?u.quoteIdx:new Date().getDate()%QUOTES.length;
 const q=QUOTES[idx];const notes=S().notes.filter(n=>!u.noteQ||(n.title+' '+n.body).toLowerCase().includes(u.noteQ.toLowerCase()));
 return `<div class="quote-hero anim">
  <svg class="scene" viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
   <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FCD9A8"/><stop offset=".45" stop-color="#E9B8D8"/><stop offset="1" stop-color="#8B7BD8"/></linearGradient></defs>
   <rect width="400" height="260" fill="url(#sky)"/><circle cx="300" cy="86" r="34" fill="#FFF3D6" opacity=".95"/>
   <path d="M0 190 L70 120 L140 190 L210 130 L280 200 L400 140 L400 260 L0 260 Z" fill="#6D5BB8" opacity=".55"/>
   <path d="M0 220 L90 160 L180 225 L260 170 L400 220 L400 260 L0 260 Z" fill="#4C3D8F" opacity=".8"/>
   <path d="M0 260 L120 200 L240 250 L330 205 L400 245 L400 260 Z" fill="#2E2456"/>
   <circle cx="260" cy="156" r="6" fill="#1E1838"/><rect x="255" y="161" width="10" height="24" rx="4" fill="#1E1838"/></svg>
  <div class="qcontent">${ic('quote','q')}<blockquote>“${esc(q[0])}”</blockquote>
   <div class="author">— ${esc(q[1])}</div>
   <div class="qacts"><button class="btn ghost sm" data-action="quote-shuffle">${ic('refresh')} Another one</button>
    <button class="btn ghost sm" data-action="nav" data-route="notifications">${ic('bell')} Reminder settings</button></div></div></div>
 <div class="card anim"><div class="sect-title">${ic('bulb')}Motivational Notes <span class="chip ghost" style="margin-left:auto">${S().notes.length}</span></div>
  <div class="searchwrap" style="margin-top:0">${ic('quote')}<input class="input" data-inp="note-q" placeholder="Search notes…" value="${esc(u.noteQ)}"></div>
  <div class="btnrow" style="margin:10px 0 4px">
   <button class="btn soft sm" data-action="note-add-open">${ic('plus')} Add note</button>
   <button class="btn soft sm" data-action="note-import-open">${ic('upload')} Import JSON</button>
   <button class="btn ${u.noteBulk?'primary':'ghost'} sm" data-action="note-bulk">${ic('check')} ${u.noteBulk?'Cancel select':'Select'}</button>
   ${u.noteBulk&&u.noteSel.size?`<button class="btn danger sm" data-action="note-bulk-del">${ic('trash')} Delete ${u.noteSel.size}</button>`:''}</div>
  <p class="hint">Drag the handle (or use ↑ ↓) to reorder. The pinned note appears on your Home card.</p>
  <div id="noteList" style="margin-top:10px">${notes.length?notes.map(n=>noteCard(n,u)).join(''):`<div class="empty"><span class="e-ico">${ic('quote')}</span><b>${u.noteQ?'No matches':'No notes yet'}</b><p>${u.noteQ?'Try a different search.':'Add your own note or import a JSON pack.'}</p></div>`}</div></div>${footer()}`}
function noteCard(n,u){const pinned=S().prefs.pinnedNote===n.id;const sel=u.noteSel.has(n.id);
 return `<div class="note-card ${pinned?'pinned':''} ${sel?'sel':''}" data-nid="${n.id}" ${u.noteBulk?'':'draggable="true"'}>
  <div class="note-head" data-action="note-toggle" data-id="${n.id}">
   ${u.noteBulk?`<span class="note-check" data-action="note-sel" data-id="${n.id}">${ic('check')}</span>`:`<span class="drag-handle" title="Drag to reorder">${ic('drag')}</span>`}
   <b>${esc(n.title)}</b>${pinned?`<span class="note-pin-badge">${ic('pin')}</span>`:''}${ic('down','chev')}</div>
  <div class="note-body">${esc(n.body)}<span class="author">— ${esc(n.author||'You')}</span>
   <div class="note-acts">
    <button class="btn soft sm" data-action="note-pin" data-id="${n.id}">${ic('pin')} ${pinned?'Unpin':'Pin to Home'}</button>
    <button class="btn ghost sm" data-action="note-up" data-id="${n.id}" aria-label="Move up">${ic('up')}</button>
    <button class="btn ghost sm" data-action="note-down" data-id="${n.id}" aria-label="Move down">${ic('down')}</button>
    <button class="btn danger sm" data-action="note-del" data-id="${n.id}">${ic('trash')} Delete</button></div></div></div>`}
function vNotifications(){if(!App.ui.notifDraft)App.ui.notifDraft=JSON.parse(JSON.stringify(S().prefs.notif));
 const d=App.ui.notifDraft;
 const line=(k,title,sub)=>`<div class="checkline ${d[k]?'on':''}" data-action="notif-line" data-k="${k}">
  <span class="box">${ic('check')}</span>${title}<small style="margin-left:auto;color:var(--muted);font-weight:500">${sub||''}</small></div>`;
 return `<div class="card anim">
  <div class="switchrow" style="padding-top:0"><div><b style="font-size:16px">Enable Notifications</b>
   <span>Browser push can arrive even when the website is closed, if permission is allowed.</span></div>
   <button class="toggle ${d.master?'on':''}" data-action="notif-master" aria-label="Master toggle"></button></div>
  <div class="divider"></div>
  <div class="sect-title" style="font-size:14px">${ic('bell')}Notify me about</div>
  <div style="opacity:${d.master?1:.45};pointer-events:${d.master?'auto':'none'}">
   ${line('quotes','Motivational quotes','once daily')}
   ${line('reminders','Daily reminders','if today is unlogged')}
   ${line('progress','Progress updates','streak milestones')}
   ${line('offers','Challenges & offers','new runs')}
   <div class="field" style="margin-top:14px"><label>Preferred time</label>
    <input class="input" type="time" id="notifTime" data-inp="notif-time" value="${esc(d.time)}"></div></div>
  <button class="btn primary block" data-action="notif-enable" style="margin-top:12px">${ic('bell')} Enable browser push notifications</button>
  <p class="hint" id="pushStatus" style="margin:8px 0">Push permission has not been requested on this browser.</p>
  <div class="btnrow" style="margin-top:8px">
   <button class="btn ghost" data-action="notif-test">${ic('bell')} Show test notification</button>
   <button class="btn primary" data-action="notif-save">${ic('check')} Save Settings</button></div></div>
 <div class="encourage anim">${ic('info')}<div><b>About notifications</b><span>Push delivery uses a browser notification service. Your notification preferences sync to your signed-in Firebase account; your progress data remains on this phone.</span></div></div>
 ${footer()}`}
function vSettings(){const p=S().profile;const n=S().prefs.notif;
 return `<div class="card anim"><div class="profile-head">
  <span class="avatar-lg">${esc(p.name[0].toUpperCase())}</span>
  <div><b>${esc(p.name)}</b><span>Local profile · on this device${p.height?` · ${p.height} cm`:''}</span></div>
  <button class="btn soft sm" data-action="edit-profile">${ic('edit')} Edit</button></div></div>
 <div class="card rowlist anim">
  <button class="row link" data-action="nav" data-route="notifications"><span class="row-ico">${ic('bell')}</span>
   <span class="row-txt"><b>Notifications</b><span>Reminders & motivation</span></span>
   <span class="row-val ${n.master?'ok':''}">${n.master?'On':'Off'} ${ic('chev-r')}</span></button>
  <button class="row link" data-action="nav" data-route="goals"><span class="row-ico">${ic('target')}</span>
   <span class="row-txt"><b>Goal settings</b><span>Titles, targets & units per track</span></span>
   <span class="row-val">${ic('chev-r')}</span></button>
  <div class="row"><span class="row-ico">${ic('clock')}</span>
   <span class="row-txt"><b>Auto-switch (slideshow)</b><span>Progress gallery interval</span></span>
   <span class="row-val"><button class="stepbtn" data-action="iv-minus" aria-label="Faster">${ic('minus')}</button>
   <b id="setIv" style="min-width:30px;text-align:center">${S().prefs.slideInterval}s</b>
   <button class="stepbtn" data-action="iv-plus" aria-label="Slower">${ic('plus')}</button></span></div>
  <div class="row"><span class="row-ico">${ic('spark')}</span>
   <span class="row-txt"><b>Accent</b><span>Live theme accent</span></span>
   <span class="row-val">${['violet','orchid','iris'].map(a=>`<button class="swatch ${S().prefs.accent===a?'on':''}" style="background:${a==='violet'?'#7C3AED':a==='orchid'?'#A21CAF':'#4F46E5'}" data-action="accent" data-a="${a}" aria-label="${a} accent"></button>`).join('')}</span></div>
  <div class="row"><span class="row-ico">${ic('play')}</span>
   <span class="row-txt"><b>Motion</b><span>Animations & confetti</span></span>
   <button class="toggle ${S().prefs.motion?'on':''}" data-action="motion" aria-label="Toggle motion"></button></div>
  <button class="row link" data-action="nav" data-route="data"><span class="row-ico">${ic('db')}</span>
   <span class="row-txt"><b>Photo vault & data</b><span>Backups, demo, storage</span></span>
   <span class="row-val ok">On-device ${ic('check')}</span></button>
  <button class="row link" data-action="about"><span class="row-ico">${ic('info')}</span>
   <span class="row-txt"><b>About LookMaxing</b><span>Version & privacy</span></span>
   <span class="row-val">v1.1.0 ${ic('chev-r')}</span></button></div>${footer()}`}
function vGoals(){const tr=S().tracks;const ci=challengeInfo();const lock=ci.status==='active'||ci.status==='broken';
 const card=(t,extra='')=>{const g=t==='unlimited'?tr.unlimited.goal:LMTracking.effectiveGoal(S());
  return `<form class="card anim" data-form="goal" data-track="${t}" novalidate>
  <div class="sect-title">${ic(t==='daily'?'calendar':t==='challenge'?'trophy':'infinity')}${TRACK_LABEL[t]} goal</div>
  ${t==='daily'&&ci.status!=='none'?'<p class="hint" style="margin-bottom:10px">A challenge is active — Daily currently mirrors the challenge goal. Editing here updates the shared goal.</p>':''}
  <div class="field" id="f-g-${t}-title"><label>Goal name</label>
   <input class="input" name="title" maxlength="60" value="${esc(g.title)}"><span class="err-msg">Give this goal a name.</span></div>
  <div class="frow">
   <div class="field" id="f-g-${t}-target"><label>Daily target</label>
    <input class="input" name="target" type="number" inputmode="numeric" min="1" max="100000" value="${g.target}" ${t==='unlimited'?'disabled':''}>
    <span class="err-msg">1–100000.</span></div>
   <div class="field" id="f-g-${t}-unit"><label>Unit</label>
    <input class="input" name="unit" maxlength="16" value="${esc(g.unit)}" ${t==='unlimited'?'disabled':''}>
    <span class="err-msg">Max 16 chars.</span></div></div>
  ${extra}<button class="btn primary block" type="submit">${ic('check')} Save ${TRACK_LABEL[t]} goal</button></form>`};
 return card('daily')+
 card('challenge',`<div class="field"><label>Challenge length</label>
   <select class="select" name="days" ${lock?'disabled':''}>
    <option value="30" ${tr.challenge.days===30?'selected':''}>30 days</option>
    <option value="60" ${tr.challenge.days===60?'selected':''}>60 days</option></select>
   ${lock?'<p class="hint">Length is locked during a run — restart the challenge to change it.</p>':''}</div>`)+
 card('unlimited','<p class="hint" style="margin-bottom:12px">Unlimited logs one session per day; the target stays at 1. Fully independent of Daily/Challenge.</p>')+footer()}
function vData(){return `<div class="card anim"><div class="sect-title">${ic('shield')}Encrypted Cloudinary photo storage</div>
  <p class="hint">Photos are encrypted on this phone before upload. Cloudinary stores ciphertext only. Firebase is used for sign-in only; it does not store your progress or photo index.</p>
  <div class="btnrow"><button class="btn primary" data-action="nav" data-route="account">${ic('shield')} Firebase account</button>
   <button class="btn ghost" data-action="photo-migrate">${ic('upload')} Migrate old photos</button></div>
  <p class="hint" style="margin-top:10px">Existing photos are kept on this phone until each encrypted upload and local index save are verified. The encryption key stays on this phone. Clearing app/browser data or uninstalling can make cloud photos unrecoverable.</p></div>
 <div class="card anim"><div class="sect-title">${ic('db')}Photo vault</div>
  <div class="kv"><span>${ic('image')}Photos indexed</span><b id="photoCount">…</b></div>
  <div class="kv"><span>${ic('shield')}Local app storage</span><b id="storVal">…</b></div>
  <div class="storage-bar"><i id="storBar" style="width:2%"></i></div>
  <p class="hint">Photo bytes are downloaded and decrypted in memory when viewed. Original files are not kept in the local photo database after successful migration.</p></div>
 <div class="card anim"><div class="sect-title">${ic('download')}Backup & restore</div>
  <p class="hint" style="margin-bottom:12px">Export saves goals, records, notes and settings as JSON. It does not export photos or the phone-only encryption key. This is not a cross-device recovery system.</p>
  <div class="btnrow"><button class="btn primary" data-action="export">${ic('download')} Export backup</button>
   <button class="btn ghost" data-action="import-trigger">${ic('upload')} Import backup</button></div></div>
 <div class="card anim"><div class="sect-title">${ic('info')}Cloud photo deletion</div>
  <p class="hint">Removing a photo here deletes its local index and references. Cloudinary copies are not remotely deleted yet; secure remote deletion requires a trusted server endpoint.</p></div>
 <div class="card anim"><div class="sect-title">${ic('spark')}Sample data</div>
  <p class="hint" style="margin-bottom:12px">Demo mode is a separate sandbox with generated sample photos — your real data is untouched.</p>
  <button class="btn ${App.mode==='demo'?'danger':'soft'} block" data-action="demo-toggle">
   ${App.mode==='demo'?ic('x')+' Exit demo — back to my data':ic('spark')+' Explore demo with sample data'}</button></div>
 <div class="card danger-zone anim"><div class="sect-title">${ic('trash')}Danger zone</div>
  <p class="hint" style="margin-bottom:12px">Erase this ${App.mode==='demo'?'demo':'real'} space: profile, records, notes and local photo index. Cloudinary copies are not remotely deleted by this action.</p>
  <button class="btn danger block" data-action="reset-open">${ic('trash')} Reset ${App.mode==='demo'?'demo':'all'} data</button></div>
 ${footer()}`}
async function fillStorage(){try{const ps=await allPhotos();
 const el=$('#photoCount');if(el)el.textContent=ps.length;
 if(navigator.storage&&navigator.storage.estimate){const e=await navigator.storage.estimate();
  const used=e.usage||0,quota=e.quota||1;
  const sv=$('#storVal');if(sv)sv.textContent=used>1048576?(used/1048576).toFixed(1)+' MB':Math.round(used/1024)+' KB';
  const sb=$('#storBar');if(sb)sb.style.width=clamp(used/quota*100,2,100)+'%'}}catch(e){
 const el=$('#photoCount');if(el)el.textContent='—'}}
function initPlayer(){const items=galleryItems();
 App.slide={items,idx:0,playing:items.length>1&&motionOK()&&!App.ui.compare,wasPlaying:false};
 const s=$('#ivSlider');if(s)s.style.setProperty('--fill',((S().prefs.slideInterval-1)/9*100)+'%');
 updateSlide();syncPlayBtn();restartSlideTimer()}
function restartSlideTimer(){clearInterval(App.timers.slide);App.timers.slide=0;
 if(App.slide&&App.slide.playing&&App.slide.items.length>1)
  App.timers.slide=setInterval(()=>stepSlide(1),S().prefs.slideInterval*1000)}
function syncPlayBtn(){const b=$('#playBtn');if(b&&App.slide)b.innerHTML=ic(App.slide.playing?'pause':'play')}
async function updateSlide(){const s=App.slide;if(!s||!s.items.length)return;
 const it=s.items[s.idx];const a=$('#slideA'),b=$('#slideB');if(!a||!b)return;
 const showing=a.classList.contains('show')?a:b,hidden=showing===a?b:a;
 const url=await photoURL(it.pid);
 if(!App.slide||App.slide.items[s.idx]!==it)return;
 if(url){hidden.src=url;hidden.classList.add('show');showing.classList.remove('show')}
 const cap=$('#slideCap'),vw=$('#slideView'),ix=$('#slideIdx'),pb=$('#pbarFill');
 if(cap)cap.textContent=fmtLong(it.date)+(it.note?' · '+it.note.slice(0,26):'');
 if(vw)vw.textContent=it.view.toUpperCase();
 if(ix)ix.textContent=(s.idx+1)+' / '+s.items.length;
 if(pb)pb.style.width=((s.idx+1)/s.items.length*100)+'%'}
function stepSlide(d){const s=App.slide;if(!s||!s.items.length)return;
 s.idx=(s.idx+d+s.items.length)%s.items.length;updateSlide();restartSlideTimer()}
function refreshGallery(){const items=galleryItems();const body=$('#galBody');if(!body)return;
 clearInterval(App.timers.slide);App.timers.slide=0;
 body.innerHTML=galleryBody(items);fillPhotos(body);
 if(!App.ui.compare&&items.length){App.slide={items,idx:0,playing:items.length>1&&motionOK(),wasPlaying:false};
  updateSlide();syncPlayBtn();restartSlideTimer()}else App.slide=null}
async function openLB(items,idx){App.lb={items,idx,wasPlaying:App.slide?App.slide.playing:false};
 if(App.slide){App.slide.playing=false;restartSlideTimer()}
 const w=$('#lb');w.hidden=false;document.body.style.overflow='hidden';
 w.innerHTML=`<div class="lb-bar"><div class="cap"><b id="lbCap"></b><span id="lbSub"></span></div>
  <button class="iconbtn" data-action="lb-dl" aria-label="Download original">${ic('download')}</button>
  <button class="iconbtn" data-action="lb-close" aria-label="Close">${ic('x')}</button></div>
  <div class="lb-stage"><img id="lbImg" alt="Full-screen journal photo">
  ${items.length>1?`<button class="lb-nav prev" data-action="lb-prev" aria-label="Previous">${ic('chev-l')}</button>
  <button class="lb-nav next" data-action="lb-next" aria-label="Next">${ic('chev-r')}</button>`:''}</div>`;
 await showLB()}
async function showLB(){const l=App.lb;if(!l)return;const it=l.items[l.idx];
 const img=$('#lbImg');const url=await photoURL(it.pid);
 if(!App.lb)return;
 if(url)img.src=url;else img.alt='Photo unavailable on this device';
 $('#lbCap').textContent=fmtLong(it.date);
 $('#lbSub').textContent=`${it.view.toUpperCase()} view · ${l.idx+1} of ${l.items.length}${it.note?' · '+it.note:''}`}
function closeLB(silent){const l=App.lb;App.lb=null;$('#lb').hidden=true;$('#lb').innerHTML='';
 document.body.style.overflow='';
 if(!silent&&l&&l.wasPlaying&&App.slide){App.slide.playing=true;syncPlayBtn();restartSlideTimer()}}
function stepLB(d){const l=App.lb;if(!l)return;l.idx=(l.idx+d+l.items.length)%l.items.length;showLB()}
function openDay(date){const t=S().activeTrack;const g=goalOf(t);const r=recFor(t,date);
 const done=isDone(r,g);const tk=todayKey();
 const photos=r?VIEWS.filter(v=>r.photos[v]):[];
 const status=done?'<span class="badge ok">Completed ✓</span>':r&&(r.count>0||photos.length)?'<span class="badge warn">Partial</span>':date<tk?'<span class="badge bad">Missed</span>':'<span class="badge warn">Pending</span>';
 openModal(`<h3>${ic('calendar')}${fmtLong(date)}</h3>
  <div class="sub" style="display:flex;align-items:center;gap:8px">${TRACK_LABEL[t]} track ${status}</div>
  ${r?`<div class="kv"><span>${ic('target')}Count</span><b>${r.count} / ${g.target} ${esc(g.unit)}</b></div>
   <div class="kv"><span>${ic(lightIcon(r.lighting))}Lighting</span><b>${lightLabel(r.lighting)}</b></div>
   ${r.note?`<div class="kv"><span>${ic('quote')}Note</span><b style="max-width:60%;text-align:right;font-weight:600;font-family:var(--fb)">${esc(r.note)}</b></div>`:''}
   ${photos.length?`<div class="day-photos">${photos.map((v,i)=>`<button class="gthumb ph loading" data-action="lb-day" data-date="${date}" data-i="${i}">
    <img data-pid="${r.photos[v]}" alt="${v} view"><span class="vtag">${v[0].toUpperCase()}</span></button>`).join('')}</div>`
   :'<p class="hint" style="margin:10px 0">No photos for this day.</p>'}
   <div class="btnrow" style="margin-top:12px">
    ${date===tk?`<button class="btn primary" data-action="open-log">${ic('edit')} Edit today</button>`:''}
    <button class="btn danger" data-action="day-delete" data-date="${date}">${ic('trash')} Delete entry</button></div>`
  :`<div class="empty"><span class="e-ico">${ic('calendar')}</span><b>${date===tk?'Nothing logged yet':'No entry for this day'}</b>
    <p>${date===tk?'Make today count — a front photo locks it in.':'Missed days are data, not defeat.'}</p>
    ${date===tk?`<button class="btn primary" data-action="open-log">${ic('camera')} Log today</button>`:''}</div>`}`);
 fillPhotos($('#modalCard'))}
async function seedDemo(){App.seeding=true;
 try{const st=S();const T=todayKey();
  st.profile={name:'Sunny',height:172};st.activeTrack='challenge';
  st.tracks.challenge={goal:{title:'Do 100 reps',target:100,unit:'reps'},days:30,start:addDays(T,-12),id:'c_demo',status:'active',recorded:false};
  st.tracks.daily.goal={title:'Do 100 reps',target:100,unit:'reps'};
  st.meta.seededDemo=true;
  st.history=[{id:uid('h'),name:'October Reset',days:30,start:addDays(T,-72),end:addDays(T,-43),outcome:'completed',achieved:30},
   {id:uid('h'),name:'Winter 60',days:60,start:addDays(T,-140),end:addDays(T,-81),outcome:'broken',achieved:9}];
  openModal(`<h3>${ic('spark')}Preparing your demo</h3><p class="sub" id="seedMsg">Generating sample journal photos… 0%</p>
   <div class="bar"><i id="seedBar" style="width:2%"></i></div>`);
  const x=$('#modalCard').querySelector('.sheet-x');if(x)x.remove();
  const jobs=[];let n=0;
  const addRec=async(scope,date,count,views,ci)=>{const r={id:uid('r'),scope,date,count,photos:{},lighting:LIGHTS[ci%4][0],note:'',ts:Date.now()};
   st.records.push(r);
   for(const v of views)jobs.push(async()=>{const pid=uid('p');const blob=await samplePhoto(date,v,ci);
    await putPhoto(pid,blob,{date,view:v,size:blob.size});r.photos[v]=pid})};
  for(let i=17;i>=1;i--){const d=addDays(T,-i);await addRec('day',d,100,i%3===0?['front','left']:i%4===0?['front','right']:['front'],n++)}
  for(const i of[2,5,9]){await addRec('unlimited',addDays(T,-i),1,['front'],n++)}
  st.records.push({id:uid('r'),scope:'day',date:T,count:68,photos:{},lighting:null,note:'',ts:Date.now()});
  for(let i=0;i<jobs.length;i++){await jobs[i]();
   const pct=Math.round((i+1)/jobs.length*100);const m=$('#seedMsg'),b=$('#seedBar');
   if(m)m.textContent=`Generating sample journal photos… ${pct}%`;if(b)b.style.width=pct+'%'}
  save();forceCloseModal();burst(70);toast('Demo ready — shared day chain loaded (12/30, streak 12).','success')}
 catch(e){console.error(e);forceCloseModal();toast('Demo seeding failed — device storage may be full.','error')}
 finally{App.seeding=false}}
async function toggleDemo(){const to=App.mode==='demo'?'real':'demo';
 const go=async()=>{resetVaultCache();App.mode=to;LS.set('lm.mode',to);loadState();
  App.logDraft=null;App.slide=null;App.ui.calY=null;App.ui.quoteIdx=null;App.ui.noteSel=new Set();App.ui.notifDraft=null;
  if(to==='demo'&&!S().meta.seededDemo)await seedDemo();
  applyPrefs();nav(S().profile?'home':'welcome');render();
  toast(to==='demo'?'Demo mode — separate sandbox, real data untouched.':'Back to your real space.','info')};
 if(App.mode==='demo')confirmModal('Exit demo?','Your real profile and records are exactly where you left them.','Exit demo',go,false);
 else await go()}
function doExport(){const data={app:'LookMaxing',v:2,scopeModel:'shared-day',exported:new Date().toISOString(),state:S()};
 const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);
 a.download=`lookmaxing-backup-${todayKey()}.json`;a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),4000);
 toast('Backup exported. Photo originals stay in the vault.','success')}
async function doImport(file){try{const text=await file.text();const data=JSON.parse(text);
 const st=data&&data.state;
 if(!st||!Array.isArray(st.records))return toast('That file is not a LookMaxing backup.','error');
 confirmModal('Import backup?',`This replaces your current ${App.mode} space with <b>${st.records.length} records</b> and <b>${(st.notes||[]).length} notes</b>. Photos already in this device vault stay available.`,'Import',()=>{
  const snap=JSON.parse(JSON.stringify(S()));
  const merged=Object.assign(defaults(),st);
  App.state=LMTracking.migrateState(merged).state;save();applyPrefs();render();
  setUndo('Import',()=>{App.state=snap;save();applyPrefs();render()});
  toast('Backup imported.','success',{label:'Undo',fn:runUndo})},false)}
 catch(e){toast('Could not read that JSON file.','error')}}
function resetOpen(){openModal(`<h3>${ic('trash')}Reset ${App.mode==='demo'?'demo':'all'} data</h3>
  <p class="sub">This erases the profile, records, notes and local photo index. Cloudinary copies are not remotely deleted. Type <b>RESET</b> to confirm.</p>
  <div class="field"><input class="input" id="resetText" data-inp="reset-text" placeholder="Type RESET" autocomplete="off"></div>
  <button class="btn danger block" id="resetBtn" data-action="reset-run" disabled>${ic('trash')} Erase everything</button>`)}
async function resetRun(){const snap=JSON.parse(JSON.stringify(S()));const mode=App.mode;
 let ids=[];try{ids=(await allPhotos()).map(p=>p.id)}catch(e){}
 App.state=defaults();save();App.logDraft=null;App.slide=null;forceCloseModal();
 schedulePurge(ids,true);applyPrefs();nav('welcome');render();
 setUndo('Reset',()=>{if(App.mode!==mode){App.mode=mode;LS.set('lm.mode',mode);resetVaultCache()}
  App.state=snap;save();applyPrefs();nav('home');render()});
 toast('Space erased. You have a moment to undo.','error',{label:'Undo',fn:runUndo})}
function setErr(id,on){const f=document.getElementById(id);if(f){f.classList.remove('err');
 if(on){void f.offsetWidth;f.classList.add('err')}}}
function moveNote(id,d){const ns=S().notes;const i=ns.findIndex(n=>n.id===id);const j=i+d;
 if(i<0||j<0||j>=ns.length)return;const tmp=ns[i];ns[i]=ns[j];ns[j]=tmp;save();render()}
function setIntervalPref(v){const val=clamp(v,1,10);S().prefs.slideInterval=val;save();
 const s=$('#ivSlider'),l=$('#ivVal'),st=$('#setIv');
 if(s){s.value=val;s.style.setProperty('--fill',((val-1)/9*100)+'%')}
 if(l)l.textContent=val+'s';if(st)st.textContent=val+'s';
 restartSlideTimer()}
function quickAdd(d){const t=S().activeTrack,g=goalOf(t),tk=todayKey();
 const rec=recFor(t,tk);const cur=rec?rec.count:0;const next=clamp(cur+d,0,999999);
 const before=isDone(rec,g);
 upsertRec(t,tk,{count:next});
 const r2=recFor(t,tk);const pct=g.target?next/g.target:0;const C=2*Math.PI*52;
 const ring=$('#ringFg');if(ring)ring.style.strokeDashoffset=C*(1-clamp(pct,0,1));
 const rp=$('#ringPct');if(rp)rp.textContent=Math.round(clamp(pct,0,1)*100)+'%';
 const cn=$('#cntNow');if(cn)cn.textContent=next;
 const bf=$('#barFill');if(bf)bf.style.width=clamp(pct,0,1)*100+'%';
 const qi=$('#qaInput');if(qi&&document.activeElement!==qi)qi.value=next;
 const done=isDone(r2,g);const tg=$('#toGo');
 if(tg){tg.classList.toggle('done',done);
  tg.textContent=done?'Completed — beautifully done ✓':next>=g.target?'Target hit — add your front photo to lock it in':`${g.target-next} ${g.unit} to go`}
 const sh=$('#savedHint');if(sh){sh.classList.add('show');clearTimeout(sh._t);sh._t=setTimeout(()=>sh.classList.remove('show'),1400)}
 if(!before&&done){burst(60);chime()}}
function importNotesText(text){const errEl=$('#njsonErr');
 const fail=msg=>{if(errEl){errEl.textContent=msg;setErr('f-njson',true)}else toast(msg,'error')};
 let arr;try{arr=JSON.parse(text)}catch(e){return fail('Invalid JSON — check brackets and quotes.')}
 if(!Array.isArray(arr)||!arr.length)return fail('Expected a non-empty array of notes.');
 const bad=arr.findIndex(n=>!n||typeof n.title!=='string'||!n.title.trim()||typeof n.body!=='string'||!n.body.trim());
 if(bad>=0)return fail(`Item ${bad+1} needs non-empty "title" and "body" strings.`);
 const existing=new Set(S().notes.map(n=>n.title.toLowerCase()));
 const fresh=arr.filter(n=>!existing.has(n.title.trim().toLowerCase()))
  .map(n=>({id:uid('n'),title:n.title.trim().slice(0,60),body:n.body.trim().slice(0,600),author:(n.author||'Imported').toString().slice(0,40)}));
 if(!fresh.length){forceCloseModal();render();return toast('All notes already exist — nothing imported.','info')}
 S().notes.push(...fresh);save();forceCloseModal();render();
 toast(`${fresh.length} note${fresh.length>1?'s':''} imported (${arr.length-fresh.length} duplicates skipped).`,'success')}
const A={
 nav:t=>nav(t.dataset.route),
 back:()=>{const r=App.stack.pop()||'home';location.hash='#/'+r},
 'modal-close':()=>closeModal(),
 'toast-x':t=>dismissToast(t.dataset.t),
 'toast-act':t=>{const el=document.getElementById(t.dataset.t);const fn=el&&el._fn;dismissToast(t.dataset.t);if(fn)fn()},
 sound:()=>{S().prefs.sound=!S().prefs.sound;save();renderTop();if(S().prefs.sound)chime();
  toast(S().prefs.sound?'Sound on — gentle chime on completions.':'Sound muted.','info')},
 'welcome-start':()=>nav('onboard'),
 'welcome-reset':()=>confirmModal('Start over?','Your current local profile and records will be erased.','Start over',()=>resetRun()),
 'demo-toggle':()=>toggleDemo(),
 'ob-mode':t=>{App.onboard.data.mode=t.dataset.mode;
  if(t.dataset.mode==='unlimited'){App.onboard.data.title='Log a session';App.onboard.data.target=1;App.onboard.data.unit='session'}
  else if(App.onboard.data.unit==='session'){App.onboard.data.title='Do 100 reps';App.onboard.data.target=100;App.onboard.data.unit='reps'}
  render()},
 'ob-back':()=>{App.onboard.step=Math.max(1,App.onboard.step-1);render()},
 'ob-next':()=>{const o=App.onboard,d=o.data;
  if(o.step===1){const name=(d.name||'').trim();const h=d.height===''?null:num(d.height);
   let bad=false;if(name.length<2||name.length>40){setErr('f-obname',true);bad=true}
   if(d.height!==''&&(!Number.isFinite(h)||h<80||h>250)){setErr('f-obheight',true);bad=true}
   if(bad)return;o.step=2;render();return}
  if(o.step===2){let bad=false;
   if(!(d.title||'').trim()){setErr('f-obtitle',true);bad=true}
   if(d.mode!=='unlimited'){const tg=num(d.target);
    if(!Number.isFinite(tg)||tg<1||tg>100000){setErr('f-obtarget',true);bad=true}
    if(!(d.unit||'').trim()){setErr('f-obunit',true);bad=true}}
   if(bad)return;o.step=3;render()}},
 'ob-finish':()=>{const d=App.onboard.data;const st=S();const T=todayKey();
  st.profile={name:d.name.trim(),height:d.height===''?null:num(d.height)};
  const goal={title:d.title.trim(),target:d.mode==='unlimited'?1:num(d.target),unit:d.mode==='unlimited'?'session':d.unit.trim()};
  st.tracks.daily.goal={...goal};st.tracks.unlimited.goal={title:'Log a session',target:1,unit:'session'};
  if(d.mode==='challenge30'||d.mode==='challenge60'){
   st.tracks.challenge={goal:{...goal},days:d.mode==='challenge30'?30:60,start:T,id:uid('c'),status:'active',recorded:false};
   st.activeTrack='challenge'}
  else{st.tracks.challenge.goal={...goal};st.activeTrack=d.mode==='unlimited'?'unlimited':'daily'}
  st.prefs.notif.time=d.time||'09:00';save();App.onboard.step=1;
  burst(110);chime();nav('home');render();toast(`Welcome, ${st.profile.name} — day one starts now. 👑`,'success')},
 mode:t=>{S().activeTrack=t.dataset.track;save();App.logDraft=null;App.ui.calY=null;App.slide=null;render()},
 qa:t=>quickAdd(num(t.dataset.d)),
 'qa-log':t=>{const d=App.logDraft;if(!d)return;d.count=clamp((d.count||0)+num(t.dataset.d),0,999999);
  const i=$('#logCount');if(i)i.value=d.count;$('#reqList').innerHTML=reqListHTML(d,goalOf(d.track))},
 'open-log':()=>{forceCloseModal();nav('log')},
 pick:(t,e)=>{if(e.target.closest('.slot-x'))return;App.pickSlot=t.dataset.slot;
  const i=$('#photoInput');if(i){i.value='';i.click()}},
 'slot-remove':(t,e)=>{e.stopPropagation();const d=App.logDraft;if(!d)return;const pid=d.photos[t.dataset.slot];
  delete d.photos[t.dataset.slot];if(pid&&!usedPhotoIds().has(pid))schedulePurge([pid]);
  $('#slots').innerHTML=slotsHTML(d);fillPhotos($('#slots'));$('#reqList').innerHTML=reqListHTML(d,goalOf(d.track))},
 'dismiss-remind':()=>{S().meta.dismissedReminder=todayKey();save();render()},
 'cal-prev':()=>{App.ui.calM--;if(App.ui.calM<0){App.ui.calM=11;App.ui.calY--}render()},
 'cal-next':()=>{App.ui.calM++;if(App.ui.calM>11){App.ui.calM=0;App.ui.calY++}render()},
 'open-day':t=>openDay(t.dataset.date),
 'day-delete':t=>{const date=t.dataset.date;const tr=S().activeTrack;const r=recFor(tr,date);if(!r)return;
  confirmModal('Delete this entry?',`${fmtLong(date)} · ${r.count} ${esc(goalOf(tr).unit)} and its local photo references will be removed. Encrypted Cloudinary copies remain.`,'Delete',()=>{
   const snap=JSON.parse(JSON.stringify(r));const idx=S().records.indexOf(r);
   const orphans=Object.values(r.photos||{}).filter(p=>p&&!usedPhotoIds(r.id).has(p));
   S().records.splice(idx,1);save();render();schedulePurge(orphans);
   setUndo('del-rec',()=>{cancelPurge();S().records.push(snap);save();render()});
   toast('Entry deleted.','error',{label:'Undo',fn:runUndo})})},
 'lb-day':t=>{const r=recFor(S().activeTrack,t.dataset.date);if(!r)return;
  const items=VIEWS.filter(v=>r.photos[v]).map(v=>({date:r.date,view:v,pid:r.photos[v],note:r.note}));
  forceCloseModal();openLB(items,+t.dataset.i)},
 'lb-open':t=>{const items=galleryItems();if(items.length)openLB(items,+t.dataset.i)},
 'lb-close':()=>closeLB(),
 'lb-prev':()=>stepLB(-1),'lb-next':()=>stepLB(1),
 'lb-dl':async()=>{const l=App.lb;if(!l)return;const it=l.items[l.idx];
  try{const p=await getPhoto(it.pid);if(!p)return toast('Original not found on this device.','error');
   const ext=((p.blob.type||'image/jpeg').split('/')[1]||'jpg').replace('jpeg','jpg');
   const a=document.createElement('a');a.href=URL.createObjectURL(p.blob);
   a.download=`lookmaxing-${it.date}-${it.view}.${ext}`;a.click();
   setTimeout(()=>URL.revokeObjectURL(a.href),4000);toast('Original downloaded.','success')}
  catch(e){toast('Download failed.','error')}},
 'gal-filter':t=>{App.ui.galFilter=t.dataset.v;render()},
 'gal-order':()=>{App.ui.galOrder=App.ui.galOrder==='asc'?'desc':'asc';render()},
 'gal-compare':()=>{App.ui.compare=!App.ui.compare;render()},
 'slide-play':()=>{const s=App.slide;if(!s)return;s.playing=!s.playing;syncPlayBtn();restartSlideTimer()},
 'slide-prev':()=>stepSlide(-1),'slide-next':()=>stepSlide(1),
 'view-save-open':()=>openModal(`<h3>${ic('check')}Save this view</h3>
  <p class="sub">Captures track, filter, order and interval so you can jump back instantly.</p>
  <form data-form="view-save"><div class="field" id="f-viewname"><label>View name</label>
   <input class="input" name="name" maxlength="24" placeholder="e.g. Front journey"><span class="err-msg">Give it a name.</span></div>
   <button class="btn primary block" type="submit">Save view</button></form>`),
 'view-apply':t=>{const v=S().prefs.views.find(x=>x.id===t.dataset.id);if(!v)return;
  S().activeTrack=v.track;S().prefs.slideInterval=v.interval;save();
  App.ui.galFilter=v.filter;App.ui.galOrder=v.order;App.ui.compare=false;render();toast(`View “${v.name}” applied.`,'info')},
 'view-del':t=>{const vs=S().prefs.views;const i=vs.findIndex(x=>x.id===t.dataset.id);if(i<0)return;
  const snap=vs[i];vs.splice(i,1);save();render();
  setUndo('view',()=>{S().prefs.views.splice(i,0,snap);save();render()});
  toast('View removed.','info',{label:'Undo',fn:runUndo})},
 'ch-tab':t=>{App.ui.chTab=t.dataset.tab;render()},
 'start-ch':()=>{const c=S().tracks.challenge;openModal(`<h3>${ic('trophy')}Start a challenge</h3>
  <p class="sub">While active, Daily and the challenge share one day chain — a missed day breaks both together.</p>
  <form data-form="ch-create">
   <div class="field"><label>Length</label><select class="select" name="days">
    <option value="30" ${c.days===30?'selected':''}>30 days</option><option value="60" ${c.days===60?'selected':''}>60 days</option></select></div>
   <div class="field" id="f-chtitle"><label>Daily goal</label>
    <input class="input" name="title" maxlength="60" value="${esc(c.goal.title)}"><span class="err-msg">Name your goal.</span></div>
   <div class="frow"><div class="field" id="f-chtarget"><label>Target</label>
    <input class="input" name="target" type="number" min="1" max="100000" value="${c.goal.target}"><span class="err-msg">1–100000.</span></div>
   <div class="field" id="f-chunit"><label>Unit</label>
    <input class="input" name="unit" maxlength="16" value="${esc(c.goal.unit)}"><span class="err-msg">Required.</span></div></div>
   <button class="btn primary block" type="submit">${ic('flame')} Start today</button></form>`)},
 'ch-restart':()=>{const ci=challengeInfo();
  confirmModal('Restart challenge?',`Current run (${ci.achieved||0}/${S().tracks.challenge.days} days) moves to History as <b>${ci.status==='broken'?'broken':'abandoned'}</b>. A fresh ${S().tracks.challenge.days}-day run starts today. Your day chain and photos are preserved.`,'Restart',()=>{
   const c=S().tracks.challenge;
   if(c.start)S().history.unshift({id:uid('h'),name:c.goal.title,days:c.days,start:c.start,end:ci.end,outcome:ci.status==='broken'?'broken':'abandoned',achieved:ci.achieved||0});
   c.start=todayKey();c.id=uid('c');c.status='active';c.recorded=false;S().activeTrack='challenge';
   save();App.logDraft=null;render();burst(60);toast('Fresh run started — day 1 of '+c.days+'.','success')},false)},
 'ch-abandon':()=>{const ci=challengeInfo();
  confirmModal('Abandon challenge?','The run moves to History. Your shared day chain continues as Daily; Unlimited stays independent.','Abandon',()=>{
   const c=S().tracks.challenge;
   S().history.unshift({id:uid('h'),name:c.goal.title,days:c.days,start:c.start,end:ci.end,outcome:ci.status==='broken'?'broken':'abandoned',achieved:ci.achieved||0});
   c.status='none';c.start=null;c.id=null;c.recorded=false;S().activeTrack='daily';save();render();
   toast('Challenge archived. Daily continues on the same day chain.','info')})},
 'hist-del':t=>{const i=S().history.findIndex(h=>h.id===t.dataset.id);if(i<0)return;
  const snap=S().history[i];S().history.splice(i,1);save();render();
  setUndo('hist',()=>{S().history.splice(i,0,snap);save();render()});
  toast('History entry removed.','info',{label:'Undo',fn:runUndo})},
 'quote-shuffle':()=>{let i;const cur=App.ui.quoteIdx!=null?App.ui.quoteIdx:new Date().getDate()%QUOTES.length;
  do{i=Math.floor(Math.random()*QUOTES.length)}while(i===cur&&QUOTES.length>1);
  App.ui.quoteIdx=i;render()},
 'note-toggle':(t,e)=>{if(e.target.closest('.note-acts')||e.target.closest('[data-action="note-sel"]'))return;
  if(App.ui.noteBulk){A['note-sel'](t);return}
  t.closest('.note-card').classList.toggle('open')},
 'note-add-open':()=>openModal(`<h3>${ic('plus')}Add a note</h3><p class="sub">Your own words hit hardest.</p>
  <form data-form="note-add"><div class="field" id="f-ntitle"><label>Title</label>
   <input class="input" name="title" maxlength="60"><span class="err-msg">Title required.</span></div>
  <div class="field" id="f-nbody"><label>Body</label>
   <textarea class="textarea" name="body" maxlength="600"></textarea><span class="err-msg">Write something.</span></div>
  <div class="field"><label>Author <small>(optional)</small></label><input class="input" name="author" maxlength="40" placeholder="You"></div>
  <button class="btn primary block" type="submit">Save note</button></form>`),
 'note-import-open':()=>openModal(`<h3>${ic('upload')}Import notes (JSON)</h3>
  <p class="sub">Owner-imported pack. Format: <code>[{"title":"…","body":"…","author":"…"}]</code></p>
  <form data-form="note-import"><div class="field" id="f-njson"><label>Paste JSON</label>
   <textarea class="textarea" name="json" style="min-height:130px" placeholder='[{"title":"Focus","body":"…"}]'></textarea>
   <span class="err-msg" id="njsonErr">Invalid JSON.</span></div>
  <div class="btnrow"><button type="button" class="btn ghost" data-action="notes-file-trigger">${ic('upload')} Choose .json file</button>
  <button class="btn primary" type="submit">Import</button></div></form>`),
 'notes-file-trigger':()=>{$('#notesFile').value='';$('#notesFile').click()},
 'note-pin':t=>{const id=t.dataset.id;S().prefs.pinnedNote=S().prefs.pinnedNote===id?null:id;save();render();
  toast(S().prefs.pinnedNote?'Pinned to your Home card.':'Unpinned.','success')},
 'note-del':t=>{const i=S().notes.findIndex(n=>n.id===t.dataset.id);if(i<0)return;
  const snap=S().notes[i];S().notes.splice(i,1);
  if(S().prefs.pinnedNote===snap.id)S().prefs.pinnedNote=null;save();render();
  setUndo('note',()=>{S().notes.splice(i,0,snap);save();render()});
  toast('Note deleted.','info',{label:'Undo',fn:runUndo})},
 'note-up':t=>moveNote(t.dataset.id,-1),'note-down':t=>moveNote(t.dataset.id,1),
 'note-bulk':()=>{App.ui.noteBulk=!App.ui.noteBulk;App.ui.noteSel=new Set();render()},
 'note-sel':t=>{const id=t.dataset.id;const s=App.ui.noteSel;if(s.has(id))s.delete(id);else s.add(id);render()},
 'note-bulk-del':()=>{const ids=[...App.ui.noteSel];if(!ids.length)return;
  confirmModal(`Delete ${ids.length} notes?`,'They can be restored with Undo.','Delete',()=>{
   const snap=S().notes.filter(n=>ids.includes(n.id));
   S().notes=S().notes.filter(n=>!ids.includes(n.id));
   if(ids.includes(S().prefs.pinnedNote))S().prefs.pinnedNote=null;
   App.ui.noteSel=new Set();App.ui.noteBulk=false;save();render();
   setUndo('notes',()=>{S().notes.push(...snap);save();render()});
   toast(`${ids.length} notes deleted.`,'info',{label:'Undo',fn:runUndo})})},
 'notif-master':()=>{App.ui.notifDraft.master=!App.ui.notifDraft.master;render()},
 'notif-line':t=>{const k=t.dataset.k;App.ui.notifDraft[k]=!App.ui.notifDraft[k];render()},
 'notif-save':()=>{S().prefs.notif=JSON.parse(JSON.stringify(App.ui.notifDraft));save();render();
  toast('Notification settings saved.','success')},
 'notif-test':()=>{const g=goalOf(S().activeTrack);
  toast(`⏰ Preview: today's ${g.title.toLowerCase()} isn't logged yet — keep the chain alive!`,'info')},
 'edit-profile':()=>{const p=S().profile;openModal(`<h3>${ic('edit')}Edit profile</h3>
  <form data-form="profile"><div class="field" id="f-pname"><label>Name</label>
   <input class="input" name="name" maxlength="40" value="${esc(p.name)}"><span class="err-msg">2–40 characters.</span></div>
  <div class="field" id="f-pheight"><label>Height <small>(optional, cm — leave empty to remove)</small></label>
   <input class="input" name="height" type="number" min="80" max="250" value="${p.height??''}"><span class="err-msg">80–250 cm or empty.</span></div>
  <button class="btn primary block" type="submit">Save profile</button></form>`)},
 accent:t=>{S().prefs.accent=t.dataset.a;save();applyPrefs();render()},
 motion:()=>{S().prefs.motion=!S().prefs.motion;save();applyPrefs();render()},
 'iv-minus':()=>setIntervalPref(S().prefs.slideInterval-1),
 'iv-plus':()=>setIntervalPref(S().prefs.slideInterval+1),
 export:()=>doExport(),
 'import-trigger':()=>{$('#backupFile').value='';$('#backupFile').click()},
 'reset-open':()=>resetOpen(),'reset-run':()=>resetRun(),
 about:()=>openModal(`<svg class="about-logo" viewBox="0 0 100 100"><use href="#i-crown"/></svg>
  <h3 style="justify-content:center">LookMaxing</h3>
  <p class="sub" style="text-align:center">v1.1.0 · shared dayRecords · local-first</p>
  <div class="kv"><span>${ic('shield')}Photos</span><b>Encrypted Cloudinary storage</b></div>
  <div class="kv"><span>${ic('db')}Records & settings</span><b>On-device storage</b></div>
  <div class="kv"><span>${ic('check')}Scoring / comparisons</span><b>None. Ever.</b></div>
  <p class="hint" style="text-align:center;margin-top:12px">Progress, not perfection. The only baseline that matters is your own yesterday.</p>`),
 retry:()=>render()};
const F={
 log:()=>{const d=App.logDraft;if(!d)return;const g=goalOf(d.track);
  let bad=false;
  if(!d.photos.front){toast('A front-view photo is required to log the day.','error');
   const s=$('#slots .slot.req');if(s)s.classList.add('err-slot');bad=true}
  if(!d.lighting){setErr('f-light',true);bad=true}
  if(bad)return;
  const prev=recFor(d.track,d.date);
  const prevIds=prev?Object.values(prev.photos||{}).filter(Boolean):[];
  const wasDone=isDone(prev,g);
  upsertRec(d.track,d.date,{count:d.count,lighting:d.lighting,note:d.note.trim(),photos:{...d.photos}});
  const newIds=new Set(Object.values(d.photos));
  const orphans=prevIds.filter(id=>!newIds.has(id)&&!usedPhotoIds().has(id));
  if(orphans.length)schedulePurge(orphans);
  const nowDone=isDone(recFor(d.track,d.date),g);
  App.logDraft=null;
  if(nowDone&&!wasDone){burst(130);chime();
   const st=streaks(d.track);
   toast(`Day complete! ${st.cur}-day streak 🔥`,'success');
   if(S().prefs.notif.master&&S().prefs.notif.progress&&[7,14,30,60].includes(st.cur))
    setTimeout(()=>toast(`Milestone: ${st.cur} days straight. That is identity-level consistency.`,'success'),900)}
  else if(!nowDone)toast(`Saved — ${Math.max(0,g.target-d.count)} ${g.unit} to go. Photo kept.`,'info');
  else toast('Today\u2019s log updated.','success');
  render()},
 profile:form=>{const el=form.elements;const name=el.name.value.trim();const hv=el.height.value;const h=hv===''?null:num(hv);
  let bad=false;if(name.length<2||name.length>40){setErr('f-pname',true);bad=true}
  if(hv!==''&&(!Number.isFinite(h)||h<80||h>250)){setErr('f-pheight',true);bad=true}
  if(bad)return;S().profile.name=name;S().profile.height=h;save();forceCloseModal();render();toast('Profile updated.','success')},
 goal:form=>{const el=form.elements;const t=form.dataset.track;
  const g=t==='unlimited'?S().tracks.unlimited.goal:LMTracking.effectiveGoal(S());
  const title=el.title.value.trim();let bad=false;
  if(!title){setErr(`f-g-${t}-title`,true);bad=true}
  if(t!=='unlimited'){const tg=num(el.target.value);const un=el.unit.value.trim();
   if(!Number.isFinite(tg)||tg<1||tg>100000){setErr(`f-g-${t}-target`,true);bad=true}
   if(!un){setErr(`f-g-${t}-unit`,true);bad=true}
   if(bad)return;g.target=tg;g.unit=un}
  if(bad)return;g.title=title;
  if(t==='challenge'&&el.days&&!el.days.disabled)S().tracks.challenge.days=num(el.days.value);
  save();render();toast(`${TRACK_LABEL[t]} goal saved.`,'success')},
 'ch-create':form=>{const el=form.elements;const title=el.title.value.trim();const tg=num(el.target.value);const un=el.unit.value.trim();
  let bad=false;if(!title){setErr('f-chtitle',true);bad=true}
  if(!Number.isFinite(tg)||tg<1||tg>100000){setErr('f-chtarget',true);bad=true}
  if(!un){setErr('f-chunit',true);bad=true}if(bad)return;
  const c=S().tracks.challenge;const ci=challengeInfo();
  if(c.start&&ci.status!=='completed')
   S().history.unshift({id:uid('h'),name:c.goal.title,days:c.days,start:c.start,end:ci.end,outcome:ci.status==='broken'?'broken':'abandoned',achieved:ci.achieved||0});
  c.goal={title,target:tg,unit:un};c.days=num(el.days.value);c.start=todayKey();c.id=uid('c');c.status='active';c.recorded=false;
  S().tracks.daily.goal={...c.goal};
  S().activeTrack='challenge';save();forceCloseModal();App.logDraft=null;nav('home');render();
  burst(90);chime();toast(`${c.days}-day challenge started — Daily now shares this chain. 🔥`,'success')},
 'note-add':form=>{const el=form.elements;const title=el.title.value.trim(),body=el.body.value.trim();
  let bad=false;if(!title){setErr('f-ntitle',true);bad=true}if(!body){setErr('f-nbody',true);bad=true}if(bad)return;
  S().notes.unshift({id:uid('n'),title,body,author:el.author.value.trim()||'You'});
  save();forceCloseModal();render();toast('Note added.','success')},
 'note-import':form=>importNotesText(form.elements.json.value),
 'view-save':form=>{const name=form.elements.name.value.trim();if(!name){setErr('f-viewname',true);return}
  if(S().prefs.views.length>=6)S().prefs.views.shift();
  S().prefs.views.push({id:uid('v'),name,track:S().activeTrack,filter:App.ui.galFilter,order:App.ui.galOrder,interval:S().prefs.slideInterval});
  save();forceCloseModal();render();toast(`View “${name}” saved.`,'success')}};
const I={
 'ob-name':el=>App.onboard.data.name=el.value,
 'ob-height':el=>App.onboard.data.height=el.value,
 'ob-title':el=>App.onboard.data.title=el.value,
 'ob-target':el=>App.onboard.data.target=el.value,
 'ob-unit':el=>App.onboard.data.unit=el.value,
 'ob-time':el=>App.onboard.data.time=el.value,
 count:el=>{if(el.value==='')return;const t=S().activeTrack;const rec=recFor(t,todayKey());
  const cur=rec?rec.count:0;const v=clamp(num(el.value)||0,0,999999);quickAdd(v-cur)},
 'log-count':el=>{const d=App.logDraft;if(!d)return;d.count=clamp(num(el.value)||0,0,999999);
  $('#reqList').innerHTML=reqListHTML(d,goalOf(d.track))},
 lighting:el=>{const d=App.logDraft;if(!d)return;d.lighting=el.value||null;setErr('f-light',false);
  $('#reqList').innerHTML=reqListHTML(d,goalOf(d.track))},
 'log-note':el=>{const d=App.logDraft;if(!d)return;d.note=el.value;
  const l=$('#noteLeft');if(l)l.textContent=200-el.value.length},
 interval:el=>setIntervalPref(num(el.value)),
 'notif-time':el=>{App.ui.notifDraft.time=el.value},
 'gal-q':el=>{App.ui.galQ=el.value;refreshGallery()},
 'note-q':el=>{App.ui.noteQ=el.value;const list=$('#noteList');if(!list)return;
  const notes=S().notes.filter(n=>(n.title+' '+n.body).toLowerCase().includes(el.value.toLowerCase()));
  list.innerHTML=notes.length?notes.map(n=>noteCard(n,App.ui)).join(''):`<div class="empty"><span class="e-ico">${ic('quote')}</span><b>No matches</b><p>Try a different search.</p></div>`},
 'reset-text':el=>{const b=$('#resetBtn');if(b)b.disabled=el.value.trim()!=='RESET'},
 photo:async el=>{const file=el.files&&el.files[0];const slot=App.pickSlot;const d=App.logDraft;
  if(!file||!slot||!d)return;
  const okType=(file.type&&file.type.startsWith('image/'))||/\.(jpe?g|png|webp|heic|heif|gif|bmp)$/i.test(file.name);
  if(!okType)return toast('Please choose an image file.','error');
  if(file.size>30*1024*1024)return toast('Image is over 30 MB — pick a smaller original.','error');
  try{const pid=uid('p');await putPhoto(pid,file,{date:d.date,view:slot,scope:LMTracking.scopeOf(d.track),size:file.size,name:file.name});
   const old=d.photos[slot];d.photos[slot]=pid;
   if(old&&!usedPhotoIds().has(old)&&old!==pid)schedulePurge([old]);
   $('#slots').innerHTML=slotsHTML(d);fillPhotos($('#slots'));
   $('#reqList').innerHTML=reqListHTML(d,goalOf(d.track));
   toast(`${slot[0].toUpperCase()+slot.slice(1)} photo added at original quality.`,'success')}
  catch(e){toast('Could not store that photo — device storage may be full.','error')}},
 'backup-file':el=>{const f=el.files&&el.files[0];if(f)doImport(f)},
 'notes-file':async el=>{const f=el.files&&el.files[0];if(!f)return;
  try{importNotesText(await f.text())}catch(e){toast('Could not read that file.','error')}}};
document.addEventListener('click',e=>{
 const t=e.target.closest('[data-action]');if(!t)return;
 const a=t.dataset.action;if(A[a]){if(t.tagName!=='BUTTON'||t.type!=='submit')e.preventDefault();A[a](t,e)}});
document.addEventListener('input',e=>{const t=e.target.closest('[data-inp]');if(!t)return;
 const h=I[t.dataset.inp];if(h)h(t,e)});
document.addEventListener('change',e=>{const t=e.target.closest('[data-inp]');if(!t)return;
 if(t.type==='file'||t.tagName==='SELECT'||t.dataset.inp==='notif-time'){const h=I[t.dataset.inp];if(h)h(t,e)}
 if(t.dataset.inp==='notif-time'){
  S().prefs.notif.time=App.ui.notifDraft.time;save();
  if(window.LMNotifications&&window.Cloud&&window.Cloud.uid){
   LMNotifications.savePreferences(S().prefs.notif).catch(err=>console.warn('Notification time cloud sync failed',err));
  }
 }
});
document.addEventListener('submit',e=>{const f=e.target.closest('[data-form]');if(!f)return;
 e.preventDefault();const h=F[f.dataset.form];if(h)h(f)});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){if(App.lb)closeLB();else if(!$('#modal').hidden)closeModal();return}
 const typing=/INPUT|TEXTAREA|SELECT/.test(e.target.tagName);
 if(App.lb&&!typing){if(e.key==='ArrowLeft')stepLB(-1);if(e.key==='ArrowRight')stepLB(1);return}
 if(App.route==='progress'&&App.slide&&!typing&&!App.ui.compare){
  if(e.key==='ArrowLeft')stepSlide(-1);if(e.key==='ArrowRight')stepSlide(1);
  if(e.key===' '){e.preventDefault();A['slide-play']()}}});
document.addEventListener('dragstart',e=>{const c=e.target.closest('.note-card');if(!c)return;
 App.dragNote=c.dataset.nid;e.dataTransfer.effectAllowed='move';
 try{e.dataTransfer.setData('text/plain',c.dataset.nid)}catch(x){}});
document.addEventListener('dragover',e=>{const c=e.target.closest('.note-card');
 if(!c||!App.dragNote||c.dataset.nid===App.dragNote)return;e.preventDefault();
 $$('.note-card.drop-target').forEach(x=>x.classList.remove('drop-target'));c.classList.add('drop-target')});
document.addEventListener('drop',e=>{const c=e.target.closest('.note-card');
 if(!c||!App.dragNote)return;e.preventDefault();
 const ns=S().notes;const from=ns.findIndex(n=>n.id===App.dragNote);const to=ns.findIndex(n=>n.id===c.dataset.nid);
 if(from>=0&&to>=0&&from!==to){const m=ns.splice(from,1)[0];ns.splice(to,0,m);save();render();toast('Notes reordered.','info')}
 App.dragNote=null});
document.addEventListener('dragend',()=>{App.dragNote=null;$$('.note-card.drop-target').forEach(x=>x.classList.remove('drop-target'))});
document.addEventListener('error',e=>{const t=e.target;
 if(t&&t.tagName==='IMG'&&t.dataset.pid){const box=t.closest('.ph');
  if(box){box.classList.remove('loading');box.classList.add('missing')}t.remove()}},true);
addEventListener('hashchange',render);
document.addEventListener('visibilitychange',()=>{if(!App.slide)return;
 if(document.hidden){App.slide.wasPlaying=App.slide.playing;App.slide.playing=false;restartSlideTimer()}
 else if(App.slide.wasPlaying){App.slide.playing=true;syncPlayBtn();restartSlideTimer()}});
addEventListener('error',e=>{console.error(e.error||e.message);toast('Something hiccuped — your data is safe.','error')});
addEventListener('unhandledrejection',e=>{console.error(e.reason);toast('A background task failed — your data is safe.','error')});
(function init(){try{
 if(!window.LMTracking)throw new Error('tracking.js failed to load');
 fxInit();
 App.mode=LS.get('lm.mode','real');loadState();applyPrefs();
 render();
 if(App.migrated)toast('Data upgraded to the shared dayRecords model.','success');
}catch(e){console.error(e);
 $('#main').innerHTML=`<div class="card err-card"><span class="e-ico">${ic('x')}</span>
  <b class="fd">LookMaxing couldn't start</b><p class="hint">${esc(e.message)}</p>
  <button class="btn primary" data-action="retry" style="margin-top:12px">${ic('refresh')} Retry</button></div>`}})();


