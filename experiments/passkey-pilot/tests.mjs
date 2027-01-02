import {unstable_dev} from 'wrangler';
import {chromium} from 'playwright-core';
import {execFileSync} from 'node:child_process';
import {readFileSync,mkdtempSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {ready,stop} from './inbox.mjs';
await ready;
let worker,browser;
try{
  mkdirSync('.wrangler/tests',{recursive:true});
  const persistTo=mkdtempSync('.wrangler/tests/run-');
  // Only the newly created synthetic test database is ever selected here.
  function endTestSession(sql){
    execFileSync(process.execPath,['node_modules/wrangler/bin/wrangler.js','d1','execute',
      'AUTH_DB','--local','--persist-to',persistTo,'--command',sql],{stdio:'ignore'});
  }
  execFileSync(process.execPath,['node_modules/wrangler/bin/wrangler.js','d1','migrations','apply',
    'AUTH_DB','--local','--persist-to',persistTo],{stdio:'ignore'});
  worker=await unstable_dev('src/worker.ts',{persistTo,ip:'127.0.0.1',port:8795,local:true,logLevel:'error',
    experimental:{disableExperimentalWarning:true}});
  browser=await chromium.launch({channel:'msedge',headless:true});
  for(const name of ['alice','bob','new1','new2']){
    const ctx=await browser.newContext({viewport:{width:360,height:740}});
    if(name==='bob')endTestSession('DELETE FROM rateLimit');
    const p=await ctx.newPage();
    p.setDefaultTimeout(5500);
    console.log('Testing',name);
    p.on('pageerror',e=>console.log(e.name));
    const cd=await ctx.newCDPSession(p);
    await cd.send('WebAuthn.enable');
    const {authenticatorId}=await cd.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:'internal',
      hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true}});
    await p.goto('http://localhost:8795');
    const click=text=>p.getByRole('button',{name:text,exact:true}).click();
    const expect=text=>p.getByText(text,{exact:true}).waitFor();
    const status=path=>p.evaluate(async path=>(await fetch(path)).status,path);
    async function expectUnverifiedDenial(button,endpoint){
      await cd.send('WebAuthn.setResponseOverrideBits',{authenticatorId,isBadUV:true});
      const result=p.waitForResponse(r=>r.url().endsWith('/passkey/'+endpoint));
      await click(button);
      const code=(await result).status();
      assert.ok(code>=400 && code<500 && code!==429);
      await expect('Could not finish. Check the local inbox or try again.');
      await cd.send('WebAuthn.setResponseOverrideBits',{authenticatorId,isBadUV:false});
    }
    assert.equal(await status('/api/auth/passkey/list-user-passkeys'),404);
    assert.equal(await status('/api/auth/passkey/generate-register-options'),401);
    assert.equal(await status('/api/auth/sign-up/email'),404);
    assert.equal(await p.evaluate(async()=> (await fetch('/api/auth/email-otp/send-verification-otp',{
      method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({email:'other@example.invalid',type:'sign-in'})
    })).status),403);
    if(name.startsWith('new')){
      const spanish=name==='new2';
      if(spanish)await click('Español');
      await p.locator('[name=country]').selectOption('NI');
      await p.locator('[name=nickname]').fill('Sol');
      await click(spanish?'Crear cuenta con llave de acceso':'Create Account With Passkey');
      await expect(spanish?'Cuenta creada':'Account created');
      if(spanish){
        await click('Administrar llaves');
        await expect('Tus llaves');
        assert.ok(await p.getByRole('button',{name:'Eliminar'}).isDisabled());
        assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        await click('Ocultar llaves');
      }
      if(spanish)await click('English');
      await expect('Practice record for Sol');
      await click('Sign Out');
      await expect('Signed out');
      await click('Sign In With Passkey');
      await expect('Signed in');
      await expect('Practice record for Sol');
      await click('Sign Out');
      await expect('Signed out');
      assert.equal(await status('/api/new/passkey/generate-register-options'),403);
      if(spanish){
        for(let i=0;i<2;i++)assert.equal(await status('/api/auth/passkey/generate-authenticate-options'),200);
        assert.equal(await status('/api/auth/passkey/generate-authenticate-options'),429);
      }
      await ctx.close();
      continue;
    }
    await p.waitForSelector('fieldset:enabled');
    await p.locator('summary').click();
    await p.locator('details select').selectOption(name+'@example.invalid');
    await click('Send Local Code');
    await expect('Check .pilot-inbox for your two-minute code.');
    await p.locator('details input').fill(readFileSync('.pilot-inbox/'+name+'.txt','utf8'));
    await click('Verify Code');
    await expect('Practice record for '+name);
    if(name==='alice'){
      await expectUnverifiedDenial('Add Passkey','verify-registration');
      await cd.send('WebAuthn.clearCredentials',{authenticatorId});
    }
    await click('Add Passkey');
    await expect('Passkey saved');
    await click('Sign Out');
    await expect('Signed out');
    assert.equal(await p.evaluate(async()=> (await fetch('/api/me')).status),401);
    if(name==='alice'){
      await expectUnverifiedDenial('Sign In With Passkey','verify-authentication');
      assert.equal(await status('/api/me'),401);
    }
    await click('Sign In With Passkey');
    await expect('Signed in');
    await expect('Practice record for '+name);
    await p.reload();
    await expect('Practice record for '+name);
    assert.equal(await p.evaluate(async()=> (await fetch('/api/me')).headers.get('cache-control')),'no-store');
    if(name==='alice'){
      p.on('dialog',dialog=>dialog.accept());
      assert.equal(await status('/api/auth/passkey/generate-register-options'),403);
      const management=body=>p.evaluate(async data=>(await fetch('/api/manage',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)
      })).status,body);
      assert.equal(await management({action:'list'}),200);
      endTestSession('UPDATE management SET expires=0');
      assert.equal(await management({action:'finish',response:{id:'expired-fixture'}}),403);
      assert.equal(await management({action:'list'}),200);
      await ctx.setOffline(true);
      await click('Manage Passkeys');
      await p.getByText(/Could not confirm/).waitFor();
      await ctx.setOffline(false);
      await p.reload();
      await click('Manage Passkeys');
      await expect('Your passkeys');
      assert.equal(await management({action:'finish'}),403);
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      assert.ok(await p.getByRole('button',{name:'Remove'}).isDisabled());
      await p.getByLabel('Rename').fill('First');
      await click('Rename');
      await expect('First');
      console.log('List and rename passed');
      const second=await browser.newPage();
      second.setDefaultTimeout(5000);
      await second.goto('http://localhost:8795');
      await second.waitForSelector('fieldset:enabled');
      await second.locator('summary').click();
      await second.getByText('Send Local Code').click();
      await second.getByText('Check .pilot-inbox for your two-minute code.').waitFor();
      await second.locator('details input').fill(readFileSync('.pilot-inbox/alice.txt','utf8'));
      await second.getByText('Verify Code').click();
      await second.getByText('Practice record for alice').waitFor();
      await p.bringToFront();
      if(!await p.getByText('Your passkeys').isVisible())await click('Manage Passkeys');
      await click('Sign Out Other Sessions');
      await expect('Other sessions signed out.');
      assert.equal(await second.evaluate(async()=> (await fetch('/api/me')).status),401);
      await second.close();
      console.log('Other session revoked');
      let switchKey=true;
      await p.route('**/api/manage',async route=>{
        if(switchKey&&route.request().postDataJSON().action==='finish'){
          switchKey=false;
          await cd.send('WebAuthn.removeVirtualAuthenticator',{authenticatorId});
          await cd.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:'internal',
            hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true}});
        }
        await route.continue();
      });
      await p.getByLabel('Add Passkey').fill('Backup');
      await click('Add Passkey');
      await expect('Backup');
      console.log('Second passkey registered');
      await p.locator('section').filter({hasText:'First'}).getByText('Remove').click();
      await p.getByText('First',{exact:true}).waitFor({state:'detached'});
      await expect('Backup');
      assert.ok(await p.getByRole('button',{name:'Remove'}).isDisabled());
      await click('Sign Out');
      await expect('Signed out');
      await click('Sign In With Passkey');
      await expect('Signed in');
      await expect('Practice record for alice');
      console.log('Retained passkey signed in');
    }
    endTestSession(name==='alice' ? "UPDATE session SET expiresAt='2000-01-01T00:00:00.000Z'" : 'DELETE FROM session');
    assert.equal(await status('/api/me'),401);
    await p.reload();
    await expect('Sign In With Passkey');
    await ctx.close();
  }
  const totals=JSON.parse(execFileSync(process.execPath,['node_modules/wrangler/bin/wrangler.js','d1','execute',
    'AUTH_DB','--local','--persist-to',persistTo,'--json','--command',
    "SELECT count(DISTINCT owner) AS owners, (SELECT total FROM pilot_counts WHERE event='enroll_ok') AS enrolled, (SELECT total FROM pilot_counts WHERE event='country_NI') AS ni FROM pilot_note WHERE label='Practice record for Sol'"],
    {encoding:'utf8'}));
  assert.deepEqual(totals[0].results[0],{owners:2,enrolled:2,ni:2});
  console.log('Four account flows and aggregate counts passed');
} catch(e){console.error(e.name,e.code||'',e.stack.split('\n').find(line=>line.includes('tests.mjs')));process.exitCode=1}
finally{await browser?.close();await worker?.stop();stop()}
