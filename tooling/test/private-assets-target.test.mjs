import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {privateAssetsTarget} from '../private-assets-target.mjs';
const config=bucket=>({r2_buckets:[{binding:'DRAFT_MEDIA',bucket_name:bucket}]});
test('remote imports cannot overwrite production while verification and local emulation remain available',()=>{
 assert.throws(()=>privateAssetsTarget(config('novoapps-drafts'),{remote:true,verify:false}),/read-only/);
 assert.equal(privateAssetsTarget(config('novoapps-drafts'),{remote:true,verify:true}),'novoapps-drafts');
 assert.equal(privateAssetsTarget(config('novoapps-drafts'),{remote:false,verify:false}),'novoapps-drafts');
 assert.equal(privateAssetsTarget(config('novoapps-drafts-staging'),{remote:true,verify:false}),'novoapps-drafts-staging');
 assert.throws(()=>privateAssetsTarget(config('novoapps-content'),{remote:true}),/Unapproved/);
 assert.throws(()=>privateAssetsTarget({r2_buckets:[]},{remote:true}),/exactly one/);
});
test('staging config is isolated and production/local emulator names are preserved',async()=>{
 const config=JSON.parse(await readFile(new URL('../../services/api-worker/wrangler.jsonc',import.meta.url)));
 const production=JSON.parse(await readFile(new URL('../../services/api-worker/wrangler.production.jsonc',import.meta.url)));
 assert.equal(privateAssetsTarget(config.env.staging,{remote:true}),'novoapps-drafts-staging');
 assert.equal(privateAssetsTarget(config.env.storage,{remote:false}),'novoapps-drafts');
 assert.equal(privateAssetsTarget(production,{remote:true,verify:true}),'novoapps-drafts');
});
