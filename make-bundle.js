'use strict';
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const root=__dirname;

const BASE=['index.html','styles.css','app.js','tracking.js','sync.js','cloud.js','photo-cloud.js',
 'firebase-config.js','server.js','firestore.rules','firebase.json','.firebaserc'];
function fileList(){
 const out=BASE.filter(f=>fs.existsSync(path.join(root,f)));
 const td=path.join(root,'test');
 if(fs.existsSync(td))fs.readdirSync(td).filter(f=>f.endsWith('.js')).sort()
  .forEach(f=>out.push('test/'+f));
 return out;
}
function outDir(){
 const dl=path.join(process.env.HOME||root,'storage','downloads');
 if(fs.existsSync(dl))return dl;
 const ex=path.join(root,'export');fs.mkdirSync(ex,{recursive:true});return ex;
}
const stamp=new Date().toISOString().slice(0,10);
const dir=outDir();
const sha=s=>crypto.createHash('sha256').update(s).digest('hex').slice(0,12);

/* ---------- fix markers: proves which build is actually on disk ---------- */
const MARKERS=[
 ['sync.js',/function\s+sig\s*\(/,'signature-based change detection'],
 ['sync.js',/deletedAt\?0:/,'tombstoned days stay invisible'],
 ['cloud.js',/appM\s*,\s*authM\s*,\s*fsM/,'all THREE Firebase modules loaded'],
 ['cloud.js',/removeEventListener\(\s*['"]hashchange['"]/,'hashchange listener rebound'],
 ['cloud.js',/uidWS/,'session-gated workspace access'],
 ['cloud.js',/applyGuest/,'hard sign-out teardown'],
 ['cloud.js',/curKeys/,'delete-loop baseline pruning'],
 ['index.html',/src="sync\.js"/,'sync.js wired'],
 ['index.html',/src="cloud\.js"/,'cloud.js wired']
,
 ['index.html',/src="photo-cloud\.js"/,'photo-cloud.js wired']
];
function markerReport(){
 const lines=['===== FIX MARKERS (present = latest build) ====='];
 MARKERS.forEach(([f,re,label])=>{
  const p=path.join(root,f);
  const ok=fs.existsSync(p)&&re.test(fs.readFileSync(p,'utf8'));
  lines.push((ok?'PRESENT  ':'MISSING  ')+f+'  —  '+label);
 });
 return lines;
}

/* ---------- 1) live source dump ---------- */
const files=fileList();
const head=['LookMaxing full source bundle '+new Date().toISOString(),
 'root: '+root,'files: '+files.length,''];
const markers=markerReport();
const body=[];
const manifest=['===== MANIFEST ====='];
for(const f of files){
 const txt=fs.readFileSync(path.join(root,f),'utf8');
 const rows=txt.split(/\r?\n/);
 manifest.push(f+'  bytes='+Buffer.byteLength(txt)+'  lines='+rows.length+'  sha256='+sha(txt));
 body.push('','===== FILE: '+f+'  (bytes='+Buffer.byteLength(txt)+', lines='+rows.length+', sha256='+sha(txt)+') =====');
 rows.forEach((l,i)=>body.push(String(i+1).padStart(4,' ')+' | '+l));
}
const lines=head.concat(markers,[''],manifest,body);
const txtPath=path.join(dir,'lookmaxing-code-'+stamp+'.txt');
const latestPath=path.join(dir,'lookmaxing-code-latest.txt');
const text=lines.join('\n');
fs.writeFileSync(txtPath,text);
fs.writeFileSync(latestPath,text);

/* ---------- 2) matching PDF (same base name) ---------- */
const clean=s=>s.replace(/[^\x20-\x7E]/g,'?').replace(/\\/g,'\\\\').replace(/\(/g,'\\(').replace(/\)/g,'\\)');
const per=60,pages=[];
for(let i=0;i<lines.length;i+=per)pages.push(lines.slice(i,i+per));
const n=pages.length,objs=[];
const pageIds=pages.map((_,i)=>4+i),contentIds=pages.map((_,i)=>4+n+i);
objs[1]='<< /Type /Catalog /Pages 2 0 R >>';
objs[2]='<< /Type /Pages /Kids ['+pageIds.map(id=>id+' 0 R').join(' ')+'] /Count '+n+' >>';
objs[3]='<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>';
pages.forEach((pg,i)=>{
 objs[pageIds[i]]='<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents '+contentIds[i]+' 0 R >>';
 let s='BT /F1 7 Tf 9 TL 40 800 Td\n';
 pg.forEach((l,j)=>{s+=(j?'T* ':'')+'('+clean(l)+') Tj\n'});
 s+='ET';
 objs[contentIds[i]]='<< /Length '+Buffer.byteLength(s)+' >>\nstream\n'+s+'\nendstream';
});
let pdf='%PDF-1.4\n';const off=[0];
for(let i=1;i<objs.length;i++){off[i]=Buffer.byteLength(pdf);pdf+=i+' 0 obj\n'+objs[i]+'\nendobj\n';}
const xref=Buffer.byteLength(pdf);
pdf+='xref\n0 '+objs.length+'\n0000000000 65535 f \n';
for(let i=1;i<objs.length;i++)pdf+=String(off[i]).padStart(10,'0')+' 00000 n \n';
pdf+='trailer\n<< /Size '+objs.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF';
const pdfPath=path.join(dir,'lookmaxing-code-'+stamp+'.pdf');
fs.writeFileSync(pdfPath,pdf,'latin1');

/* ---------- 3) convert existing bundle PDF(s) back to TXT ---------- */
function pdfToText(buf){
 const s=buf.toString('latin1');
 const out=[];
 const sre=/stream\r?\n([\s\S]*?)\r?\nendstream/g;
 let m;
 while((m=sre.exec(s))){
  const b=m[1];
  if(!/BT/.test(b)||!/Tj/.test(b))continue;
  const tre=/\(((?:\\.|[^\\()])*)\)\s*Tj/g;
  let t;
  while((t=tre.exec(b)))out.push(t[1].replace(/\\([\\()])/g,'$1'));
 }
 return out.join('\n');
}
const converted=[];
fs.readdirSync(dir).filter(f=>/^lookmaxing-code-.*\.pdf$/.test(f)).sort().forEach(f=>{
 const buf=fs.readFileSync(path.join(dir,f));
 const t=pdfToText(buf);
 if(!t.trim()){converted.push([f,null,0]);return}
 const dest=path.join(dir,f.replace(/\.pdf$/,'-from-pdf.txt'));
 fs.writeFileSync(dest,t);
 converted.push([f,dest,t.split('\n').length]);
});

/* ---------- report ---------- */
console.log('OUTPUT DIRECTORY: '+dir);
console.log('');
console.log('TXT  (latest code) : '+txtPath+'  ['+Buffer.byteLength(text)+' bytes, '+lines.length+' lines]');
console.log('TXT  (stable name) : '+latestPath);
console.log('PDF  (same base)   : '+pdfPath+'  ['+Buffer.byteLength(pdf)+' bytes, '+n+' pages]');
console.log('');
console.log('PDF -> TXT conversions:');
if(!converted.length)console.log('  (no lookmaxing-code-*.pdf found in '+dir+')');
converted.forEach(([src,dest,n2])=>console.log('  '+src+' -> '+(dest?dest+'  ['+n2+' lines]':'SKIPPED (compressed/foreign PDF, no plain text streams)')));
console.log('');
markers.forEach(l=>console.log(l));
