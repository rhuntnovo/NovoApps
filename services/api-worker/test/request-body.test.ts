import test from 'node:test';
import assert from 'node:assert/strict';
import {boundedText,boundedJson} from '../src/request-body';
import {app} from '../src/index';

function streamed(chunks:string[],length?:string){
 let pulls=0,cancelled=false;const encoder=new TextEncoder();
 const stream=new ReadableStream({pull(controller){pulls++;const next=chunks.shift();if(next===undefined)controller.close();else controller.enqueue(encoder.encode(next));},cancel(){cancelled=true;}},{highWaterMark:0});
 const request=new Request('http://localhost/',{method:'POST',body:stream,duplex:'half',headers:length?{'Content-Length':length}:{}} as RequestInit);
 return {request,pulls:()=>pulls,cancelled:()=>cancelled};
}
test('declared oversize is rejected before pulling or parsing the stream',async()=>{
 const input=streamed(['not JSON'],'8193');
 await assert.rejects(boundedJson(input.request,8192),{status:413});assert.equal(input.pulls(),0);
});
test('missing and understated lengths stop at the byte limit and cancel unread data',async()=>{
 for(const length of [undefined,'1']){const input=streamed(['1234','5678','9','unread'],length);
  await assert.rejects(boundedText(input.request,8),{status:413});assert.equal(input.pulls(),3);assert.equal(input.cancelled(),true);
 }
});
test('UTF-8 bytes, chunk boundaries, shared reads and smaller subsequent limits are enforced',async()=>{
 const input=streamed(['{"value":"','é','"}']);
 assert.deepEqual(await boundedJson(input.request,100),{value:'é'});
 assert.deepEqual(await boundedJson(input.request,100),{value:'é'});
 await assert.rejects(boundedText(input.request,13),{status:413});
 const encoder=new TextEncoder(),bytes=encoder.encode('é');
 const request=new Request('http://localhost/',{method:'POST',duplex:'half',body:new ReadableStream({start(c){c.enqueue(bytes.slice(0,1));c.enqueue(bytes.slice(1));c.close();}})} as RequestInit);
 assert.equal(await boundedText(request,2),'é');
});
test('malformed JSON stays a 400 and oversized unauthenticated account input is a 413',async()=>{
 await assert.rejects(boundedJson(new Request('http://localhost/',{method:'POST',body:'{'}),100),{status:400});
 const db={prepare(){return {bind(){return this;},async first(){return {count:1};},async run(){return {meta:{changes:1}};}};}};
 const env={LOCAL_AUTHORING:'true',AUTH_REQUIRED:'true',CONTENT_DB:db,CONTROL_DB:db,BETTER_AUTH_SECRET:'disposable-test-secret-0000000000000000',AUTH_ORIGIN:'http://127.0.0.1:8787',CMS_ORIGIN:'http://127.0.0.1:5174',PLATFORM_ORIGIN:'http://127.0.0.1:5176',CMS_MEDIA_SECRET:'disposable-test-bridge-0000000000000000'} as any;
 for(const path of ['/api/auth/sign-in/email','/api/v1/account/send-verification']){
  const response=await app.fetch(new Request(env.AUTH_ORIGIN+path,{method:'POST',headers:{Origin:env.PLATFORM_ORIGIN,'Content-Type':'application/json'},body:JSON.stringify({email:'disposable@example.test',padding:'x'.repeat(9000)})}),env);
  assert.equal(response.status,413);
 }
});
