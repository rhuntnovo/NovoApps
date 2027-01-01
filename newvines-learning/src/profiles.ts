export type Profile={id:string;name:string};
type Change={kind:'add';name:string}|{kind:'rename';id:string;name:string}|{kind:'remove';id:string};

// UUIDv7: 48 bits of Unix milliseconds, version and variant, 74 random bits.
export function learnerId(now=Date.now()){
 const bytes=crypto.getRandomValues(new Uint8Array(16));
 for(let i=5;i>=0;i--){bytes[i]=now%256;now=Math.floor(now/256);}
 bytes[6]=0x70|(bytes[6]&15);
 bytes[8]=0x80|(bytes[8]&63);
 const hex=Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
 return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
}

export function changeProfiles(list:Profile[],change:Change){
 const current=change.kind==='add'?undefined:list.find(p=>p.id===change.id);
 if(change.kind!=='add'&&!current)throw Error('missing');
 if(change.kind==='remove')return list.filter(p=>p.id!==change.id);
 const name=change.name.normalize('NFC').trim().replace(/\s+/gu,' ');
 if(!name||Array.from(name).length>32||/[\p{Cc}\p{Cf}]/u.test(name))throw Error('invalid');
 const key=name.toLowerCase();
 if(['guest','invitado'].includes(key)||list.some(p=>p!==current&&p.name.toLowerCase()===key))throw Error('duplicate');
 if(current)return list.map(p=>p===current?{...p,name}:p);
 return [...list,{id:learnerId(),name}];
}

export function openLearning(){
 const open=indexedDB.open('novoapps-learning',2);
 open.onupgradeneeded=event=>{
  if(event.oldVersion<1)open.result.createObjectStore('profiles',{keyPath:'id'});
  if(event.oldVersion<2)open.result.createObjectStore('progress',{keyPath:['profile','scope']});
 };
 return open;
}

// Read and change the roster in one transaction so concurrent tabs cannot overwrite each other.
export function profiles(change?:Change):Promise<Profile[]>{
 return new Promise((resolve,reject)=>{
  const open=openLearning();
  open.onerror=()=>reject(open.error);
  open.onsuccess=()=>{
   const db=open.result;
   try{
    const tx=db.transaction(change?.kind==='remove'?['profiles','progress']:['profiles'],change?'readwrite':'readonly');
    const store=tx.objectStore('profiles');
    const read=store.getAll();
    let result:Profile[];
    tx.onabort=()=>reject(tx.error);
    tx.oncomplete=()=>resolve(result);
    read.onsuccess=()=>{
     try{
      const list:Profile[]=read.result;
      result=change?changeProfiles(list,change):list;
      if(change?.kind==='remove'){
       store.delete(change.id);
       tx.objectStore('progress').delete(IDBKeyRange.bound([change.id],[change.id,[]]));
      }
      if(change?.kind==='add')store.add(result[result.length-1]);
      if(change?.kind==='rename')store.put(result.find(p=>p.id===change.id)!);
     }catch(error){reject(error);tx.abort();}
    };
   }catch(error){reject(error);}
   finally{db.close();}
  };
 });
}
