/* LookMaxing tracking engine v2 — pure, shared by browser + Node tests.
   Model: one shared 'day' chain (Daily + active fixed challenge share records,
   streak and break together). 'unlimited' is a fully independent chain. */
(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory();
 else root.LMTracking=factory();
})(typeof self!=='undefined'?self:this,function(){
'use strict';
var VIEWS=['front','left','right'];
function p2(n){return String(n).padStart(2,'0')}
function dayKey(d){return d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate())}
function fromKey(k){var a=k.split('-').map(Number);return new Date(a[0],a[1]-1,a[2])}
function addDays(k,n){var d=fromKey(k);d.setDate(d.getDate()+n);return dayKey(d)}
function dayDiff(a,b){return Math.round((fromKey(b)-fromKey(a))/864e5)}
function hasFront(r){return !!(r&&r.photos&&r.photos.front)}
function isComplete(r,goal){return !!r&&hasFront(r)&&Number(r.count)>=Number(goal.target)}
function effectiveGoal(state){var c=state.tracks.challenge;
 return (c&&c.start&&c.status!=='none')?c.goal:state.tracks.daily.goal}
function scopeOf(track){return track==='unlimited'?'unlimited':'day'}
function recsFor(state,track){var sc=scopeOf(track);
 return (state.records||[]).filter(function(r){return r.scope===sc&&!r.deletedAt})}
function recFor(state,track,date){var sc=scopeOf(track);
 return (state.records||[]).find(function(r){return r.scope===sc&&r.date===date&&!r.deletedAt})||null}
function doneMap(state,track){var goal=track==='unlimited'?state.tracks.unlimited.goal:effectiveGoal(state);
 var m={};recsFor(state,track).forEach(function(r){if(isComplete(r,goal))m[r.date]=true});return m}
function partMap(state,track){var m={};recsFor(state,track).forEach(function(r){
 if(Number(r.count)>0||hasFront(r))m[r.date]=r});return m}
function computeStreaks(done,today){var cur=0,d=done[today]?today:addDays(today,-1);
 while(done[d]){cur++;d=addDays(d,-1)}
 var keys=Object.keys(done).sort(),best=0,run=0,prev=null;
 keys.forEach(function(k){run=(prev&&dayDiff(prev,k)===1)?run+1:1;if(run>best)best=run;prev=k});
 return{cur:cur,best:best,total:keys.length}}
function challengeInfo(state,today){var c=state.tracks.challenge;
 if(!c||!c.start||c.status==='none')return{status:'none'};
 var m=doneMap(state,'challenge'),achieved=0,brokenAt=null;
 for(var i=0;i<c.days;i++){var d=addDays(c.start,i);if(d>today)break;
  if(m[d])achieved++;else if(d<today&&!brokenAt)brokenAt=d}
 var end=addDays(c.start,c.days-1);
 var status=brokenAt?'broken':(achieved>=c.days?'completed':'active');
 return{status:status,achieved:achieved,brokenAt:brokenAt,end:end,
  daysLeft:Math.max(0,dayDiff(today,end)),todayDone:!!m[today]}}
function richer(a,b){var fa=hasFront(a)?1:0,fb=hasFront(b)?1:0;
 if(fa!==fb)return fa? a:b;
 if(Number(a.count)!==Number(b.count))return Number(a.count)>Number(b.count)?a:b;
 return (a.ts||0)>=(b.ts||0)?a:b}
function migrateState(state){
 if(!state||state.v>=2)return{state:state,migrated:false};
 var out=[],byDay={};
 (state.records||[]).forEach(function(r){
  var scope=r.scope||(r.track==='unlimited'?'unlimited':'day');
  var rec={id:r.id,scope:scope,date:r.date,count:Number(r.count)||0,
   photos:Object.assign({},r.photos||{}),lighting:r.lighting||null,note:r.note||'',ts:r.ts||Date.now()};
  if(scope==='unlimited'){out.push(rec);return}
  var ex=byDay[rec.date];
  if(!ex){byDay[rec.date]=rec;out.push(rec);return}
  var keep=richer(ex,rec),other=keep===ex?rec:ex;
  VIEWS.forEach(function(v){if(!keep.photos[v]&&other.photos[v])keep.photos[v]=other.photos[v]});
  keep.count=Math.max(Number(keep.count)||0,Number(other.count)||0);
  keep.lighting=keep.lighting||other.lighting;keep.note=keep.note||other.note;
  keep.ts=Math.max(keep.ts||0,other.ts||0);
 });
 state.records=out;state.v=2;
 return{state:state,migrated:true};
}
return{VIEWS:VIEWS,dayKey:dayKey,fromKey:fromKey,addDays:addDays,dayDiff:dayDiff,
 hasFront:hasFront,isComplete:isComplete,effectiveGoal:effectiveGoal,scopeOf:scopeOf,
 recsFor:recsFor,recFor:recFor,doneMap:doneMap,partMap:partMap,
 computeStreaks:computeStreaks,challengeInfo:challengeInfo,migrateState:migrateState};
});


