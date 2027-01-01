// One small record keeps consent, daily markers and queued observations atomic across tabs.
type Observation={kind:'first_seen';day:string}|{kind:'course_open';day:string;provider:string;course:string};
type State={id:string;lastDay:string;pending:Observation[];attempts:number;retryAt:number;limit?:number};
export const provider='019a0640-0000-7000-8000-000000000001';
const day=(time:number)=>new Date(time).toISOString().slice(0,10);

export function observe(state:State|undefined,enable:boolean,now:number){
 const today=day(now);
 if(!state&&enable)state={id:crypto.randomUUID(),lastDay:'',pending:[{kind:'first_seen',day:today}],attempts:0,retryAt:0};
 if(!state)return;
 state.pending=state.pending.filter(e=>e.day>=day(now-30*86400000)&&e.day<=today);
 if(state.lastDay!==today&&!state.pending.some(e=>e.kind==='course_open'&&e.day===today)){
  state.pending.push({kind:'course_open',day:today,provider,course:'FGMM'});
  state.lastDay=today;
 }
 return state;
}

export function settle(current:State,events:Observation[],status:number,now:number,retrySeconds=0){
 if(status===410)return;
 const rejected=[400,413,422].includes(status);
 if(status===204||rejected){
  // Isolate an invalid record before dropping it. Never discard its valid neighbors.
  if(rejected&&events.length>1)current.limit=Math.ceil(events.length/2);
  else{
   current.pending=current.pending.filter(e=>!events.some(sent=>sent.kind===e.kind&&sent.day===e.day));
   current.limit=20;
  }
  current.attempts=0;current.retryAt=0;
 }else{
  const delay=Math.min(3600,30*2**Math.min(7,current.attempts++));
  current.retryAt=now+1000*Math.max(retrySeconds,delay*(1+Math.random()/4));
 }
 return current;
}

function edit(change:(state?:State)=>State|undefined):Promise<State|undefined>{
 return new Promise((resolve,reject)=>{
  const open=indexedDB.open('novoapps-usage',1);
  open.onupgradeneeded=()=>open.result.createObjectStore('usage');
  open.onerror=()=>reject(open.error);
  open.onsuccess=()=>{
   const db=open.result;
   const tx=db.transaction('usage','readwrite');
   db.close();
   const store=tx.objectStore('usage'),read=store.get('v1');
   let result:State|undefined;
   read.onsuccess=()=>{
    result=change(read.result);
    if(result)store.put(result,'v1');
    else store.delete('v1');
   };
   tx.oncomplete=()=>resolve(result);
   tx.onabort=()=>reject(tx.error);
  };
 });
}

export function usageEndpoint(origin:string|undefined,host:string){
 if(!origin)return;
 if((host==='https://courses.novoapps.org'&&origin==='https://api.novoapps.org')||
    (/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(host)&&/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)))
  return origin+(host.startsWith('http:')?'/api':'/platform')+'/v1/learning/usage';
}

export function usageClient(endpoint:string,show:(enabled:boolean|undefined)=>void){
 let active:AbortController|undefined;
 let stopped=false;
 async function run(choice?:boolean){
  if(stopped)return;
  if(choice===false)active?.abort();
  try{
   const state=await edit(s=>choice===false?undefined:observe(s,choice===true,Date.now()));
   if(stopped)return;
   show(!!state);
   if(!state||active||!navigator.onLine||state.retryAt>Date.now()||!state.pending.length)return;
   const events=state.pending.slice(0,state.limit??20);
   const controller=active=new AbortController();
   const timer=setTimeout(()=>controller.abort(),10000);
   let response:Response|undefined;
   try{
    response=await fetch(endpoint,{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',
     referrerPolicy:'no-referrer',signal:controller.signal,headers:{'Content-Type':'application/json'},
     body:JSON.stringify({version:1,installation:state.id,events})});
   }catch{/* Retry on a future foreground or connectivity event. */}
   finally{clearTimeout(timer);active=undefined;}
   const result=await edit(current=>{
    if(!current||current.id!==state.id)return current;
    return settle(current,events,response?.status??0,Date.now(),Number(response?.headers.get('Retry-After'))||0);
   });
   if(!stopped)show(!!result);
  }catch{if(!stopped)show(undefined);}
 }
 const refresh=()=>{if(document.visibilityState==='visible')void run();};
 window.addEventListener('online',refresh);
 document.addEventListener('visibilitychange',refresh);
 refresh();
 return {run,dispose(){
  stopped=true;active?.abort();
  window.removeEventListener('online',refresh);
  document.removeEventListener('visibilitychange',refresh);
 }};
}
