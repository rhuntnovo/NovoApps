import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs';
import {resolve,dirname,extname} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const api='https://api-test.novoapps.org',app='https://app-test.novoapps.org',cms='https://cms-test.novoapps.org';
function run(cwd,args,vars={}){
 execFileSync(process.execPath,args,{cwd,env:{...process.env,...vars},stdio:'inherit'});
}
const out='.wrangler/staging';
function build(dir,vars,target=out){
 run(dir,[resolve(dir==='newvines-learning'?dir:'.','node_modules/vite/bin/vite.js'),'build','--outDir',target,'--emptyOutDir'],vars);
}
build('apps/cms-web',{VITE_API_BASE_URL:api+'/cms',VITE_PLATFORM_ORIGIN:app,VITE_PREVIEW_ORIGIN:cms+'/preview/'});
build('apps/cms-preview',{VITE_CMS_ORIGIN:cms,CMS_PREVIEW_BASE:'/preview/',PRIVATE_PREVIEW:'true'},'../cms-web/'+out+'/preview');
build('apps/platform-web',{VITE_API_BASE_URL:api+'/platform',VITE_CMS_ORIGIN:cms});
const learner='newvines-learning',vars={VITE_LEARNING_API:api+'/platform/v1/learning',VITE_ACCOUNT_ORIGIN:app};
run(learner,['scripts/validate-delivery.mjs']);
build(learner,vars);
run(learner,['scripts/build-service-worker.mjs'],vars);
for(const root of [learner,'apps/cms-web','apps/platform-web']){
 for(const path of readdirSync(resolve(root,out),{recursive:true})){
  assert(!/(^|[\\/])(audio|courses|delivery|illustrations)([\\/]|$)|\.opus$/.test(path),'Unexpected curriculum in '+path);
 }
}
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=path=>readFileSync(resolve(learner,'public','.'+path));
const catalog=JSON.parse(read('/courses/catalog.json'));
const files={},types={'.json':'application/json','.webp':'image/webp','.opus':'audio/ogg','.png':'image/png'};
const provider='019a0640-0000-7000-8000-000000000001',course='01a15c09-1e35-726f-a49c-b0411bdbf53c';
for(const entry of catalog.editions){
 assert(entry.providerId===provider&&entry.courseId==='FGMM'&&entry.moduleId==='FGMM-M01'&&entry.path.startsWith('/delivery/new-vines/FGMM-'+course+'/'));
 delete entry.publicationUrl;
 const folder=dirname(entry.path).replaceAll('\\','/')+'/';
 const manifest=JSON.parse(read(folder+'manifest.json'));
 for(const path of [entry.path,...Object.values(entry.media).map(name=>folder+name)]){
  const bytes=read(path),type=types[extname(path)];
  assert(type&&manifest.files.some(f=>folder+f.path===path&&f.sha256===hash(bytes)));
  files[path]={type,data:bytes.toString('base64')};
 }
}
const payload=JSON.stringify({...catalog,files}),digest=hash(payload);
const dir='services/api-worker/.wrangler/learner-release';
mkdirSync(dir,{recursive:true});
writeFileSync(dir+'/'+digest+'.json',payload);
writeFileSync(dir+'/install.sql',`INSERT INTO learner_course(id,provider_id,course_id,title,release_hash)
 VALUES('${course}','${provider}','${course}','New Vines · Foundations of Godly Money Management · Module 1','${digest}')
 ON CONFLICT(provider_id,course_id) DO UPDATE SET release_hash=excluded.release_hash;`);
console.log('Private staging package',digest,Object.keys(files).length,'files');
