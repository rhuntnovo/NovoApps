import type {Edition} from './catalog';
import {openLearning} from './profiles';
import {progressKey,changeProgress,type Change,type Progress} from './progress';
import {appUpdates} from './pwa/updates';

function transaction(profile:string,edition:Edition,change?:Change):Promise<Progress>{
 return new Promise((resolve,reject)=>{
  const open=openLearning();
  open.onerror=()=>reject(open.error);
  open.onsuccess=()=>{
   const db=open.result;
   try{
    // Read ownership and merge the current row under one lock, including across tabs.
    const tx=db.transaction(['profiles','progress'],change?'readwrite':'readonly');
    const owner=tx.objectStore('profiles').getKey(profile);
    const store=tx.objectStore('progress');
    const key=progressKey(profile,edition);
    const read=store.get(key);
    let result:Progress;
    tx.onabort=()=>reject(tx.error);
    tx.oncomplete=()=>resolve(result);
    read.onsuccess=()=>{
     if(!owner.result){tx.abort();return;}
     result=read.result??{profile,scope:key[1],completed:[],positions:{}};
     if(change){
      result=changeProgress(result,edition,change);
      store.put(result);
     }
    };
   }catch(error){reject(error);}
   finally{db.close();}
  };
 });
}

// Finish earlier saves before loading another edition or returning to a profile.
let tail=Promise.resolve();
export function progress(profile:string,edition:Edition,change?:Change){
 const result=tail.then(()=>transaction(profile,edition,change));
 tail=result.then(()=>{},()=>{});
 if(change){
  const unregister=appUpdates.beforeUpdate(async()=>{await result;});
  void result.then(unregister,unregister);
 }
 return result;
}
