// Build the public app with VITE_USAGE_ORIGIN=http://127.0.0.1:8787 first.
import {chromium} from '../services/api-worker/.wrangler/browser-check/node_modules/playwright-core/index.mjs';
import {preview} from '../newvines-learning/node_modules/vite/dist/node/index.js';
import assert from 'node:assert/strict';
const origin='http://127.0.0.1:4190';
const browser=await chromium.launch({channel:'msedge',headless:true});
let server;
try{
 server=await preview({root:'newvines-learning',configFile:false,preview:{host:'127.0.0.1',port:4190,strictPort:true}});
 const ctx=await browser.newContext({viewport:{width:360,height:740}});
 const sent=[];
 await ctx.route('http://127.0.0.1:8787/**',async route=>{
  const request=route.request();
  assert.equal(request.url(),'http://127.0.0.1:8787/api/v1/learning/usage');
  assert.equal(request.headers().cookie,undefined);
  assert.equal(request.headers().referer,undefined);
  if(request.method()==='POST')sent.push(request.postDataJSON());
  await route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST','Access-Control-Allow-Headers':'Content-Type'}});
 });
 const page=await ctx.newPage();
 page.setDefaultTimeout(8000);
 const settings=page.locator('.usage-toggle');
 const box=page.locator('.usage-dialog input');
 await page.addInitScript(()=>{window.readQueue=()=>new Promise((resolve,reject)=>{
  const open=indexedDB.open('novoapps-usage');
  open.onerror=()=>reject(open.error);
  open.onsuccess=()=>{
   const db=open.result;
   const req=db.transaction('usage').objectStore('usage').get('v1');
   req.onsuccess=()=>resolve(req.result);
   db.close();
  };
 });});
 await page.goto(origin);
 await settings.click();
 await page.waitForFunction(()=>!document.querySelector('.usage-dialog input').disabled);
 assert.equal(await box.isChecked(),false);
 assert.equal(await page.evaluate(()=>window.readQueue()),undefined);
 assert.equal(sent.length,0);
 await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
 await ctx.setOffline(true);
 await box.check();
 await page.waitForFunction(async ()=>(await window.readQueue())?.pending.length===2);
 await page.reload();
 await settings.click();
 assert.equal(sent.length,0);
 await ctx.setOffline(false);
 await page.waitForFunction(async ()=>(await window.readQueue())?.pending.length===0);
 assert.equal(sent.length,1);
 assert.deepEqual(sent[0].events.map(e=>e.kind),['first_seen','course_open']);
 await box.uncheck();
 await page.waitForFunction(async ()=>!(await window.readQueue()));
 await page.reload();
 await settings.click();
 assert.equal(await box.isChecked(),false);
 assert.equal(sent.length,1);
 console.log('Edge: default off, offline opt-in, cached reload, reconnect, acknowledgement and opt-out passed');
}finally{
 await browser.close();
 server?.httpServer.close();
}
