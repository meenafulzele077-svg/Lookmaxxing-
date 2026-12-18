'use strict';
const fs=require('fs'),path=require('path'),zlib=require('zlib'),crypto=require('crypto');
const root=__dirname;
const BASE=['index.html','styles.css','app.js','tracking.js','sync.js','cloud.js','photo-cloud.js','firebase-config.js',
 'server.js','firestore.rules','firebase.json','.firebaserc','README.md','CURRENT-STATUS.md','REMAINING-WORK.md','TEST-REPORT.md','HANDOVER.md','EXCLUDED.md'];
function srcFiles(){const o=BASE.filter(f=>fs.existsSync(path.join(root,f)));
 const td=path.join(root,'test');
 if(fs.existsSync(td))fs.readdirSync(td).filter(f=>f.endsWith('.js')).sort().forEach(f=>o.push('test/'+f));
 if(fs.existsSync(path.join(root,'make-bundle.js')))o.push('make-bundle.js');
 o.push('make-handover.js');return o}
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const list=srcFiles();

/* one readable text file for AI review */
const code=['LOOKMAXING — COMPLETE SOURCE  '+new Date().toISOString(),''];
for(const f of list){const t=fs.readFileSync(path.join(root,f),'utf8');
 code.push('','===== FILE: '+f+'  ('+Buffer.byteLength(t)+' bytes) =====');
 t.split(/\r?\n/).forEach((l,i)=>code.push(String(i+1).padStart(4,' ')+' | '+l));}
fs.writeFileSync(path.join(root,'HANDOVER-CODE.txt'),code.join('\n'));

/* manifest + fix markers */
const MARK=[['sync.js',/function\s+sig\s*\(/,'signature diff'],['cloud.js',/appM\s*,\s*authM\s*,\s*fsM/,'3 SDK modules'],
 ['cloud.js',/removeEventListener\(\s*['"]hashchange['"]/,'hashchange rebound'],['cloud.js',/uidWS/,'session gate'],
 ['cloud.js',/applyGuest/,'hard sign-out'],['cloud.js',/curKeys/,'delete-loop prune']];
const man=['LOOKMAXING MANIFEST  '+new Date().toISOString(),''];
list.concat(['HANDOVER-CODE.txt']).forEach(f=>{const b=fs.readFileSync(path.join(root,f));
 man.push(f+'  bytes='+b.length+'  sha256='+sha(b))});
man.push('','FIX MARKERS (PRESENT = Phase 3 fix applied)');
MARK.forEach(([f,re,l])=>{const p=path.join(root,f);
 man.push((fs.existsSync(p)&&re.test(fs.readFileSync(p,'utf8'))?'PRESENT  ':'MISSING  ')+f+' — '+l)});
fs.writeFileSync(path.join(root,'MANIFEST.txt'),man.join('\n'));

/* zip */
const TBL=(()=>{const t=[];for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
function crc32(b){let c=0xFFFFFFFF;for(let i=0;i<b.length;i++)c=TBL[(c^b[i])&0xFF]^(c>>>8);return (c^0xFFFFFFFF)>>>0}
const all=list.concat(['HANDOVER-CODE.txt','MANIFEST.txt','.gitignore']);
const dos=d=>({t:((d.getHours()<<11)|(d.getMinutes()<<5)|(d.getSeconds()/2))&0xFFFF,
 d:(((d.getFullYear()-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate())&0xFFFF});
const parts=[],cent=[];let off=0;
for(const rel of all){
 const data=fs.readFileSync(path.join(root,rel));
 const name=Buffer.from(rel,'utf8');
 let comp=zlib.deflateRawSync(data,{level:9}),m=8;
 if(comp.length>=data.length){comp=data;m=0}
 const crc=crc32(data),{t,d}=dos(fs.statSync(path.join(root,rel)).mtime);
 const lh=Buffer.alloc(30);
 lh.writeUInt32LE(0x04034b50,0);lh.writeUInt16LE(20,4);lh.writeUInt16LE(0,6);lh.writeUInt16LE(m,8);
 lh.writeUInt16LE(t,10);lh.writeUInt16LE(d,12);lh.writeUInt32LE(crc,14);
 lh.writeUInt32LE(comp.length,18);lh.writeUInt32LE(data.length,22);
 lh.writeUInt16LE(name.length,26);lh.writeUInt16LE(0,28);
 parts.push(lh,name,comp);
 const ch=Buffer.alloc(46);
 ch.writeUInt32LE(0x02014b50,0);ch.writeUInt16LE(20,4);ch.writeUInt16LE(20,6);ch.writeUInt16LE(0,8);
 ch.writeUInt16LE(m,10);ch.writeUInt16LE(t,12);ch.writeUInt16LE(d,14);ch.writeUInt32LE(crc,16);
 ch.writeUInt32LE(comp.length,20);ch.writeUInt32LE(data.length,24);ch.writeUInt16LE(name.length,28);
 ch.writeUInt32LE(0,38);ch.writeUInt32LE(off,42);
 cent.push(ch,name);
 off+=lh.length+name.length+comp.length;
}
const cb=Buffer.concat(cent),eo=Buffer.alloc(22);
eo.writeUInt32LE(0x06054b50,0);eo.writeUInt16LE(all.length,8);eo.writeUInt16LE(all.length,10);
eo.writeUInt32LE(cb.length,12);eo.writeUInt32LE(off,16);
const zip=Buffer.concat([...parts,cb,eo]);
fs.writeFileSync(path.join(root,'lookmaxing-handover.zip'),zip);
let p=0,n=0,ok=0;
while(p+4<=zip.length&&zip.readUInt32LE(p)===0x04034b50){
 const m=zip.readUInt16LE(p+8),cs=zip.readUInt32LE(p+18),us=zip.readUInt32LE(p+22),
  nl=zip.readUInt16LE(p+26),el=zip.readUInt16LE(p+28),st=p+30+nl+el;
 const raw=zip.slice(st,st+cs),dat=m===8?zlib.inflateRawSync(raw):raw;
 if(dat.length===us&&crc32(dat)===zip.readUInt32LE(p+14))ok++;
 n++;p=st+cs;}
console.log('HANDOVER-CODE.txt bytes='+fs.statSync(path.join(root,'HANDOVER-CODE.txt')).size);
console.log('lookmaxing-handover.zip bytes='+zip.length+' entries='+all.length);
console.log('ZIP SELF-CHECK: '+ok+'/'+n+' -> '+(ok===n&&n===all.length?'PASS':'FAIL'));
man.slice(-6).forEach(l=>console.log(l));
