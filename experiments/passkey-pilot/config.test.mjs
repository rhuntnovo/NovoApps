import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './src/worker.ts';

const base='http://localhost:8795';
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
