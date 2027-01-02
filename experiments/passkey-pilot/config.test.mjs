import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './src/worker.ts';
import {removeSQL} from './src/manage.ts';
import {consume,registration} from './src/enroll.ts';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';

test('enrollment requires the issued browser and handle pair exactly once before expiry',async()=>{
  const sql=new DatabaseSync(':memory:');
  try{
    for(const file of ['0001_auth','0002_pilot','0003_enrollment']){
      sql.exec(readFileSync('migrations/'+file+'.sql','utf8'));
    }
    const db={prepare:text=>({bind:(...args)=>({first:async()=>sql.prepare(text).get(...args)})})};
    sql.prepare("INSERT INTO enrollment VALUES ('test','new','Sol','es','',?,0)").run(Date.now()+60000);
    assert.equal(await consume(db,'test','new'),undefined);
    const options=registration(db,'test');
    assert.equal((await options.resolveUser()).id,'new');
    await assert.rejects(options.resolveUser());
    assert.equal(await consume(db,'other','new'),undefined);
    assert.equal(await consume(db,'test','other'),undefined);
    const claims=await Promise.all([consume(db,'test','new'),consume(db,'test','new')]);
    assert.equal(claims.filter(Boolean).length,1);
    sql.exec("INSERT INTO enrollment VALUES ('expired','new','Sol','es','',0,1)");
    assert.equal(await consume(db,'expired','new'),undefined);
  }finally{sql.close()}
});

const base='http://localhost:8795';
test('competing removals leave the verified key and cannot affect another owner',()=>{
  for(const pair of [['a','b'],['b','a']]){
    const db=new DatabaseSync(':memory:');
    try{
      db.exec(`CREATE TABLE session(id TEXT,userId TEXT);
        CREATE TABLE passkey(id TEXT,userId TEXT);
        INSERT INTO session VALUES ('s','owner');
        INSERT INTO passkey VALUES ('a','owner'),('b','owner'),('c','other');`);
      const remove=db.prepare(removeSQL);
      const attempt=(target,proof,sid='s')=>remove.run({'?1':'owner','?2':target,'?3':proof,'?4':sid}).changes;
      const [a,b]=pair;
      assert.equal(attempt('c',a),0);
      assert.equal(attempt(a,'c'),0);
      assert.equal(attempt(a,b,'expired'),0);
      assert.equal(attempt(a,b),1);
      assert.equal(attempt(b,a),0);
      assert.equal(attempt(b,b),0);
      assert.equal(db.prepare('SELECT count(*) AS n FROM passkey').get().n,2);
    }finally{db.close()}
  }
});
const fixture={BASE_URL:base,RP_ID:'localhost',AUTH_DB:{},
  BETTER_AUTH_SECRET:'synthetic-only'.repeat(4),INBOX_KEY:'fixture'};
for(const field of Object.keys(fixture)){
  test('missing '+field+' fails closed',async()=>{
    const response=await worker.fetch(new Request(base+'/api/me'),{...fixture,[field]:undefined});
    assert.equal(response.status,503);
    assert.equal(response.headers.get('cache-control'),'no-store');
  });
}
test('incorrect RP ID or origin is refused',async()=>{
  const request=new Request(base+'/api/me');
  for(const bad of [{RP_ID:'example.invalid'},{BASE_URL:'http://localhost:8796'}]){
    assert.equal((await worker.fetch(request,{...fixture,...bad})).status,503);
  }
  const cross=new Request(base+'/api/auth/sign-out',{method:'POST',
    headers:{origin:'http://localhost:8796','sec-fetch-site':'same-site'}});
  assert.equal((await worker.fetch(cross,fixture)).status,403);
});
