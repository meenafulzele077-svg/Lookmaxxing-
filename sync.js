/* LookMaxing sync engine — pure, no Firebase, no DOM.
   Entity = {kind,key,data,updatedAt,deviceId,deletedAt}
   Conflict: last-write-wins on updatedAt, deviceId tie-break, tombstone wins ties.
   Change detection is content-signature based so edits that never bump updatedAt
   (prefs, notes, goals, profile, quick-add counts) still reach the outbox. */
(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory();
 else root.LMSync=factory();
})(typeof self!=='undefined'?self:this,function(){
'use strict';
var KINDS=['profile','goal','day','session','note','history','settings'];
function isTomb(e){return !!(e&&e.deletedAt)}
function sig(e){return isTomb(e)?'T':JSON.stringify((e&&e.data)||{})}
function keyOf(e){return e.kind+':'+e.key}
function resolveConflict(a,b){
 if(!a)return b||null; if(!b)return a;
 var ua=a.updatedAt||0,ub=b.updatedAt||0;
 if(ua!==ub)return ua>ub?a:b;
 var ta=isTomb(a)?1:0,tb=isTomb(b)?1:0;
 if(ta!==tb)return ta?a:b;
 var da=a.deviceId||'',db=b.deviceId||'';
 if(da!==db)return da>db?a:b;
 return a;
}
function mergeEntities(local,remote){
 var m={};(local||[]).forEach(function(e){m[keyOf(e)]=e});
 (remote||[]).forEach(function(e){var k=keyOf(e);m[k]=resolveConflict(m[k],e)});
 return Object.keys(m).map(function(k){return m[k]});
}
function coalesce(outbox){
 var m={};(outbox||[]).forEach(function(op){var k=op.kind+':'+op.key;var ex=m[k];
  if(!ex||(op.updatedAt||0)>=(ex.updatedAt||0))m[k]=op});
 return Object.keys(m).map(function(k){return m[k]});
}
function chunk(arr,n){var out=[];for(var i=0;i<arr.length;i+=n)out.push(arr.slice(i,i+n));return out}
function retryDelay(tries,jitter){var t=Number(tries);if(!isFinite(t)||t<1)t=1;
 var j=(jitter==null)?Math.floor(Math.random()*500):jitter;
 return Math.min(300000,2000*Math.pow(2,t-1))+j}
function cursorAfter(docs){return (docs||[]).reduce(function(m,d){return Math.max(m,d.updatedAt||0)},0)}
function stateToEntities(s,deviceId){
 var E=[],created=(s.meta&&s.meta.created)||0;
 function push(kind,key,data,updatedAt,dev,deletedAt){E.push({kind:kind,key:String(key),data:data,
  updatedAt:updatedAt||0,deviceId:dev||deviceId,deletedAt:deletedAt||null})}
 if(s.profile)push('profile','profile',{name:s.profile.name,height:s.profile.height==null?null:s.profile.height},
  Math.max(s.profile.updatedAt||0,created),s.profile.deviceId,s.profile.deletedAt);
 ['daily','challenge','unlimited'].forEach(function(t){var tr=s.tracks&&s.tracks[t];if(!tr)return;
  push('goal',t,tr,Math.max(tr.updatedAt||0,created),tr.deviceId,tr.deletedAt)});
 (s.records||[]).forEach(function(r){var kind=r.scope==='unlimited'?'session':'day';
  push(kind,r.date,{count:r.count,photos:r.photos||{},lighting:r.lighting||null,note:r.note||''},
   Math.max(r.updatedAt||0,r.ts||0),r.deviceId,r.deletedAt)});
 (s.notes||[]).forEach(function(n){push('note',n.id,n,Math.max(n.updatedAt||0,created),n.deviceId,n.deletedAt)});
 (s.history||[]).forEach(function(h){push('history',h.id,h,Math.max(h.updatedAt||0,created),h.deviceId,h.deletedAt)});
 if(s.prefs)push('settings','prefs',s.prefs,Math.max(s.prefs.updatedAt||0,created),s.prefs.deviceId,s.prefs.deletedAt);
 return E;
}
function entitiesToState(base,entities){
 var s=JSON.parse(JSON.stringify(base));s.records=[];s.notes=[];s.history=[];
 (entities||[]).forEach(function(e){var d=e.data||{};
  if(e.kind==='profile'){s.profile=e.deletedAt?null:{name:d.name,height:d.height==null?null:d.height,updatedAt:e.updatedAt,deviceId:e.deviceId}}
  else if(e.kind==='goal'){s.tracks[e.key]=e.deletedAt?Object.assign({},s.tracks[e.key]||{},{updatedAt:e.updatedAt,deviceId:e.deviceId}):Object.assign({},d,{updatedAt:e.updatedAt,deviceId:e.deviceId})}
  else if(e.kind==='day'||e.kind==='session'){
   s.records.push({id:e.kind+'_'+e.key,scope:e.kind==='day'?'day':'unlimited',date:e.key,
    count:e.deletedAt?0:(d.count||0),photos:e.deletedAt?{}:(d.photos||{}),
    lighting:e.deletedAt?null:(d.lighting||null),note:e.deletedAt?'':(d.note||''),
    updatedAt:e.updatedAt,deviceId:e.deviceId,deletedAt:e.deletedAt||null,ts:e.updatedAt})}
  else if(e.kind==='note'){if(!e.deletedAt)s.notes.push(Object.assign({},d,{updatedAt:e.updatedAt,deviceId:e.deviceId}))}
  else if(e.kind==='history'){if(!e.deletedAt)s.history.push(Object.assign({},d,{updatedAt:e.updatedAt,deviceId:e.deviceId}))}
  else if(e.kind==='settings'){s.prefs=e.deletedAt?Object.assign({},s.prefs||{},{updatedAt:e.updatedAt,deviceId:e.deviceId}):Object.assign({},d,{updatedAt:e.updatedAt,deviceId:e.deviceId})}
 });
 return s;
}
function reconcileOutbox(outbox,ops,current,baseline){
 var cm={},bm={},dm={},m={};
 (current||[]).forEach(function(e){cm[keyOf(e)]=e});
 (baseline||[]).forEach(function(e){bm[keyOf(e)]=e});
 (ops||[]).forEach(function(o){dm[o.kind+':'+o.key]=o});
 (outbox||[]).forEach(function(old){
  var k=old.kind+':'+old.key,cur=cm[k],base=bm[k],fresh=dm[k];
  if(fresh){m[k]=(old.sig===fresh.sig)?Object.assign({},fresh,{updatedAt:old.updatedAt||fresh.updatedAt}):fresh;return}
  if(cur&&old.sig===sig(cur)){m[k]=old;return} // durable offline write from a previous session
  if(cur&&base&&sig(cur)===sig(base))return; // a pending edit was reverted
  if(!cur&&old.op==='delete'){m[k]=old;return} // durable offline tombstone
  if(!cur&&!base&&old.op!=='delete')return; // unsynced create was deleted before upload
  m[k]=old;
 });
 Object.keys(dm).forEach(function(k){if(!m[k])m[k]=dm[k]});
 return Object.keys(m).map(function(k){return m[k]});
}
function diffEntities(current,baseline){
 var bm={};(baseline||[]).forEach(function(e){bm[keyOf(e)]=e});
 var cm={},ops=[],now=Date.now();
 (current||[]).forEach(function(e){var k=keyOf(e);cm[k]=e;var b=bm[k];
  var contentChanged=!b||sig(e)!==sig(b);
  var newer=!b||(e.updatedAt||0)>(b.updatedAt||0);
  if(contentChanged||newer)ops.push({kind:e.kind,key:e.key,op:e.deletedAt?'delete':'set',
   data:e.data,updatedAt:contentChanged?now:(e.updatedAt||now),deviceId:e.deviceId,
   sig:sig(e),deletedAt:e.deletedAt||null})});
 Object.keys(bm).forEach(function(k){if(!cm[k]){var b=bm[k];
  ops.push({kind:b.kind,key:b.key,op:'delete',data:{},updatedAt:now,deviceId:b.deviceId,sig:'T',deletedAt:now})}});
 return ops;
}
return{KINDS:KINDS,isTomb:isTomb,sig:sig,resolveConflict:resolveConflict,keyOf:keyOf,
 mergeEntities:mergeEntities,coalesce:coalesce,chunk:chunk,retryDelay:retryDelay,cursorAfter:cursorAfter,
 stateToEntities:stateToEntities,entitiesToState:entitiesToState,diffEntities:diffEntities,
 reconcileOutbox:reconcileOutbox};
});


