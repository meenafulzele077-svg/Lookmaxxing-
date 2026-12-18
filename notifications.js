/* LookMaxing browser push + per-user notification preferences.
   Push delivery is handled by OneSignal; Firebase stores only owner-scoped preferences. */
(function(){
'use strict';
window.OneSignalDeferred=window.OneSignalDeferred||[];
const CDN='https://www.gstatic.com/firebasejs/10.12.2/';
const APP_ID=String(window.LM_ONESIGNAL_APP_ID||'').trim();
let oneSignalPromise=null;
let oneSignalInstance=null;
let firestorePromise=null;

function configured(){return !!APP_ID;}
function setStatus(message){
 const el=document.getElementById('pushStatus');
 if(el)el.textContent=message;
}
async function getOneSignal(){
 if(!configured())throw new Error('Push service is not connected yet. OneSignal App ID is still missing.');
 if(oneSignalInstance)return oneSignalInstance;
 if(oneSignalPromise)return oneSignalPromise;
 oneSignalPromise=new Promise((resolve,reject)=>{
  window.OneSignalDeferred=window.OneSignalDeferred||[];
  window.OneSignalDeferred.push(async function(OneSignal){
   try{
    await OneSignal.init({
     appId:APP_ID,
     serviceWorkerPath:'/OneSignalSDKWorker.js',
     serviceWorkerParam:{scope:'/'}
    });
    oneSignalInstance=OneSignal;
    resolve(OneSignal);
   }catch(error){oneSignalPromise=null;reject(error)}
  });
 });
 return oneSignalPromise;
}
async function getFirestore(){
 if(firestorePromise)return firestorePromise;
 firestorePromise=(async()=>{
  if(!window.Cloud||!Cloud.sdk||!Cloud.sdk.app)throw new Error('Firebase account is still initializing.');
  const F=await import(CDN+'firebase-firestore.js');
  return {db:F.getFirestore(Cloud.sdk.app),F};
 })();
 try{return await firestorePromise}catch(e){firestorePromise=null;throw e}
}
async function savePreferences(prefs){
 if(!window.Cloud||!Cloud.uid)throw new Error('Sign in to your LookMaxing account to sync notification settings.');
 const {db,F}=await getFirestore();
 const timezone=Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC';
 const data={
  master:!!prefs.master,quotes:!!prefs.quotes,reminders:!!prefs.reminders,
  progress:!!prefs.progress,offers:!!prefs.offers,
  time:/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(prefs.time)?prefs.time:'09:00',
  timezone,updatedAt:F.serverTimestamp()
 };
 await F.setDoc(F.doc(db,'users',Cloud.uid,'notificationSettings','preferences'),data,{merge:true});
}
async function loadPreferences(uid){
 if(!uid)return;
 const {db,F}=await getFirestore();
 const snap=await F.getDoc(F.doc(db,'users',uid,'notificationSettings','preferences'));
 if(!snap.exists())return;
 const data=snap.data();
 if(typeof App==='undefined'||!App.state||!App.state.prefs)return;
 App.state.prefs.notif=Object.assign({},App.state.prefs.notif,{
  master:!!data.master,quotes:!!data.quotes,reminders:!!data.reminders,
  progress:!!data.progress,offers:!!data.offers,time:data.time||'09:00'
 });
 if(typeof save==='function')save();
 if(typeof render==='function')render();
}
async function setUser(user){
 if(user&&user.uid){
  try{await loadPreferences(user.uid)}catch(e){console.warn('Could not load notification preferences',e)}
  if(configured()){
   try{const OneSignal=await getOneSignal();await OneSignal.login(user.uid)}
   catch(e){console.warn('Push identity setup is waiting for configuration',e)}
  }
 }else if(configured()){
  try{const OneSignal=await getOneSignal();await OneSignal.logout()}
  catch(e){console.warn('Push sign-out sync failed',e)}
 }
}
async function enable(){
 const OneSignal=await getOneSignal();
 const permission=await OneSignal.Notifications.requestPermission();
 if(permission==='granted'||OneSignal.Notifications.permission){
  setStatus('Push permission granted on this browser.');
  if(window.Cloud&&Cloud.user)await OneSignal.login(Cloud.user.uid);
  if(typeof toast==='function')toast('Notifications enabled for this browser.','success');
 }else{
  setStatus('Notification permission was not granted. Check browser site settings.');
  if(typeof toast==='function')toast('Allow notifications in your browser settings.','info');
 }
}
function test(){
 if(!('Notification' in window))return toast('This browser does not support notifications.','error');
 if(Notification.permission!=='granted')return toast('Enable push notifications first.','info');
 new Notification('LookMaxing notification test',{body:'Browser notification permission is working.'});
}
window.LMNotifications={enable,test,setUser,savePreferences};
if(window.Cloud){
 const previous=Cloud.onAuth;
 Cloud.onAuth=async function(user){
  try{if(previous)await previous(user)}finally{setUser(user)}
 };
 if(Cloud.user)setUser(Cloud.user);
}
if(typeof A!=='undefined'){
 A['notif-enable']=()=>window.LMNotifications.enable().catch(e=>toast(e.message||'Could not enable notifications.','error'));
 A['notif-test']=()=>window.LMNotifications.test();
 const oldSave=A['notif-save'];
 A['notif-save']=()=>{
  if(oldSave)oldSave();
  const prefs=window.App&&App.state&&App.state.prefs?App.state.prefs.notif:null;
  if(!prefs)return;
  savePreferences(prefs).then(()=>toast('Notification preferences synced to your account.','success'))
   .catch(e=>toast('Saved on this phone, but cloud sync failed: '+(e.message||'unknown error'),'error'));
 };
}
})();
