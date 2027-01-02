// Run a separate copy so tests cannot use the manual pilot's inbox, state or ports.
import {mkdirSync,mkdtempSync,readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
mkdirSync('.wrangler/tests',{recursive:true});
const cwd=mkdtempSync('.wrangler/tests/suite-');
for(const dir of ['src','migrations','public']){
  mkdirSync(cwd+'/'+dir);
  for(const file of readdirSync(dir)){
    const path=dir+'/'+file;
    writeFileSync(cwd+'/'+path,readFileSync(path,'utf8').replaceAll('localhost:8795','localhost:8895').replaceAll('127.0.0.1:8796','127.0.0.1:8896'));
  }
}
for(const file of ['package.json','tsconfig.json','index.html','wrangler.jsonc','inbox.mjs','tests.mjs','config.test.mjs']){
  writeFileSync(cwd+'/'+file,readFileSync(file,'utf8').replaceAll('8795','8895').replaceAll('8796','8896')
    .replaceAll("'node_modules/wrangler/bin/wrangler.js'",JSON.stringify(resolve('node_modules/wrangler/bin/wrangler.js'))));
}
for(const args of [['--test','config.test.mjs'],[resolve('node_modules/vite/bin/vite.js'),'build'],['tests.mjs']]){
  execFileSync(process.execPath,args,{cwd,stdio:'inherit'});
}
