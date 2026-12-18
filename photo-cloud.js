/* LookMaxing phone-only encrypted Cloudinary photo storage.
   Cloudinary receives ciphertext only. The AES-GCM key and photo index stay on this device.
   No Firestore, recovery password, remote listing, or cross-device restore. */
'use strict';
(()=>{
 const CFG={cloudName:'jwjxljxm',preset:'lookmaxing_unsigned',maxBytes:30*1024*1024};
 const legacy={put:putPhoto,get:getPhoto,del:delPhotos,all:allPhotos};
 const DB_NAME=()=> 'lm-photo-cloud-'+App.mode;
 let dbPromise=null,keyPromise=null;
 const cache=new Map(),pending=new Map();
 const b64=a=>{let s='';new Uint8Array(a).forEach(x=>s+=String.fromCharCode(x));return btoa(s)};
 const un64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
 function openDB(){
  if(dbPromise)return dbPromise;
  dbPromise=new Promise((resolve,reject)=>{
   const req=indexedDB.open(DB_NAME(),1);
   req.onupgradeneeded=e=>{
    const d=e.target.result;
    if(!d.objectStoreNames.contains('photos'))d.createObjectStore('photos',{keyPath:'id'});
    if(!d.objectStoreNames.contains('vault'))d.createObjectStore('vault',{keyPath:'id'});
   };
   req.onsuccess=()=>{const d=req.result;d.onversionchange=()=>{d.close();dbPromise=null;keyPromise=null};resolve(d)};
   req.onerror=()=>{dbPromise=null;reject(req.error)};
  });
  return dbPromise;
 }
 async function tx(store,mode,fn){
  const d=await openDB();
  return new Promise((resolve,reject)=>{
   const t=d.transaction(store,mode),s=t.objectStore(store);
   let result;
   try{result=fn(s)}catch(e){reject(e);return}
   t.oncomplete=()=>resolve(result&&result.result!==undefined?result.result:result);
   t.onerror=()=>reject(t.error);
   t.onabort=()=>reject(t.error||new Error('Local vault transaction aborted'));
  });
 }
 async function getMeta(id){return tx('photos','readonly',s=>{const r=s.get(id);return new Promise((res,rej)=>{r.onsuccess=()=>res(r.result||null);r.onerror=()=>rej(r.error)})})}
 async function putMeta(meta){const d=await openDB();return new Promise((resolve,reject)=>{
  const t=d.transaction('photos','readwrite');t.objectStore('photos').put(meta);
  t.oncomplete=resolve;t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error||new Error('Photo index write aborted'));
 })}
 async function getKey(){
  if(keyPromise)return keyPromise;
  keyPromise=(async()=>{
   if(!crypto?.subtle)throw Error('This browser does not support secure photo encryption.');
   const d=await openDB();
   const existing=await new Promise((resolve,reject)=>{
    const r=d.transaction('vault').objectStore('vault').get('device-key');
    r.onsuccess=()=>resolve(r.result?.key||null);r.onerror=()=>reject(r.error);
   });
   if(existing)return existing;
   const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
   await new Promise((resolve,reject)=>{
    const t=d.transaction('vault','readwrite');t.objectStore('vault').put({id:'device-key',key,createdAt:Date.now()});
    t.oncomplete=resolve;t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error||new Error('Could not save this phone’s encryption key'));
   });
   return key;
  })().catch(e=>{keyPromise=null;throw e});
  return keyPromise;
 }
 function requireAuth(){
  if(App.mode==='demo')return;
  if(!window.Cloud||!Cloud.uid)throw Error('Sign in to your Firebase account before uploading photos.');
 }
 function allowedURL(value){
  let u;try{u=new URL(value)}catch(_){throw Error('Invalid Cloudinary photo URL.')}
  if(u.protocol!=='https:'||u.hostname!=='res.cloudinary.com'||!u.pathname.includes('/raw/upload/'))throw Error('Photo URL is not an approved Cloudinary raw asset.');
  return u.href;
 }
 async function uploadCipher(id,blob,meta){
  requireAuth();
  if(!(blob instanceof Blob))throw Error('The selected photo is not a valid file.');
  if(blob.size>CFG.maxBytes)throw Error('Photo is over 30 MB.');
  const key=await getKey(),iv=crypto.getRandomValues(new Uint8Array(12));
  const plain=await blob.arrayBuffer();
  const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,plain);
  const form=new FormData();
  form.append('upload_preset',CFG.preset);
  form.append('public_id','lm_'+id);
  form.append('file',new Blob([cipher],{type:'application/octet-stream'}),id+'.enc');
  const response=await fetch('https://api.cloudinary.com/v1_1/'+CFG.cloudName+'/raw/upload',{method:'POST',body:form,credentials:'omit',referrerPolicy:'no-referrer'});
  let result={};try{result=await response.json()}catch(_){}
  if(!response.ok||!result.secure_url||!result.public_id)throw Error(result.error?.message||'Cloudinary encrypted upload failed ('+response.status+').');
  const record={id,version:1,publicId:result.public_id,secureUrl:allowedURL(result.secure_url),
   iv:b64(iv),contentType:blob.type||'image/jpeg',bytes:blob.size||plain.byteLength,
   date:meta.date||null,view:meta.view||null,scope:meta.scope||'day',name:meta.name||null,createdAt:Date.now()};
  await putMeta(record);
  return record;
 }
 async function decryptMeta(meta){
  if(!meta||!meta.secureUrl||!meta.iv)throw Error('Encrypted photo metadata is incomplete.');
  if(Number(meta.bytes||0)>CFG.maxBytes)throw Error('Photo exceeds the 30 MB restore limit.');
  const response=await fetch(allowedURL(meta.secureUrl),{credentials:'omit',referrerPolicy:'no-referrer'});
  if(!response.ok)throw Error('Encrypted photo download failed ('+response.status+').');
  const cipher=await response.arrayBuffer();
  if(cipher.byteLength>CFG.maxBytes+32)throw Error('Encrypted photo exceeds the 30 MB limit.');
  const iv=un64(meta.iv);if(iv.byteLength!==12)throw Error('Invalid photo encryption metadata.');
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv},await getKey(),cipher);
  return new Blob([plain],{type:meta.contentType||'image/jpeg'});
 }
 async function allMetadata(){const d=await openDB();return new Promise((resolve,reject)=>{
  const r=d.transaction('photos').objectStore('photos').getAll();r.onsuccess=()=>resolve(r.result||[]);r.onerror=()=>reject(r.error);
 })}
 async function putPhotoCloud(id,blob,meta={}){
  if(App.mode==='demo')return legacy.put(id,blob,meta);
  const prior=pending.get(id);if(prior)return prior;
  const task=uploadCipher(id,blob,meta);
  pending.set(id,task);
  try{return await task}finally{if(pending.get(id)===task)pending.delete(id)}
 }
 async function getPhotoCloud(id){
  if(App.mode==='demo')return legacy.get(id);
  const meta=await getMeta(id);
  if(!meta)return legacy.get(id);
  const blob=await decryptMeta(meta);
  return {...meta,blob};
 }
 async function allPhotosCloud(){
  if(App.mode==='demo')return legacy.all();
  const [remoteIndex,legacyItems]=await Promise.all([allMetadata(),legacy.all()]);
  const ids=new Set(remoteIndex.map(p=>p.id));
  return remoteIndex.concat(legacyItems.filter(p=>!ids.has(p.id)));
 }
 async function delPhotosCloud(ids){
  if(App.mode==='demo')return legacy.del(ids);
  const d=await openDB();
  await new Promise((resolve,reject)=>{
   const t=d.transaction('photos','readwrite');ids.forEach(id=>t.objectStore('photos').delete(id));
   t.oncomplete=resolve;t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error||new Error('Photo index deletion failed'));
  });
  // Also remove any unmigrated legacy originals. Remote Cloudinary deletion needs a trusted server endpoint.
  await legacy.del(ids);
  ids.forEach(id=>{const u=cache.get(id);if(u)URL.revokeObjectURL(u);cache.delete(id)});
 }
 async function migrateLegacy(){
  if(App.mode==='demo'||!Cloud?.uid)return {uploaded:0,failed:0,remaining:0};
  const items=await legacy.all();
  const legacyItems=items.filter(p=>p&&p.blob instanceof Blob);
  let uploaded=0,failed=0;
  for(const p of legacyItems){
   try{
    const existing=await getMeta(p.id);
    if(!existing)await uploadCipher(p.id,p.blob,p);
    // Delete the original only after the encrypted upload and local metadata write both succeeded.
    await legacy.del([p.id]);
    uploaded++;
   }catch(e){failed++;console.error('Photo migration retained original after failure',p.id,e)}
  }
  const left=(await legacy.all()).filter(p=>p&&p.blob instanceof Blob).length;
  if(uploaded||failed)toast('Photo migration: '+uploaded+' uploaded · '+failed+' failed · '+left+' still safely on this phone.','info');
  if(App.route==='data')render();
  return {uploaded,failed,remaining:left};
 }
 const V={
  get ready(){return !!Cloud?.uid&&App.mode!=='demo'},
  getKey,
  upload:putPhotoCloud,
  migrate:migrateLegacy,
  async onAuth(user){if(user&&App.mode!=='demo')try{await migrateLegacy()}catch(e){console.error(e);toast('Photo migration paused. Existing originals are still on this phone.','error')}},
  async deleteLocal(ids){return delPhotosCloud(ids)}
 };
 window.LMPhotoCloud=V;
 // Keep the app's existing gallery API, but make real-mode photo bytes cloud-only.
 putPhoto=putPhotoCloud;
 getPhoto=getPhotoCloud;
 allPhotos=allPhotosCloud;
 delPhotos=delPhotosCloud;
 const priorAuth=Cloud.onAuth;
 Cloud.onAuth=async user=>{await priorAuth(user);await V.onAuth(user)};
 A['photo-migrate']=async()=>{try{requireAuth();const r=await migrateLegacy();toast(r.remaining?'Some originals remain on this phone; retry migration later.':'Photo migration complete.','success')}catch(e){toast(e.message||'Photo migration failed.','error')}};
 if(Cloud.user) V.onAuth(Cloud.user);
})();
