import test from 'node:test';
import assert from 'node:assert/strict';
import {observe,settle,usageEndpoint} from '../src/usage.ts';
const now=Date.UTC(2027,0,1),day=86400000;

test('default off, one installation and daily course across repeated renders',()=>{
 assert.equal(observe(undefined,false,now),undefined);
 const s=observe(undefined,true,now);
 const id=s.id;
 observe(s,false,now+100);
 assert.equal(s.pending.length,2);
 const sent=s.pending.slice();
 observe(s,false,now+day);
 settle(s,sent,204,now+day);
 assert.equal(s.id,id);
 assert.deepEqual(s.pending.map(e=>e.day),['2027-01-02']);
 observe(s,false,now+day);
 assert.equal(s.pending.length,1);
 for(let i=2;i<70;i++)observe(s,false,now+i*day);
 assert.equal(s.pending.length,31);
});
test('temporary failures keep data, retry-after is respected and disabled clears consent',()=>{
 const s=observe(undefined,true,now);
 const events=s.pending.slice();
 for(const status of [0,429,503]){
  settle(s,events,status,now,120);
  assert.ok(s.retryAt>=now+120000);
  assert.deepEqual(s.pending,events);
 }
 assert.equal(settle(s,events,410,now),undefined);
});
test('invalid batches split before isolating a rejected observation',()=>{
 const s=observe(undefined,true,now);
 settle(s,s.pending,422,now);
 assert.equal(s.limit,1);
 assert.equal(s.pending.length,2);
 settle(s,s.pending.slice(0,1),422,now);
 assert.equal(s.pending[0].kind,'course_open');
});
test('reporting origin is independent from learner access and isolated per environment',()=>{
 const host='https://courses.novoapps.org',api='https://api.novoapps.org';
 assert.equal(usageEndpoint(undefined,host),undefined);
 assert.equal(usageEndpoint(api,host),api+'/platform/v1/learning/usage');
 assert.equal(usageEndpoint(api,'https://courses-test.novoapps.org'),undefined);
 assert.equal(usageEndpoint('https://example.org',host),undefined);
 assert.equal(usageEndpoint(api,'http://localhost:5173'),undefined);
});
