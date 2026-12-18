/* LookMaxing Firebase Authentication only.
   Progress, settings and photo metadata remain on this phone. No Firestore imports. */
'use strict';
const Cloud={user:null,uid:null,sdk:null,status:'signed-out',onAuth:async()=>{}};
window.Cloud=Cloud;
const CDNV='https://www.gstatic.com/firebasejs/10.12.2/';
const inDemo=()=>App.mode==='demo';

let sdkPromise=null;
async function ensureSdk(){
 if(Cloud.sdk)return Cloud.sdk;
 if(sdkPromise)return sdkPromise;
 sdkPromise=(async()=>{
 const [appM,authM]=await Promise.all([
  import(CDNV+'firebase-app.js'),import(CDNV+'firebase-auth.js')]);
 const app=appM.getApps().length?appM.getApp():appM.initializeApp(window.LM_FIREBASE_CONFIG);
 const auth=authM.getAuth(app);
 try{await authM.setPersistence(auth,authM.browserLocalPersistence)}catch(e){console.warn('Auth persistence unavailable',e)}
 Cloud.sdk={app,auth,F:authM};
 authM.onAuthStateChanged(auth,async u=>{
  Cloud.user=u||null;Cloud.uid=u?u.uid:null;Cloud.status=u?'signed-in':'signed-out';
  try{loadState()}catch(e){console.error('Local workspace load failed',e)}
  try{await Cloud.onAuth(u||null)}catch(e){console.error('Auth state handler failed',e)}
  try{render()}catch(e){}
 });
 return Cloud.sdk;
 })();
 try{return await sdkPromise}catch(e){sdkPromise=null;throw e}
}
Cloud.err=e=>{
 const c=(e&&e.code)||'';
 const m={
  'auth/invalid-email':'That email address is invalid.',
  'auth/user-not-found':'No account with that email. Create one first.',
  'auth/wrong-password':'Incorrect email or password.',
  'auth/invalid-credential':'Incorrect email or password.',
  'auth/email-already-in-use':'That email already has an account. Sign in instead.',
  'auth/weak-password':'Password must be at least 6 characters.',
  'auth/missing-password':'Enter a password.',
  'auth/operation-not-allowed':'Enable this sign-in provider in Firebase Authentication settings.',\n  'auth/popup-closed-by-user':'Google sign-in was cancelled.',\n  'auth/popup-blocked':'Allow popups for this website and try again.',\n  'auth/account-exists-with-different-credential':'This email already uses another sign-in method.',
  'auth/unauthorized-domain':'This domain is not authorized in Firebase Auth settings.',
  'auth/network-request-failed':'Network error — you are offline.',
  'auth/too-many-requests':'Too many attempts. Wait a moment and retry.'
 };
 return m[c]||('Authentication error: '+(c||(e&&e.message)||'unknown'));
};
const gate=fn=>async(...args)=>{
 if(inDemo()){toast('Exit demo first to use Firebase Authentication.','info');return}
 try{return await fn(...args)}catch(e){toast(Cloud.err(e),'error')}
};
Cloud.signUp=gate(async(email,password)=>{
 if(!email||!password)throw Error('Enter email and password.');
 const {F,auth}=await ensureSdk();
 await F.createUserWithEmailAndPassword(auth,email,password);
 toast('Account created.','success');
});
Cloud.google=gate(async()=>{
 const {F,auth}=await ensureSdk();
 const provider=new F.GoogleAuthProvider();
 provider.setCustomParameters({prompt:'select_account'});
 await F.signInWithPopup(auth,provider);
 toast('Signed in with Google.','success');
});
Cloud.signIn=gate(async(email,password)=>{
 if(!email||!password)throw Error('Enter email and password.');
 const {F,auth}=await ensureSdk();
 await F.signInWithEmailAndPassword(auth,email,password);
 toast('Signed in.','success');
});
Cloud.reset=gate(async email=>{
 if(!email)throw Error('Enter your email first.');
 const {F,auth}=await ensureSdk();
 await F.sendPasswordResetEmail(auth,email);
 toast('Password reset email sent.','success');
});
Cloud.signOut=gate(async()=>{
 const {F,auth}=await ensureSdk();
 await F.signOut(auth);
 toast('Signed out. Your phone-only progress and local vault key remain on this phone.','info');
});

function vAccount(){
 if(inDemo())return `<div class="card anim"><div class="empty"><span class="e-ico">${ic('shield')}</span>
  <b>Demo sandbox</b><p>Firebase sign-in is available in your real workspace.</p>
  <button class="btn primary" data-action="demo-toggle">Exit demo</button></div></div>${footer()}`;
 const u=Cloud.user;
 if(!u)return `<div class="card anim"><div class="sect-title">${ic('shield')}Firebase account</div>
  <p class="hint" style="margin-bottom:12px">Sign in to enable encrypted photo uploads. Your tracking, settings and photo index stay on this phone; they are not synced to Firebase.</p>
  <button class="btn primary block" type="button" data-action="cloud-google" style="margin-bottom:14px">Continue with Google</button>\n  <div class="hint" style="text-align:center;margin:0 0 12px">or use email and password</div>\n  <form data-form="cloud-auth" novalidate>
   <div class="field"><label>Email</label><input class="input" id="cloudEmail" name="email" type="email" autocomplete="email" placeholder="you@example.com" required></div>
   <div class="field"><label>Password</label><input class="input" name="password" type="password" autocomplete="current-password" placeholder="At least 6 characters" required></div>
   <div class="btnrow"><button class="btn primary" type="submit">Sign in</button>
    <button class="btn ghost" type="button" data-action="cloud-signup">Create account</button></div>
   <button class="btn soft sm" type="button" data-action="cloud-reset" style="margin-top:10px">Forgot password? Send reset email</button>
  </form></div>${footer()}`;
 return `<div class="card anim"><div class="profile-head"><span class="avatar-lg">${esc((u.email||'U')[0].toUpperCase())}</span>
  <div><b>${esc(u.email||'Signed in')}</b><span>Firebase Authentication</span></div></div>
  <p class="hint" style="margin-top:12px">Authentication only. Your progress, settings, photo metadata and encryption key remain on this phone.</p>
  <button class="btn danger block" data-action="cloud-signout" style="margin-top:14px">${ic('x')} Sign out</button></div>${footer()}`;
}
Cloud.settingsRows=()=>`<div class="card rowlist anim">
 <button class="row link" data-action="nav" data-route="account"><span class="row-ico">${ic('shield')}</span>
  <span class="row-txt"><b>Firebase account</b><span>${Cloud.user?esc(Cloud.user.email||'Signed in'):'Sign in / create account'}</span></span>
  <span class="row-val ${Cloud.user?'ok':''}">${Cloud.user?'On':'Off'} ${ic('chev-r')}</span></button></div>`;

(function integrate(){
 const baseSave=save,baseLoad=loadState;
 save=function(){
  if(inDemo()||!Cloud.uid){baseSave();return}
  LS.set('lm.state.u.'+Cloud.uid,S());
 };
 loadState=function(){
  if(inDemo()||!Cloud.uid){baseLoad();return}
  const d=defaults(),key='lm.state.u.'+Cloud.uid;
  let s=LS.get(key,null);
  // Preserve an existing guest workspace by copying it locally when this account has no local workspace yet.
  if(!s){
   const guest=LS.get('lm.state.real',null);
   if(guest&&(guest.profile||(guest.records||[]).length))s=JSON.parse(JSON.stringify(guest));
  }
  if(!s){App.state=d;App.migrated=false;return}
  s.tracks=Object.assign(d.tracks,s.tracks||{});
  s.prefs=Object.assign(d.prefs,s.prefs||{});
  s.prefs.notif=Object.assign(d.prefs.notif,(s.prefs||{}).notif||{});
  s.meta=Object.assign(d.meta,s.meta||{});
  const migrated=LMTracking.migrateState(Object.assign(d,s));
  App.state=migrated.state;App.migrated=migrated.migrated;
  LS.set(key,App.state);
 };
 TITLES.account='Firebase Account';
 if(!BACK_ROUTES.includes('account'))BACK_ROUTES.push('account');
 const _vs=vSettings;
 vSettings=function(){return _vs().replace('<div class="foot anim">',Cloud.settingsRows()+'<div class="foot anim">')};
 const _render=render;
 removeEventListener('hashchange',_render);
 render=function(){
  const r=readRoute();
  if(r==='account'){
   App.route='account';renderTop();renderSide();renderBnav();
   $('#main').innerHTML=vAccount();scrollTo({top:0});applyPrefs();return;
  }
  _render();
 };
 addEventListener('hashchange',render);
 A['cloud-google']=()=>Cloud.google();\n A['cloud-signout']=()=>Cloud.signOut();
 A['cloud-reset']=()=>{const e=$('#cloudEmail');Cloud.reset(e?e.value.trim():'')};
 A['cloud-signup']=()=>{const f=document.querySelector('[data-form="cloud-auth"]');if(f)Cloud.signUp(f.elements.email.value.trim(),f.elements.password.value)};
 F['cloud-auth']=form=>Cloud.signIn(form.elements.email.value.trim(),form.elements.password.value);
 ensureSdk().catch(e=>{Cloud.status='error';console.error('Firebase initialization failed',e)});
})();
