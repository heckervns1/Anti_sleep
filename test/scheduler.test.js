const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Scheduler,validateSettings}=require('../src/scheduler');
const target={id:'example.app',name:'Example',seconds:600,enabled:true};
test('validates timing, identities, and duplicate targets',()=>{
  for(const seconds of [0,9,86401,NaN,2.5,'600']) assert.throws(()=>validateSettings({targets:[{...target,seconds}]}));
  assert.throws(()=>validateSettings({targets:[target,target]}));
  assert.equal(validateSettings({targets:[target]}).targets[0].seconds,600);
});
test('independent intervals, disabled jobs, and no early pulse',async()=>{
  let now=0;const calls=[];
  const s=new Scheduler({pulse:async id=>{calls.push(id);return {sent:true};},onResult:()=>{},now:()=>now});
  s.start([target,{...target,id:'second',seconds:1200},{...target,id:'off',enabled:false}]);
  now=599999;await s.tick();assert.deepEqual(calls,[]);
  now=600000;await s.tick();assert.deepEqual(calls,['example.app']);
  now=1200000;await s.tick();assert.deepEqual(calls,['example.app','example.app','second']);
});
test('no overlapping helpers, no catch-up burst, ignores result after stop',async()=>{
  let now=0,finish,count=0,results=0;
  const s=new Scheduler({pulse:()=>{count++;return new Promise(r=>finish=r);},onResult:()=>results++,now:()=>now});
  s.start([target]);now=3600000;const pending=s.tick();await s.tick();assert.equal(count,1);
  s.stop();finish({sent:true});await pending;assert.equal(results,0);
  await s.tick();assert.equal(count,1);
});
test('resume defers all targets and errors do not block other targets',async()=>{
  let now=0;const results=[];
  const s=new Scheduler({pulse:async id=>{if(id==='example.app') throw new Error('permission');return {sent:true};},onResult:(j,r)=>results.push(r),now:()=>now});
  s.start([target,{...target,id:'other'}]);now=9000000;s.defer();await s.tick();assert.equal(results.length,0);
  now+=600000;await s.tick();assert.equal(results.length,2);assert.equal(results[0].error,'permission');assert.equal(results[1].sent,true);
});
test('restarting while helper is pending discards old results',async()=>{
  let now=0,finish;const results=[];
  const s=new Scheduler({pulse:()=>new Promise(r=>finish=r),onResult:(j,r)=>results.push(r),now:()=>now});
  s.start([target]);now=600000;const pending=s.tick();s.start([{...target,id:'new'}]);finish({sent:true});await pending;
  assert.equal(results.length,0);assert.equal(s.jobs[0].id,'new');assert.equal(s.jobs[0].nextAt,1200000);
});
