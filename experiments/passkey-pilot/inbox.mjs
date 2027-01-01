import {createServer} from 'node:http';
import {randomBytes} from 'node:crypto';
import {mkdirSync, writeFileSync, readFileSync, unlinkSync} from 'node:fs';
const random = () => randomBytes(32).toString('hex');
mkdirSync('.pilot-inbox',{recursive:true});
const key=random();
const server=createServer((req,res)=>{
  if(req.method!=='POST'||req.headers.authorization!=='Bearer '+key||
     !/^\/(alice|bob)$/.test(req.url)||Number(req.headers['content-length'])!==6){
    res.writeHead(403).end();return;
  }
  let code='';
  req.on('data',chunk=>code+=chunk);
  req.on('end',()=>{
    if(!/^\d{6}$/.test(code)){res.writeHead(400).end();return}
    const path='.pilot-inbox'+req.url+'.txt';
    writeFileSync(path,code,{mode:0o600});
    setTimeout(()=>{try{if(readFileSync(path,'utf8')===code)unlinkSync(path)}catch{}},120000).unref();
    res.writeHead(204).end();
  });
});
export const ready=new Promise(resolve=>server.listen(8796,'127.0.0.1',()=>{
  writeFileSync('.dev.vars','BETTER_AUTH_SECRET='+random()+'\nINBOX_KEY='+key+'\n',{flag:'wx',mode:0o600});
  console.log('Local inbox ready');resolve();
}));
export function stop(){
  unlinkSync('.dev.vars');
  for(const user of ['alice','bob']){
    try{unlinkSync('.pilot-inbox/'+user+'.txt')}catch(e){if(e.code!=='ENOENT')throw e}
  }
  server.close();
}
process.on('SIGINT',stop);
process.on('SIGTERM',stop);
