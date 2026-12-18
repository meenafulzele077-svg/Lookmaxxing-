/* LookMaxing Phase 3 — Firebase Auth + Firestore local-first sync.
   Loads AFTER app.js. app.js / tracking.js / styles.css / IndexedDB stay untouched.
   SESSION INVARIANT: an account workspace is readable/writable ONLY while a real
   Firebase user is present. Sign-out clears session, caches, cursors and UI. */
'use strict';
const Cloud={user:null,status:'local',lastSync:0,reads:0,writes:0,conflicts:0,failed:[],
 deviceId:null,baseline:[],outbox:[],cursors:{},applying:false,timer:0,sdk:null,uid:null,pendingUser:null};
window.Cloud=Cloud;
const CDNV='https://www.gstatic.com/firebasejs/10.12.2/';
const inDemo=()=>App.mode==='demo';
/* the ONLY gate for account-workspace access */
const uidWS=()=>(Cloud.user&&App.workspace&&App.workspace!=='guest')?App.workspace:null;
Cloud.ws=()=>inDemo()?'demo':(uidWS()||'guest');
Cloud.loadMeta=()=>{Cloud.deviceId=LS.get('lm.deviceId',null)||('dev_'+Math.random().toString(36).slice(2,10));
 LS.set('lm.deviceId',Cloud.deviceId);
 Cloud.outbox=LS.get('lm.outbox.'+Cloud.ws(),[]);
 Cloud.cursors=Cloud.uid?LS.get('lm.cursors.'+Cloud.uid,{}):{}};
Cloud.saveOutbox=()=>LS.set('lm.outbox.'+Cloud.ws(),Cloud.outbox);
Cloud.saveCursors=()=>{if(Cloud.uid)LS.set('lm.cursors.'+Cloud.uid,Cloud.cursors)};
Cloud.setBaseline=()=>{Cloud.baseline=LMSync.stateToEntities(S(),Cloud.deviceId)};
Cloud.refreshUI=()=>{try{renderTop();if(App.route==='sync'||App.route==='account')render()}catch(e){}};
Cloud.setStatus=s=>{Cloud.status=s;Cloud.refreshUI()};
Cloud.resetCounters=()=>{Cloud.outbox=[];Cloud.cursors={};Cloud.baseline=[];Cloud.failed=[];
 Cloud.conflicts=0;Cloud.reads=0;Cloud.writes=0;Cloud.lastSync=0};
Cloud.markDirty=()=>{if(Cloud.applying||inDemo()||!uidWS())return;
 const current=LMSync.stateToEntities(S(),Cloud.deviceId);
 const ops=LMSync.diffEntities(current,Cloud.baseline);
 Cloud.outbox=LMSync.reconcileOutbox(Cloud.outbox,ops,current,Cloud.baseline);
 Cloud.saveOutbox();Cloud.refreshUI();
 clearTimeout(Cloud.timer);
 if(Cloud.outbox.length)Cloud.timer=setTimeout(()=>Cloud.flush(),1200)};

async function ensureSdk(){
 if(Cloud.sdk)return Cloud.sdk;
 const [appM,authM,fsM]=await Promise.all([
  import(CDNV+'firebase-app.js'),import(CDNV+'firebase-auth.js'),import(CDNV+'firebase-firestore.js')]);
 const app=appM.initializeApp(window.LM_FIREBASE_CONFIG);
 const auth=authM.getAuth(app);
 try{await authM.setPersistence(auth,authM.browserLocalPersistence)}catch(e){}
 const db=fsM.getFirestore(app);
 const F=Object.assign({},authM,fsM);
 Cloud.sdk={app,auth,db,F};
 authM.onAuthStateChanged(auth,u=>Cloud.onAuth(u));
 return Cloud.sdk}

Cloud.err=e=>{const c=(e&&e.code)||'';const m={
 'auth/invalid-email':'That email address is invalid.',
 'auth/user-not-found':'No account with that email. Create one first.',
 'auth/wrong-password':'Incorrect password.',
 'auth/invalid-credential':'Incorrect email or password.',
 'auth/email-already-in-use':'That email already has an account. Sign in instead.',
 'auth/weak-password':'Password must be at least 6 characters.',
 'auth/missing-password':'Enter a password.',
 'auth/operation-not-allowed':'Enable this sign-in provider in Firebase Console.',
 'auth/unauthorized-domain':'This domain is not authorized in Firebase Auth settings.',
 'auth/network-request-failed':'Network error — you are offline.',
 'auth/too-many-requests':'Too many attempts. Wait a moment and retry.'};
 return m[c]||('Auth error: '+(c||(e&&e.message)||'unknown'))};
const gate=fn=>async function(...a){if(inDemo()){toast('Exit demo first (tap the DEMO chip) to use your real account.','info');return}return fn.apply(this,a)};
Cloud.signUp=gate(async(em,pw)=>{if(!em||!pw)return toast('Enter email and password.','error');
 try{const{F,auth}=await ensureSdk();await F.createUserWithEmailAndPassword(auth,em,pw);toast('Account created.','success')}
 catch(e){toast(Cloud.err(e),'error')}});
Cloud.signIn=gate(async(em,pw)=>{if(!em||!pw)return toast('Enter email and password.','error');
 try{const{F,auth}=await ensureSdk();await F.signInWithEmailAndPassword(auth,em,pw);toast('Signed in.','success')}
 catch(e){toast(Cloud.err(e),'error')}});
Cloud.google=gate(async()=>{try{const{F,auth}=await ensureSdk();const p=new F.GoogleAuthProvider();
 try{await F.signInWithPopup(auth,p)}
 catch(e){if(e.code==='auth/popup-blocked'||e.code==='auth/operation-not-supported-in-this-environment'){await F.signInWithRedirect(auth,p)}else throw e}}
 catch(e){toast(Cloud.err(e),'error')}});
Cloud.reset=gate(async em=>{if(!em)return toast('Enter your email first.','error');
 try{const{F,auth}=await ensureSdk();await F.sendPasswordResetEmail(auth,em);toast('Reset email sent.','success')}
 catch(e){toast(Cloud.err(e),'error')}});

/* ---- HARD session teardown: no account data may survive sign-out ---- */
Cloud.applyGuest=()=>{
 clearTimeout(Cloud.timer);Cloud.timer=0;
 Cloud.user=null;Cloud.uid=null;Cloud.pendingUser=null;Cloud.resetCounters();
 App.workspace='guest';
 App.logDraft=null;App.slide=null;App.ui.calY=null;App.ui.calM=null;
 App.ui.notifDraft=null;App.ui.noteSel=new Set();App.ui.galQ='';App.ui.noteQ='';
 App.ui.compare=false;App.ui.quoteIdx=null;
 if(App.lb)closeLB(true);
 forceCloseModal();
 resetVaultCache();
 Cloud.loadMeta();loadState();
 Cloud.status='local';applyPrefs();
 nav(S().profile?'home':'welcome');render()};
Cloud.signOut=gate(async()=>{
 try{const{F,auth}=await ensureSdk();await F.signOut(auth)}catch(e){}
 Cloud.applyGuest();
 toast('Signed out. Account data cleared from this screen — guest workspace active.','info')});

Cloud.onAuth=async u=>{
 if(inDemo()){Cloud.pendingUser=u;Cloud.user=u;Cloud.uid=u?u.uid:null;Cloud.setStatus('local');return}
 if(!u){Cloud.applyGuest();return}
 Cloud.user=u;Cloud.uid=u.uid;Cloud.resetCounters();
 App.workspace=u.uid;Cloud.loadMeta();loadState();
 const guest=LS.get('lm.state.real',null);
 const guestHas=guest&&(guest.profile||(guest.records||[]).length);
 const wsEmpty=!S().profile&&!(S().records||[]).length;
 render();
 if(guestHas&&wsEmpty&&!LS.get('lm.linked.'+u.uid,false))Cloud.showLinkDialog(guest);
 else{Cloud.setBaseline();await Cloud.syncNow()}
 Cloud.refreshUI()};
Cloud.showLinkDialog=guest=>{const lc=(guest.records||[]).length,nc=(S().records||[]).length;
 openModal(`<h3>${ic('db')}Link this device to your account</h3>
  <p class="sub">Local workspace has <b>${lc}</b> records; this account has <b>${nc}</b>. A snapshot is taken first — nothing is lost.</p>
  <div class="btnrow">
   <button class="btn primary" data-action="cloud-link" data-mode="merge">Merge (newest wins)</button>
   <button class="btn ghost" data-action="cloud-link" data-mode="keep">Keep account data</button>
   <button class="btn ghost" data-action="cloud-link" data-mode="load">Load cloud</button></div>`)};
Cloud.link=async mode=>{const u=Cloud.uid;const guest=LS.get('lm.state.real',null);
 LS.set('lm.snapshot.'+Cloud.ws()+'.'+Date.now(),S());
 if(mode==='merge'&&guest){
  const localE=LMSync.stateToEntities(S(),Cloud.deviceId);
  const guestE=LMSync.stateToEntities(Object.assign(defaults(),guest),Cloud.deviceId);
  Cloud.applying=true;App.state=LMSync.entitiesToState(S(),LMSync.mergeEntities(localE,guestE));save();Cloud.applying=false}
 else if(mode==='load'){Cloud.applying=true;App.state=defaults();save();Cloud.applying=false}
 LS.set('lm.linked.'+u,true);
 if(mode==='merge'){
  Cloud.baseline=[];
  Cloud.outbox=[];Cloud.saveOutbox();
  Cloud.markDirty();
 }else Cloud.setBaseline();
 forceCloseModal();
 await Cloud.syncNow();render();
 toast(mode==='load'?'Cloud workspace loaded.':mode==='keep'?'Local workspace kept and linked.':'Workspaces merged (newest wins).','success')};

Cloud.pathFor=(e,uid)=>{const b=['users',uid];
 if(e.kind==='profile')return b;
 if(e.kind==='settings')return b.concat(['settings','prefs']);
 if(e.kind==='goal')return b.concat(['goals',e.key]);
 if(e.kind==='day')return b.concat(['dayRecords',e.key]);
 if(e.kind==='session')return b.concat(['sessionRecords',e.key]);
 if(e.kind==='note')return b.concat(['notes',e.key]);
 if(e.kind==='history')return b.concat(['history',e.key]);
 return b.concat(['meta',e.key])};

Cloud.flush=gate(async()=>{
 const w=uidWS();if(!w)return;
 if(!navigator.onLine){Cloud.setStatus('offline');return}
 await ensureSdk();
 if(!uidWS())return;
 const {F,db}=Cloud.sdk;const ops=LMSync.coalesce(Cloud.outbox);
 if(!ops.length)return;
 Cloud.setStatus('syncing');
 try{
  for(const group of LMSync.chunk(ops,20)){
   const batch=F.writeBatch(db);
   for(const op of group){
    const ref=F.doc(db,...Cloud.pathFor(op,w));
    const payload=op.op==='delete'
     ?{date:op.key,deletedAt:op.updatedAt,updatedAt:op.updatedAt,deviceId:op.deviceId}
     :Object.assign({},op.data,{date:op.key,updatedAt:op.updatedAt,deviceId:op.deviceId,deletedAt:op.deletedAt||null});
    batch.set(ref,payload,{merge:true})}
   await batch.commit();Cloud.writes+=group.length;
   const sent=new Map(group.map(o=>[o.kind+':'+o.key,o]));
   Cloud.outbox=Cloud.outbox.filter(o=>{
    const committed=sent.get(o.kind+':'+o.key);
    return !committed||o.sig!==committed.sig||o.op!==committed.op||o.updatedAt!==committed.updatedAt;
   });Cloud.saveOutbox();
   const curKeys=new Set(LMSync.stateToEntities(S(),Cloud.deviceId).map(e=>e.kind+':'+e.key));
   group.forEach(o=>{const k=o.kind+':'+o.key;
    const i=Cloud.baseline.findIndex(b=>b.kind+':'+b.key===k);
    if(o.op==='delete'&&!curKeys.has(k)){if(i>=0)Cloud.baseline.splice(i,1);return}
    const ent={kind:o.kind,key:o.key,data:o.op==='delete'?{}:o.data,updatedAt:o.updatedAt,
     deviceId:o.deviceId,deletedAt:o.op==='delete'?o.updatedAt:null};
    if(i>=0)Cloud.baseline[i]=ent;else Cloud.baseline.push(ent)})}
  Cloud.failed=[];Cloud.lastSync=Date.now();Cloud.setStatus('synced')}
 catch(err){
  const code=(err&&err.code)||'';
  if(code==='permission-denied'){Cloud.failed=ops;Cloud.setStatus('error');
   toast('Sync blocked by Firestore rules. Publish firestore.rules and stay signed in.','error');return}
  Cloud.outbox.forEach(o=>o.tries=(o.tries||0)+1);Cloud.saveOutbox();
  Cloud.setStatus(navigator.onLine?'error':'offline');
  const worst=Cloud.outbox.reduce((m,o)=>Math.max(m,o.tries||1),1);
  clearTimeout(Cloud.timer);Cloud.timer=setTimeout(()=>Cloud.flush(),LMSync.retryDelay(worst))}
 Cloud.refreshUI()});

Cloud.pull=gate(async()=>{
 const w=uidWS();if(!w)return;await ensureSdk();
 if(!uidWS())return;
 const {F,db}=Cloud.sdk;
 const remote=[];
 const prof=await F.getDoc(F.doc(db,'users',w));Cloud.reads++;
 if(prof.exists()){const v=prof.data();remote.push({kind:'profile',key:'profile',data:v,updatedAt:v.updatedAt||0,deviceId:v.deviceId,deletedAt:v.deletedAt||null})}
 const setd=await F.getDoc(F.doc(db,'users',w,'settings','prefs'));Cloud.reads++;
 if(setd.exists()){const v=setd.data();remote.push({kind:'settings',key:'prefs',data:v,updatedAt:v.updatedAt||0,deviceId:v.deviceId,deletedAt:v.deletedAt||null})}
 const cols=[['goals','goal'],['dayRecords','day'],['sessionRecords','session'],['notes','note'],['history','history']];
 for(const [col,kind] of cols){
  let cursor=null;
  while(true){
   const constraints=[F.orderBy(F.documentId()),F.limit(300)];
   if(cursor)constraints.push(F.startAfter(cursor));
   const q=F.query(F.collection(db,'users',w,col),...constraints);
   const snap=await F.getDocs(q);Cloud.reads+=snap.size;
   snap.forEach(d=>{const v=d.data();remote.push({kind,key:d.id,data:v,updatedAt:v.updatedAt||0,deviceId:v.deviceId,deletedAt:v.deletedAt||null})});
   if(snap.size<300)break;
   cursor=snap.docs[snap.docs.length-1];
  }
 }
 Cloud.cursors={};Cloud.saveCursors();
 if(!uidWS())return;
 const localE=LMSync.stateToEntities(S(),Cloud.deviceId);
 const merged=LMSync.mergeEntities(localE,remote);
 Cloud.conflicts+=merged.filter(m=>{const l=localE.find(x=>x.kind===m.kind&&x.key===m.key);
  return l&&LMSync.sig(l)!==LMSync.sig(m)}).length;
 Cloud.applying=true;App.state=LMSync.entitiesToState(S(),merged);save();Cloud.applying=false;
 Cloud.setBaseline()});
Cloud.syncNow=gate(async()=>{
 if(!uidWS()){Cloud.setStatus('local');return}
 if(!navigator.onLine){Cloud.setStatus('offline');return}
 Cloud.setStatus('syncing');
 try{await ensureSdk();await Cloud.flush();const writeFailed=Cloud.status==='error';await Cloud.pull();
  Cloud.lastSync=Date.now();Cloud.setStatus(writeFailed?'error':'synced');render()}
 catch(err){Cloud.setStatus(navigator.onLine?'error':'offline');
  toast('Sync issue: '+((err&&err.code)||(err&&err.message)||'network'),'error');render()}});
Cloud.pullOnly=gate(async()=>{if(!uidWS())return;Cloud.setStatus('syncing');
 try{await ensureSdk();await Cloud.pull();Cloud.lastSync=Date.now();Cloud.setStatus('synced');render()}
 catch(e){Cloud.setStatus('error');toast('Pull failed: '+((e&&e.code)||e.message),'error')}});

Cloud.chipHTML=()=>{const map={local:['db','var(--muted)','Guest / local only'],
 syncing:['refresh','var(--info)','Syncing…'],synced:['check','var(--ok)','Synced'],
 offline:['info','var(--amber)','Offline'],error:['x','var(--bad)','Sync error']};
 const [i,c,t]=map[Cloud.status]||map.local;
 return `<button class="iconbtn" data-action="nav" data-route="sync" title="${t}" aria-label="${t}" style="color:${c}">${ic(i)}</button>`};
Cloud.settingsRows=()=>`<div class="card rowlist anim">
  <button class="row link" data-action="nav" data-route="account"><span class="row-ico">${ic('shield')}</span>
   <span class="row-txt"><b>Account & cloud sync</b><span>${Cloud.user?esc(Cloud.user.email||'signed in'):'Guest workspace · sign in / create account'}</span></span>
   <span class="row-val ${Cloud.user?'ok':''}">${Cloud.user?'On':'Off'} ${ic('chev-r')}</span></button>
  <button class="row link" data-action="nav" data-route="sync"><span class="row-ico">${ic('db')}</span>
   <span class="row-txt"><b>Sync status</b><span>Queue, conflicts, recovery, errors</span></span>
   <span class="row-val">${Cloud.status} ${ic('chev-r')}</span></button></div>`;
Cloud.errors=()=>LS.get('lm.errors',[]);
Cloud.logError=(msg,src,line,stack)=>{if(!msg)return;try{const a=LS.get('lm.errors',[]);
 a.push({t:Date.now(),msg:String(msg).slice(0,300),src:src||'',line:line||0,stack:String(stack||'').slice(0,700)});
 while(a.length>12)a.shift();LS.set('lm.errors',a)}catch(e){}};
function vAccount(){
 if(inDemo())return `<div class="card anim"><div class="empty"><span class="e-ico">${ic('shield')}</span>
  <b>You're in the demo sandbox</b><p>Accounts and cloud sync belong to your real workspace.</p>
  <button class="btn primary" data-action="demo-toggle">${ic('x')} Exit demo</button></div></div>${footer()}`;
 const u=Cloud.user;
 if(!u)return `<div class="card anim"><div class="sect-title">${ic('shield')}Sign in / create account</div>
  <p class="hint" style="margin-bottom:12px">You are on the <b>guest workspace</b>. Email & password or Google. Guest data is never deleted; linking offers Merge / Keep / Load.</p>
  <form data-form="cloud-auth" novalidate>
   <div class="field"><label>Email</label><input class="input" id="cloudEmail" name="email" type="email" autocomplete="email" placeholder="you@example.com"></div>
   <div class="field"><label>Password</label><input class="input" name="password" type="password" autocomplete="current-password" placeholder="At least 6 characters"></div>
   <div class="btnrow"><button class="btn primary" type="submit">Sign in</button>
    <button class="btn ghost" type="button" data-action="cloud-signup">Create account</button></div>
   <button class="btn ghost block" type="button" data-action="cloud-google" style="margin-top:10px">${ic('spark')} Continue with Google</button>
   <button class="btn soft sm" type="button" data-action="cloud-reset" style="margin-top:10px">Forgot password? Email reset</button>
  </form></div>
  <div class="encourage anim">${ic('info')}<div><b>Photo backup is separate</b><span>Unlock the encrypted photo vault from Photo Vault & Data. Records and settings use the normal account sync.</span></div></div>${footer()}`;
 return `<div class="card anim"><div class="profile-head"><span class="avatar-lg">${esc((u.email||'U')[0].toUpperCase())}</span>
  <div><b>${esc(u.email||'Google account')}</b><span>uid ${esc(u.uid.slice(0,10))}… · workspace ${esc(Cloud.ws())}</span></div></div>
  <div class="kv" style="margin-top:10px"><span>${ic('db')}Status</span><b>${Cloud.status}</b></div>
  <div class="kv"><span>${ic('clock')}Last sync</span><b>${Cloud.lastSync?new Date(Cloud.lastSync).toLocaleString():'never'}</b></div>
  <div class="btnrow" style="margin-top:14px"><button class="btn primary" data-action="cloud-sync">${ic('refresh')} Sync now</button>
   <button class="btn ghost" data-action="nav" data-route="sync">Sync details</button>
   <button class="btn danger" data-action="cloud-signout">${ic('x')} Sign out</button></div></div>
  <div class="encourage anim">${ic('shield')}<div><b>Sign out clears this screen</b><span>Account records, queue and cursors are dropped and the guest workspace loads. Sign in again to restore from cloud.</span></div></div>${footer()}`}
function vSync(){const q=LMSync.coalesce(Cloud.outbox).length;const errs=Cloud.errors();
 return `<div class="card anim"><div class="sect-title">${ic('db')}Synchronization</div>
  <div class="kv"><span>${ic('shield')}Workspace</span><b>${Cloud.user?esc(Cloud.ws()):'guest (local only)'}</b></div>
  <div class="kv"><span>${ic('info')}Status</span><b>${Cloud.status}</b></div>
  <div class="kv"><span>${ic('upload')}Queued writes</span><b>${q}</b></div>
  <div class="kv"><span>${ic('download')}Reads this session</span><b>${Cloud.reads}</b></div>
  <div class="kv"><span>${ic('upload')}Writes this session</span><b>${Cloud.writes}</b></div>
  <div class="kv"><span>${ic('refresh')}Conflicts resolved</span><b>${Cloud.conflicts}</b></div>
  <div class="kv"><span>${ic('clock')}Last sync</span><b>${Cloud.lastSync?new Date(Cloud.lastSync).toLocaleTimeString():'never'}</b></div>
  <div class="btnrow" style="margin-top:14px"><button class="btn primary" data-action="cloud-sync">${ic('refresh')} Sync now</button>
   <button class="btn ghost" data-action="cloud-pull">${ic('download')} Pull only</button>
   ${Cloud.failed.length?`<button class="btn danger" data-action="cloud-retry">${ic('refresh')} Retry failed</button>`:''}</div>
  ${!navigator.onLine?`<p class="hint" style="margin-top:10px">Offline: changes are queued locally and sync when you reconnect.</p>`:''}
  ${Cloud.status==='error'?`<p class="hint" style="margin-top:10px;color:var(--bad)">If permission-denied: publish firestore.rules from Termux and confirm you are signed in.</p>`:''}</div>
 <div class="card anim"><div class="sect-title">${ic('shield')}Recovery on another device</div>
  <p class="hint">Sign in with the same account on another device to restore records and settings. Photos sync separately through the encrypted photo vault; unlock it with the same Photo Recovery Password on each device.</p></div>
 <div class="card anim"><div class="sect-title">${ic('info')}Recent runtime errors</div>
  ${errs.length?errs.slice().reverse().map(e=>`<div style="border-bottom:1px dashed var(--line);padding:8px 0">
   <b style="font-size:12px">${esc(e.msg)}</b>
   <pre style="font-size:10px;white-space:pre-wrap;color:var(--muted);margin-top:4px">${esc(e.stack||(e.src+':'+e.line))}</pre></div>`).join('')
   :'<p class="hint">No runtime errors recorded.</p>'}
  <button class="btn ghost sm" data-action="cloud-clear-errors" style="margin-top:10px">Clear</button></div>
 ${footer()}`}

(function integrate(){
 App.workspace=App.workspace||'guest';App.cloud=Cloud;
 TITLES.account='Account & Cloud';TITLES.sync='Sync Status';
 if(!BACK_ROUTES.includes('account'))BACK_ROUTES.push('account','sync');

 const _save=save;
 save=function(){const w=uidWS();
  if(inDemo()||!w)_save();else LS.set('lm.state.u.'+w,S());
  Cloud.markDirty()};

 const _load=loadState;
 loadState=function(){const w=uidWS();
  if(inDemo()||!w)_load();
  else{const d=defaults();const s=LS.get('lm.state.u.'+w,null);
   if(!s)App.state=d;
   else{s.tracks=Object.assign(d.tracks,s.tracks||{});s.prefs=Object.assign(d.prefs,s.prefs||{});
    s.prefs.notif=Object.assign(d.prefs.notif,(s.prefs||{}).notif||{});s.meta=Object.assign(d.meta,s.meta||{});
    App.state=LMTracking.migrateState(Object.assign(d,s)).state}}
  Cloud.setBaseline()};

 const _rt=renderTop;
 renderTop=function(){_rt();const tr=document.querySelector('#top .top-right');
  if(tr&&S().profile&&!inDemo())tr.insertAdjacentHTML('afterbegin',Cloud.chipHTML())};

 const _vs=vSettings;
 vSettings=function(){return _vs().replace('<div class="foot anim">',Cloud.settingsRows()+'<div class="foot anim">')};

 const _render=render;
 removeEventListener('hashchange',_render);
 render=function(){
  try{
   /* self-heal any stale workspace before drawing a single pixel */
   if(!inDemo()){
    if(!Cloud.user&&App.workspace!=='guest'){App.workspace='guest';Cloud.resetCounters();Cloud.loadMeta();_load();Cloud.setBaseline();Cloud.status='local'}
    else if(Cloud.user&&App.workspace!==Cloud.user.uid){App.workspace=Cloud.user.uid;Cloud.loadMeta();loadState()}
   }
   const r=readRoute();
   if(r==='account'||r==='sync'){
    App.route=r;renderTop();renderSide();renderBnav();
    document.querySelector('#main').innerHTML=r==='account'?vAccount():vSync();
    scrollTo({top:0});applyPrefs();return}
   _render();
  }catch(e){
   Cloud.logError(e.message,'render',0,e.stack);
   document.querySelector('#main').innerHTML=`<div class="card err-card"><span class="e-ico">${ic('x')}</span>
    <b class="fd">This screen hit an error</b><p class="hint">${esc(e.message)}</p>
    <pre style="font-size:10px;white-space:pre-wrap;text-align:left;color:var(--muted)">${esc(e.stack||'')}</pre>
    <button class="btn primary" data-action="nav" data-route="home" style="margin-top:12px">${ic('home')} Back home</button></div>`}};
 addEventListener('hashchange',()=>render());

 const _td=toggleDemo;
 toggleDemo=async function(...a){const r=await _td.apply(this,a);
  if(!inDemo()){if(Cloud.pendingUser){const u=Cloud.pendingUser;Cloud.pendingUser=null;await Cloud.onAuth(u)}
   else if(Cloud.user){Cloud.loadMeta();loadState();await Cloud.syncNow()}
   else{App.workspace='guest';Cloud.loadMeta();loadState();render()}}
  return r};

 addEventListener('error',e=>{if(e&&e.message)Cloud.logError(e.message,e.filename,e.lineno,e.error&&e.error.stack)});
 addEventListener('unhandledrejection',e=>{const r=e.reason;Cloud.logError('unhandledrejection: '+((r&&r.message)||r),'',0,r&&r.stack)});

 A['cloud-sync']=()=>Cloud.syncNow();
 A['cloud-pull']=()=>Cloud.pullOnly();
 A['cloud-retry']=()=>{Cloud.failed=[];Cloud.flush()};
 A['cloud-signout']=()=>Cloud.signOut();
 A['cloud-google']=()=>Cloud.google();
 A['cloud-reset']=()=>{const e=document.querySelector('#cloudEmail');Cloud.reset(e?e.value.trim():'')};
 A['cloud-signup']=()=>{const f=document.querySelector('[data-form="cloud-auth"]');
  if(f)Cloud.signUp(f.elements.email.value.trim(),f.elements.password.value)};
 A['cloud-link']=t=>Cloud.link(t.dataset.mode);
 A['cloud-clear-errors']=()=>{LS.set('lm.errors',[]);render()};
 F['cloud-auth']=form=>{const em=form.elements.email.value.trim(),pw=form.elements.password.value;
  if(!em||!pw)return toast('Enter email and password.','error');Cloud.signIn(em,pw)};

 addEventListener('online',()=>{if(uidWS()&&!inDemo())Cloud.syncNow()});
 addEventListener('offline',()=>Cloud.setStatus('offline'));
 document.addEventListener('visibilitychange',()=>{
  if(!document.hidden&&uidWS()&&!inDemo()&&Date.now()-Cloud.lastSync>30000)Cloud.syncNow()});

 Cloud.loadMeta();Cloud.setBaseline();Cloud.refreshUI();
 ensureSdk().catch(()=>Cloud.setStatus(navigator.onLine?'local':'offline'));
})();


