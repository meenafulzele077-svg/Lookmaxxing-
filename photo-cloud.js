/* LookMaxing encrypted Cloudinary photo vault.
 * Client-side AES-GCM encryption; Cloudinary stores opaque raw ciphertext.
 * Requires existing Cloud + Firebase Firestore SDK and a dedicated unsigned raw upload preset.
 */
'use strict';
(() => {
  const CFG = Object.freeze({
    cloudName: 'jwjxljxm',
    uploadPreset: 'lookmaxing_unsigned',
    iterations: 310000,
    queueKey: 'lm.photoCloud.queue'
  });
  const Vault = {
    key: null, uid: null, busy: false,
    ready() { return !!(window.Cloud && Cloud.uid && Cloud.sdk && App.mode !== 'demo'); },
    F() { if (!this.ready()) throw new Error('Sign in to your LookMaxing account first.'); return Cloud.sdk.F; },
    bytesToB64(bytes) { let s=''; for (const b of new Uint8Array(bytes)) s+=String.fromCharCode(b); return btoa(s); },
    b64ToBytes(s) { return Uint8Array.from(atob(s), c=>c.charCodeAt(0)); },
    async derive(password, salt) {
      const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
      return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:CFG.iterations,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
    },
    configRef() { const F=this.F(); return F.doc(Cloud.sdk.db,'users',Cloud.uid,'photoVault','config'); },
    async unlock() {
      if (!this.ready()) throw new Error('Sign in before unlocking photo backup.');
      const password = window.prompt('Enter or create your Photo Recovery Password (minimum 12 characters). It is never uploaded.');
      if (password === null) return false;
      if (password.length < 12) throw new Error('Use at least 12 characters for the Photo Recovery Password.');
      const F=this.F(), ref=this.configRef(), snap=await F.getDoc(ref);
      if (snap.exists()) {
        const c=snap.data(), salt=this.b64ToBytes(c.salt), iv=this.b64ToBytes(c.checkIv);
        const key=await this.derive(password,salt);
        let check;
        try { check=await crypto.subtle.decrypt({name:'AES-GCM',iv},key,this.b64ToBytes(c.check)); }
        catch (_) { throw new Error('That Photo Recovery Password is incorrect.'); }
        if(new TextDecoder().decode(check)!=='LookMaxing photo vault v1') throw new Error('Photo vault verification failed.');
        this.key=key; this.uid=Cloud.uid;
      } else {
        const salt=crypto.getRandomValues(new Uint8Array(16)), iv=crypto.getRandomValues(new Uint8Array(12));
        const key=await this.derive(password,salt);
        const check=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode('LookMaxing photo vault v1'));
        await F.setDoc(ref,{v:1,kdf:'PBKDF2-SHA256',iterations:CFG.iterations,cipher:'AES-256-GCM',salt:this.bytesToB64(salt),checkIv:this.bytesToB64(iv),check:this.bytesToB64(check),updatedAt:Date.now()});
        this.key=key; this.uid=Cloud.uid;
      }
      toast('Photo Recovery Password verified. Encrypted photo backup is unlocked on this device.','success');
      await this.syncLocal();
      return true;
    },
    locked() { return !this.key || this.uid !== (Cloud && Cloud.uid); },
    queue() { try { return JSON.parse(localStorage.getItem(CFG.queueKey)||'[]'); } catch (_) { return []; } },
    saveQueue(q) { localStorage.setItem(CFG.queueKey,JSON.stringify([...new Set(q)])); },
    async upload(id, photo) {
      if(this.locked() || !this.ready() || !photo || !photo.blob) return false;
      const iv=crypto.getRandomValues(new Uint8Array(12));
      const plain=await photo.blob.arrayBuffer();
      const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},this.key,plain);
      const form=new FormData();
      form.append('upload_preset',CFG.uploadPreset);
      form.append('public_id','lm_'+Cloud.uid+'_'+id);
      form.append('file',new Blob([cipher],{type:'application/octet-stream'}),id+'.enc');
      const response=await fetch('https://api.cloudinary.com/v1_1/'+CFG.cloudName+'/raw/upload',{method:'POST',body:form});
      const result=await response.json();
      if(!response.ok) throw new Error(result.error?.message || 'Cloudinary upload failed ('+response.status+').');
      const F=this.F();
      await F.setDoc(F.doc(Cloud.sdk.db,'users',Cloud.uid,'photoAssets',id),{
        v:1,publicId:result.public_id,secureUrl:result.secure_url,iv:this.bytesToB64(iv),
        contentType:photo.blob.type||'application/octet-stream',bytes:photo.blob.size||plain.byteLength,
        cipherBytes:result.bytes||cipher.byteLength,updatedAt:Date.now(),deleted:false
      });
      return true;
    },
    async afterLocalPut(id) {
      if(this.locked() || !this.ready()) { const q=this.queue();q.push(id);this.saveQueue(q);return; }
      try { const photo=await getPhoto(id); await this.upload(id,photo); this.saveQueue(this.queue().filter(x=>x!==id)); }
      catch(e) { const q=this.queue();q.push(id);this.saveQueue(q);console.warn('Photo cloud upload queued:',e); }
    },
    async syncLocal() {
      if(this.locked() || !this.ready() || this.busy) return;
      this.busy=true;
      try {
        const local=await allPhotos(), ids=[...new Set([...this.queue(),...local.map(p=>p.id)])];
        for(const id of ids) {
          const p=local.find(x=>x.id===id) || await getPhoto(id);
          if(p) { try { await this.upload(id,p); this.saveQueue(this.queue().filter(x=>x!==id)); } catch(e) { console.warn('Photo upload deferred:',id,e); } }
        }
        toast('Photo backup check finished. Pending uploads: '+this.queue().length+'.','info');
      } finally { this.busy=false; }
    },
    async download(id) {
      if(this.locked() || !this.ready()) return null;
      const F=this.F(), snap=await F.getDoc(F.doc(Cloud.sdk.db,'users',Cloud.uid,'photoAssets',id));
      if(!snap.exists() || snap.data().deleted) return null;
      const meta=snap.data(), response=await fetch(meta.secureUrl);
      if(!response.ok) throw new Error('Could not download encrypted photo ('+response.status+').');
      const encrypted=await response.arrayBuffer();
      let plain;
      try { plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:this.b64ToBytes(meta.iv)},this.key,encrypted); }
      catch (_) { throw new Error('Photo decryption failed. Check the recovery password.'); }
      return {id,blob:new Blob([plain],{type:meta.contentType||'image/jpeg'}),date:meta.date||null,view:meta.view||null,size:meta.bytes||plain.byteLength,name:meta.name||'restored-photo'};
    },
    async tombstone(id) {
      if(!this.ready()) return;
      try { const F=this.F(), ref=F.doc(Cloud.sdk.db,'users',Cloud.uid,'photoAssets',id), snap=await F.getDoc(ref);
        if(snap.exists()) await F.setDoc(ref,{...snap.data(),deleted:true,updatedAt:Date.now()});
      } catch(e) { console.warn('Photo metadata deletion deferred:',e); }
    }
  };
  window.LMPhotoCloud=Vault;
  const oldOnAuth=Cloud.onAuth;
  Cloud.onAuth=async function(user) {
    if(!user) { Vault.key=null; Vault.uid=null; }
    return oldOnAuth.call(Cloud,user);
  };
})();