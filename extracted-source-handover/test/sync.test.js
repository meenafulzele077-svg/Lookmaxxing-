'use strict';
const Y=require('../sync.js');
let pass=0,fail=0;
const eq=(n,g,w)=>{const a=JSON.stringify(g),b=JSON.stringify(w);
 if(a===b){pass++;console.log('PASS '+n)}else{fail++;console.log('FAIL '+n+'\n got '+a+'\n want '+b)}};
const ok=(n,c)=>{if(c){pass++;console.log('PASS '+n)}else{fail++;console.log('FAIL '+n)}};
const e=(kind,key,updatedAt,deviceId,deletedAt,data)=>({kind,key,data:data||{v:1},updatedAt,deviceId,deletedAt:deletedAt||null});
eq('LWW newer wins',Y.resolveConflict(e('day','d1',10,'a'),e('day','d1',20,'b')).updatedAt,20);
eq('tie -> larger deviceId',Y.resolveConflict(e('day','d1',10,'a'),e('day','d1',10,'b')).deviceId,'b');
eq('tie -> tombstone wins',Y.resolveConflict(e('day','d1',10,'b'),e('day','d1',10,'a',99)).deletedAt,99);
eq('missing local returns remote',Y.resolveConflict(null,e('day','d1',5,'a')).updatedAt,5);
const merged=Y.mergeEntities([e('day','d1',10,'a'),e('note','n1',5,'a')],[e('day','d1',20,'b'),e('note','n2',7,'b')]);
eq('merge union size',merged.length,3);
eq('merge picks newer day',merged.find(x=>x.key==='d1').updatedAt,20);
const co=Y.coalesce([{kind:'day',key:'d1',updatedAt:1,op:'set'},{kind:'day',key:'d1',updatedAt:9,op:'set'},{kind:'note',key:'n1',updatedAt:2,op:'set'}]);
eq('coalesce keeps latest',co.length,2);
eq('chunk splits',Y.chunk([1,2,3,4,5],2).map(c=>c.length),[2,2,1]);
ok('backoff grows',Y.retryDelay(3,0)>Y.retryDelay(1,0));
ok('backoff capped',Y.retryDelay(50,0)<=300000);
ok('backoff bad input safe',isFinite(Y.retryDelay(NaN,0))&&isFinite(Y.retryDelay(-Infinity,0)));
eq('cursorAfter max',Y.cursorAfter([{updatedAt:3},{updatedAt:9}]),9);
const state={v:2,profile:{name:'S',height:172},meta:{created:1},
 tracks:{daily:{goal:{target:100},updatedAt:5},challenge:{goal:{target:100},days:30,start:'2026-12-06',status:'active',updatedAt:5},unlimited:{goal:{target:1},updatedAt:5}},
 records:[{id:'r1',scope:'day',date:'2026-12-06',count:100,photos:{front:'p1'},updatedAt:8,deviceId:'a'},
  {id:'r2',scope:'unlimited',date:'2026-12-06',count:1,photos:{front:'p2'},updatedAt:8,deviceId:'a'}],
 notes:[{id:'n1',title:'t',body:'b',updatedAt:3}],history:[{id:'h1',outcome:'completed',updatedAt:3}],
 prefs:{sound:true,updatedAt:4}};
const ents=Y.stateToEntities(state,'a');
eq('entities count',ents.length,9);
const back=Y.entitiesToState(state,ents);
eq('roundtrip day',back.records.filter(r=>r.scope==='day').length,1);
eq('roundtrip session',back.records.filter(r=>r.scope==='unlimited').length,1);
eq('no diff unchanged',Y.diffEntities(ents,ents).length,0);
const edited=ents.map(x=>x.kind==='settings'?Object.assign({},x,{data:{sound:false,updatedAt:4}}):x);
eq('content edit without ts bump syncs',Y.diffEntities(edited,ents).length,1);
const removed=ents.filter(x=>x.kind!=='note');
ok('local delete emits tombstone',Y.diffEntities(removed,ents).some(o=>o.op==='delete'&&o.kind==='note'));
eq('delete loop stops after baseline prune',Y.diffEntities(removed,removed).length,0);
const tomb=e('day','2026-12-06',50,'a',50,{count:100,photos:{front:'p1'}});
const rebuilt=Y.entitiesToState(state,[tomb]);
eq('tombstoned day invisible',rebuilt.records[0].count,0);
eq('tombstone no re-delete',Y.diffEntities(Y.stateToEntities(rebuilt,'a'),[tomb]).filter(o=>o.kind==='day').length,0);
const settingsEnt=ents.find(x=>x.kind==='settings');
const pendingSet={kind:'settings',key:'prefs',op:'set',data:settingsEnt.data,updatedAt:44,deviceId:'a',sig:Y.sig(settingsEnt)};
eq('reconcile keeps durable offline write',Y.reconcileOutbox([pendingSet],[],ents,ents).length,1);
const staleSet={...pendingSet,sig:'stale-content',data:{sound:false}};
eq('reconcile removes reverted stale write',Y.reconcileOutbox([staleSet],[],ents,ents).length,0);
const changedSettings=ents.map(x=>x.kind==='settings'?{...x,data:{sound:false}}:x);
const changedOps=Y.diffEntities(changedSettings,ents);
const reconciled=Y.reconcileOutbox([pendingSet],changedOps,changedSettings,ents);
eq('reconcile replaces pending write with latest content',reconciled[0].sig,Y.sig(changedSettings.find(x=>x.kind==='settings')));
const deletedPending={kind:'note',key:'n1',op:'delete',updatedAt:50,deviceId:'a',sig:'T'};
eq('reconcile preserves durable offline tombstone',Y.reconcileOutbox([deletedPending],[],[],[]).length,1);
const unsyncedCreate={kind:'note',key:'new',op:'set',updatedAt:50,deviceId:'a',sig:'new'};
eq('reconcile drops unsynced create deleted before upload',Y.reconcileOutbox([unsyncedCreate],[],[],[]).length,0);
console.log('\nRESULT: '+pass+' passed, '+fail+' failed');
process.exit(fail?1:0);


