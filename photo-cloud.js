/* LookMaxing encrypted Cloudinary photo vault.
   Ciphertext only is uploaded; recovery password is never stored or transmitted. */
'use strict';
(() => {
 const C={cloudName:'jwjxljxm',preset:'lookmaxing_unsigned',iterations:310000};
 const V={
  key:null,uid:null,busy:false,uploads:new Map(),
  ready(){return !!(window.Cloud&&Cloud.uid&&Cloud.sdk&&App.mode!=='demo')},
  F(){if(!this.ready())throw Error('Sign in to your LookMaxing account first.');return Cloud.sdk.F},
  b64(a){let s='';new Uint8Array(a).forEach(x=>s+=String.fromCharCode(x));return btoa(s)},
  un64(s){return Uint8Array.from(atob(s),c=>c.charCodeAt(0))},
  async derive(p,s){const m=await crypto.subtle.importKey('raw',new TextEncoder().encode(p),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt:s,iterations:C.iterations,hash:'SHA-256'},m,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])},
  ref(path,id){const F=this.F();return F.doc(Cloud.sdk.db,'users',Cloud.uid,path,id)},
  async unlock(){
   if(!this.ready())throw Error('Sign in to Firebase first.');
   const p=prompt('Enter or create your Photo Recovery Password (12+ characters). Keep it safe; it cannot be reset.');
   if(p===null)return false;if(p.length<12)throw Error('Use at least 12 characters.');
   const F=this.F(),r=this.ref('photoVault','config'),snap=await F.getDoc(r);
   if(snap.exists()){
    const c=snap.data(),k=await this.derive(p,this.un64(c.salt));
    try{const v=await crypto.subtle.decrypt({name:'AES-GCM',iv:this.un64(c.checkIv)},k,this.un64(c.check));if(new TextDecoder().decode(v)!=='LookMaxing photo vault v1')throw 0}
    catch(_){throw Error('Incorrect Photo Recovery Password.')}
    this.key=k;
   }else{
    const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),k=await this.derive(p,salt);
    const check=await crypto.subtle.encrypt({name:'AES-GCM',iv},k,new TextEncoder().encode('LookMaxing photo vault v1'));
    await F.setDoc(r,{v:1,kdf:'PBKDF2-SHA256',iterations:C.iterations,cipher:'AES-256-GCM',salt:this.b64(salt),checkIv:this.b64(iv),check:this.b64(check),updatedAt:Date.now()});
    this.key=k;
   }
   this.uid=Cloud.uid;toast('Encrypted photo vault unlocked.','success');await this.sync();return true;
  },
  locked(){return !this.key||this.uid!==Cloud.uid},
  async upload(id,p){
   if(this.locked()||!this.ready()||!p?.blob)return false;
   const pending=this.uploads.get(id);if(pending)return pending;
   const task=(async()=>{
    const iv=crypto.getRandomValues(new Uint8Array(12)),plain=await p.blob.arrayBuffer();
    const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},this.key,plain);
    const f=new FormData();f.append('upload_preset',C.preset);f.append('public_id','lm_'+Cloud.uid+'_'+id);
    f.append('file',new Blob([cipher],{type:'application/octet-stream'}),id+'.enc');
    const res=await fetch('https://api.cloudinary.com/v1_1/'+C.cloudName+'/raw/upload',{method:'POST',body:f});
    const data=await res.json();if(!res.ok)throw Error(data.error?.message||'Cloudinary upload failed: '+res.status);
    const F=this.F(),rec=S().records.find(r=>Object.values(r.photos||{}).includes(id));
    await F.setDoc(this.ref('photoAssets',id),{v:1,publicId:data.public_id,secureUrl:data.secure_url,iv:this.b64(iv),contentType:p.blob.type||'image/jpeg',bytes:p.blob.size||plain.byteLength,date:p.date||rec?.date||null,view:p.view||null,scope:p.scope||rec?.scope||null,name:p.name||null,updatedAt:Date.now(),deleted:false});
    return true;
   })();
   this.uploads.set(id,task);
   try{return await task}finally{if(this.uploads.get(id)===task)this.uploads.delete(id)}
  },
  async restore(id,m){
   let url;try{url=new URL(m.secureUrl)}catch(_){throw Error('Invalid encrypted photo URL.')}
   if(url.protocol!=='https:'||url.hostname!=='res.cloudinary.com'||!url.pathname.includes('/raw/upload/'))throw Error('Photo URL is not an approved Cloudinary raw asset.');
   if(Number(m.bytes||0)>30*1024*1024)throw Error('Photo exceeds the 30 MB restore limit.');
   const r=await fetch(url.href,{credentials:'omit',referrerPolicy:'no-referrer'});if(!r.ok)throw Error('Encrypted photo download failed.');
   const cipher=await r.arrayBuffer();if(cipher.byteLength>30*1024*1024+16)throw Error('Encrypted photo exceeds the restore limit.');
   const iv=this.un64(m.iv);if(iv.byteLength!==12)throw Error('Invalid photo encryption metadata.');
   const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv},this.key,cipher);
   const blob=new Blob([plain],{type:m.contentType||'image/jpeg'});
   await oldPut(id,blob,{date:m.date,view:m.view,scope:m.scope||'day',size:m.bytes||blob.size,name:m.name||'restored-photo'});
   if(m.date&&m.view){const rec=S().records.find(x=>x.date===m.date&&x.scope===(m.scope||'day'));if(rec){rec.photos=rec.photos||{};rec.photos[m.view]=id}}
  },
  async sync(){
   if(this.locked()||!this.ready()||this.busy)return;
   this.busy=true;let uploaded=0,restored=0,failed=0;
   try{
    const F=this.F(),local=await allPhotos(),localIds=new Set(local.map(p=>p.id));
    const docs=await F.getDocs(F.collection(Cloud.sdk.db,'users',Cloud.uid,'photoAssets'));
    const remote=new Map(docs.docs.map(d=>[d.id,d.data()]));
    for(const [id,m] of remote){if(m.deleted)continue;if(!localIds.has(id)){try{await this.restore(id,m);restored++}catch(e){failed++;console.warn('Photo restore failed',id,e)}}}
    for(const p of local){const m=remote.get(p.id);
     if(m?.deleted){
      await oldDel([p.id]);const cached=URLS.get(p.id);if(cached)URL.revokeObjectURL(cached);URLS.delete(p.id);
      let changed=false;for(const rec of S().records){for(const [view,pid] of Object.entries(rec.photos||{})){if(pid===p.id){delete rec.photos[view];changed=true}}}
      if(changed){save();if(window.Cloud?.markDirty)Cloud.markDirty()}
      continue;
     }
     if(m)continue;try{if(await this.upload(p.id,p))uploaded++}catch(e){failed++;console.warn('Photo upload failed',p.id,e)}}
    if(restored){save();if(window.Cloud?.markDirty)Cloud.markDirty();if(App.route==='data')render()}
    toast('Photo sync complete · '+uploaded+' uploaded · '+restored+' restored · '+failed+' failed.','info');
   }finally{this.busy=false}
  },
  async deleted(ids){if(!this.ready())return;const F=this.F();for(const id of ids){const pending=this.uploads.get(id);if(pending){try{await pending}catch(_){}}try{const r=this.ref('photoAssets',id),s=await F.getDoc(r);if(s.exists())await F.setDoc(r,{...s.data(),deleted:true,updatedAt:Date.now()})}catch(e){console.warn('Photo deletion metadata failed',id,e)}}}
 };
 window.LMPhotoCloud=V;
 const oldAuth=Cloud.onAuth;
 Cloud.onAuth=async function(u){if(!u||(V.uid&&V.uid!==u.uid)){V.key=null;V.uid=null;V.uploads.clear()}return oldAuth.call(Cloud,u)};
 A['photo-unlock']=async()=>{try{await V.unlock()}catch(e){toast(e.message||'Photo vault failed.','error')}};
 const oldPut=putPhoto;
 putPhoto=async function(id,blob,meta){await oldPut(id,blob,meta);if(V.locked())return;try{await V.upload(id,{blob,...meta})}catch(e){console.warn(e);toast('Photo saved locally; cloud upload will retry when you unlock the vault.','info')}};
 const oldDel=delPhotos;
 delPhotos=async function(ids){await oldDel(ids);await V.deleted(ids)};
 addEventListener('online',()=>{if(!V.locked())V.sync().catch(e=>console.warn(e))});
})();