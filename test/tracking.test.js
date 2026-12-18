'use strict';
const T=require('../tracking.js');
let pass=0,fail=0;
function eq(name,got,want){const a=JSON.stringify(got),b=JSON.stringify(want);
 if(a===b){pass++;console.log('PASS '+name)}else{fail++;console.log('FAIL '+name+'\n  got  '+a+'\n  want '+b)}}
function ok(name,c){if(c){pass++;console.log('PASS '+name)}else{fail++;console.log('FAIL '+name)}}
const goal={target:100,unit:'reps',title:'Do 100 reps'};
function rec(date,count,front){return{scope:'day',date,count,photos:front?{front:'p'+date}:{},ts:1}}
function state(records,challenge){return{v:2,tracks:{daily:{goal},challenge:challenge||{goal,days:30,start:null,id:null,status:'none'},unlimited:{goal:{target:1,unit:'session',title:'Log'}}},records}}
const today='2026-12-18';
eq('addDays crosses month',T.addDays('2026-12-31',1),'2027-01-01');
eq('addDays leap year',T.addDays('2028-02-28',1),'2028-02-29');
eq('addDays non-leap',T.addDays('2026-02-28',1),'2026-03-01');
eq('dayDiff',T.dayDiff('2026-12-01','2026-12-18'),17);
eq('empty streaks',T.computeStreaks({},today),{cur:0,best:0,total:0});
eq('today not done keeps yesterday chain',T.computeStreaks({'2026-12-16':1,'2026-12-17':1},today).cur,2);
eq('today done extends chain',T.computeStreaks({'2026-12-17':1,'2026-12-18':1},today).cur,2);
eq('gap resets current',T.computeStreaks({'2026-12-15':1,'2026-12-17':1},today).cur,1);
eq('best across gap',T.computeStreaks({'2026-12-10':1,'2026-12-11':1,'2026-12-12':1,'2026-12-17':1},today).best,3);
ok('count below target not complete',!T.isComplete(rec(today,99,true),goal));
ok('target without front photo not complete',!T.isComplete(rec(today,100,false),goal));
ok('target with front photo complete',T.isComplete(rec(today,100,true),goal));
const ch={goal,days:30,start:'2026-12-06',id:'c1',status:'active'};
const shared=state([rec('2026-12-06',100,true),rec('2026-12-07',100,true),rec('2026-12-17',100,true)],ch);
eq('daily sees challenge records (shared)',T.recsFor(shared,'daily').length,3);
eq('challenge sees same records',T.recsFor(shared,'challenge').length,3);
eq('unlimited independent empty',T.recsFor(shared,'unlimited').length,0);
eq('effectiveGoal uses challenge while active',T.effectiveGoal(shared).target,100);
const broken=state([rec('2026-12-06',100,true),rec('2026-12-08',100,true)],ch);
eq('missed past day breaks challenge',T.challengeInfo(broken,today).status,'broken');
eq('brokenAt first gap',T.challengeInfo(broken,today).brokenAt,'2026-12-07');
const run30=[];for(let i=0;i<30;i++)run30.push(rec(T.addDays('2026-11-19',i),100,true));
eq('30/30 completes',T.challengeInfo(state(run30,{goal,days:30,start:'2026-11-19',id:'c',status:'active'}),today).status,'completed');
const future=state([rec(today,100,true)],{goal,days:30,start:today,id:'c',status:'active'});
eq('today-only run active',T.challengeInfo(future,today).status,'active');
eq('today-only achieved 1',T.challengeInfo(future,today).achieved,1);
const deletedRec={...rec('2026-12-17',100,true),deletedAt:123};
const withTombstone=state([deletedRec,rec('2026-12-16',100,true)],ch);
eq('tombstoned day excluded from visible records',T.recsFor(withTombstone,'daily').length,1);
eq('tombstoned day cannot be opened as a record',T.recFor(withTombstone,'daily','2026-12-17'),null);
eq('no challenge -> none',T.challengeInfo(state([]),today).status,'none');
eq('no challenge effectiveGoal=daily',T.effectiveGoal(state([])).title,goal.title);
const old={v:1,tracks:{daily:{goal},challenge:{goal,days:30,start:'2026-12-06',id:'c1',status:'active'},unlimited:{goal:{target:1,unit:'session'}}},
 records:[{id:'a',track:'daily',date:'2026-12-06',count:100,photos:{front:'pa'},ts:1},
  {id:'b',track:'challenge',challengeId:'c1',date:'2026-12-06',count:60,photos:{left:'pb'},ts:2},
  {id:'u',track:'unlimited',date:'2026-12-06',count:1,photos:{front:'pu'},ts:1}]};
const mig=T.migrateState(old);
ok('migration flags',mig.migrated===true);
eq('migration merges day duplicates',mig.state.records.filter(r=>r.scope==='day').length,1);
eq('migration keeps unlimited separate',mig.state.records.filter(r=>r.scope==='unlimited').length,1);
const merged=mig.state.records.find(r=>r.scope==='day');
ok('merge keeps front photo',!!merged.photos.front);
ok('merge absorbs side photo',!!merged.photos.left);
eq('merge keeps max count',merged.count,100);
eq('migration idempotent',T.migrateState(mig.state).migrated,false);
const tz=T.dayKey(new Date(2026,11,18,23,59));
eq('local date key at 23:59',tz,'2026-12-18');
eq('local date key at 00:00',T.dayKey(new Date(2026,11,19,0,0)),'2026-12-19');
console.log('\nRESULT: '+pass+' passed, '+fail+' failed');
process.exit(fail?1:0);

