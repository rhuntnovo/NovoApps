import {useState,useEffect} from 'preact/hooks';
import './library.css';
import {App} from './App';
import {parseCatalog,type Edition} from './catalog';
const api=import.meta.env.VITE_LEARNING_API,account=import.meta.env.VITE_ACCOUNT_ORIGIN;
type Item={id:string;title:string;state:string;version:string;days:number};
type LibraryData={user:string;courses:Item[]};
type Grant={user:string;item:Item;until:number;cache:string;editions:Edition[]};
const index=()=>caches.open('learner-index');
const key=(id:string)=>'/local-grants/'+id;
const expiry=(c:Item)=>Date.now()+c.days*86400000;
async function grants():Promise<Grant[]>{
 const db=await index(),result:Grant[]=[];
 for(const request of await db.keys()){
  const g=await (await db.match(request))?.json();
  if(g&&await caches.has(g.cache))result.push(g);
 }
 return result;
}
async function forget(g:Grant){
 const db=await index(),path=key(g.item.id);
 if((await (await db.match(path))?.json())?.cache===g.cache)await db.delete(path);
 await caches.delete(g.cache);
}
async function clear(){
 await caches.delete('learner-index');
 for(const k of await caches.keys())if(k.startsWith('learner-package-'))await caches.delete(k);
}
async function get(path:string){
 const response=await fetch(api+path,{credentials:'include',cache:'no-store'});
 if([401,403].includes(response.status)){await clear();throw Error('Sign in and verify your email. / Inicia sesión y verifica tu correo.');}
 if(!response.ok)throw Error('Service unavailable. Try again later.');
 return response;
}
async function refresh(){
 const data:LibraryData=await (await get('/library')).json();
 for(const g of await grants()){
  const item=data.courses.find(i=>i.id===g.item.id&&i.state==='active');
  if(data.user!==g.user||!item)await forget(g);
  else if(item.version===g.item.version)await (await index()).put(key(item.id),Response.json({...g,until:expiry(item)}));
 }
 return data;
}
async function download(item:Item,user:string){
 const bytes=await (await get('/download/'+item.id)).arrayBuffer();
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 if(hash!==item.version)throw Error('Release changed. Refresh courses.');
 const pack=JSON.parse(new TextDecoder().decode(bytes)),editions=parseCatalog(pack);
 const cache='learner-package-'+crypto.randomUUID(),files=await caches.open(cache);
 const old=(await grants()).find(g=>g.item.id===item.id);
 try{
  for(const entry of editions){
   const base=entry.path.slice(0,entry.path.lastIndexOf('/')+1);
   for(const path of [entry.path,...Object.values(entry.media||{}).map(file=>base+file)]){
    const file=pack.files[path];
    if(!file)throw Error('Incomplete download.');
    const raw=Uint8Array.from(atob(file.data),ch=>ch.charCodeAt(0));
    await files.put(path,new Response(raw,{headers:{'Content-Type':file.type}}));
   }
  }
  const current:LibraryData=await (await get('/library')).json();
  const allowed=current.courses.find(i=>i.id===item.id&&i.state==='active'&&i.version===hash);
  if(current.user!==user||!allowed)throw Error('Access changed.');
  await (await index()).put(key(item.id),Response.json({cache,editions,user,item,until:expiry(allowed)}));
 }catch(e){await caches.delete(cache);throw e;}
 if(old)await caches.delete(old.cache);
}
export function Library(){
 const [data,setData]=useState<LibraryData>(),[saved,setSaved]=useState<Grant[]>([]),[selected,select]=useState('');
 const [notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const active=saved.find(g=>g.item.id===selected&&g.until>Date.now());
 useEffect(()=>{
  let alive=true;
  async function local(){
   const available=(await grants()).filter(g=>g.until>Date.now());
   if(alive){setSaved(available);select(id=>available.some(g=>g.item.id===id)?id:'');}
  }
  async function sync(){
   try{
    if(location.hash==='#signed-out'){history.replaceState(null,'','/');await clear();setData(undefined);await local();location.replace(account);return;}
    await local();
    if(navigator.onLine){setData(await refresh());setNotice('');}
   }catch(e){setData(undefined);setNotice(String(e));}
   finally{await local();}
  }
  void sync();
  const timer=setInterval(()=>void sync(),60000);
  window.addEventListener('online',sync);window.addEventListener('focus',sync);
  return()=>{alive=false;clearInterval(timer);window.removeEventListener('online',sync);window.removeEventListener('focus',sync);};
 },[]);
 useEffect(()=>{if(active){const t=setInterval(()=>{if(Date.now()>=active.until)select('');},1000);return()=>clearInterval(t);}},[active?.until]);
 if(active)return <><button style="position:fixed;bottom:6px;left:6px;z-index:90" onClick={()=>select('')}>My Courses / Mis cursos</button><App library={active.editions}/></>;
 return <main class="learner-library">
 <strong>STAGING · Novo Apps Test</strong><h1>My Courses / Mis cursos</h1>
 <a href={account}>Sign in, register or request access / Iniciar sesión o solicitar acceso</a>
 <p role="status">{busy?'Downloading… / Descargando…':notice}</p>
 {saved.map(g=><section key={g.item.id}><h2>{g.item.title}</h2>
 <p>Offline until / Sin conexión hasta {new Date(g.until).toLocaleDateString()}</p>
 <button onClick={async()=>{await navigator.serviceWorker.ready;if(navigator.serviceWorker.controller)select(g.item.id);else location.reload();}}>Open / Abrir</button>
 <button onClick={async()=>{await forget(g);setSaved(saved.filter(s=>s!==g));}}>Remove / Eliminar</button></section>)}
 {data?.courses.map(item=><section key={item.id}><h3>{item.title}</h3>
 {item.state==='active'?<button disabled={busy} onClick={async()=>{
  setBusy(true);try{await download(item,data.user);setNotice('Saved / Guardado');}
  catch(e){setNotice(String(e));}finally{setSaved((await grants()).filter(g=>g.until>Date.now()));setBusy(false);}
 }}>{saved.some(g=>g.item.id===item.id)?'Update / Actualizar':'Download / Descargar'}</button>:<a href={account}>Manage access / Gestionar acceso ({item.state})</a>}</section>)}
 <p>Use a personal device. Downloads remain available offline until expiration. / Usa un dispositivo personal.</p>
 <button onClick={async()=>{await clear();location.reload();}}>Remove All Downloads / Eliminar descargas</button>
 </main>;
}
