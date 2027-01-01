import {useEffect,useRef,useState} from 'preact/hooks';
import {profiles,type Profile} from './profiles';
import {appUpdates} from './pwa/updates';

export function ProfilePicker({es,active,select}:{es:boolean;active:Profile|null;select:(p:Profile|null)=>void}){
 const dialog=useRef<HTMLDialogElement>(null);
 const [list,setList]=useState<Profile[]>([]);
 const [edit,setEdit]=useState<Profile|null>(null);
 const [remove,setRemove]=useState<Profile|null>(null);
 const [name,setName]=useState('');
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const guest=es?'Invitado':'Guest';
 const title=es?'Perfiles en este dispositivo':'Profiles on this device';
 const cancel=es?'Cancelar':'Cancel';
 const label=es?'Apodo':'Nickname';
 const unavailable=es?'No se pudo acceder a los perfiles. Puedes continuar como invitado.':'Cannot access profiles. You can still study as a guest.';
 function reset(){
  setEdit(null);setRemove(null);setName('');setError('');
 }
 const revision=useRef(0);
 async function refresh(){
  const request=++revision.current;
  try{
   const rows=await profiles();
   if(request!==revision.current)return;
   setList(rows);
   if(active){
    const updated=rows.find(p=>p.id===active.id);
    if(updated?.name!==active.name)select(updated??null);
   }
  }catch{setError(unavailable);}
 }
 useEffect(()=>{
  const check=()=>{if((active||dialog.current?.open)&&document.visibilityState==='visible')void refresh();};
  document.addEventListener('visibilitychange',check);
  window.addEventListener('focus',check);
  return ()=>{
   revision.current++;
   document.removeEventListener('visibilitychange',check);
   window.removeEventListener('focus',check);
  };
 },[active]);
 function choose(p:Profile|null){
  revision.current++;
  select(p);dialog.current?.close();
 }
 async function save(){
  if(busy)return;
  revision.current++;
  setBusy(true);setError('');
  const pending=profiles(remove?{kind:'remove',id:remove.id}:edit?{kind:'rename',id:edit.id,name}:{kind:'add',name});
  const unregister=appUpdates.beforeUpdate(async()=>{await pending;});
  try{
   const rows=await pending;
   setList(rows);
   if(!edit&&!remove)choose(rows[rows.length-1]);
   else if(active)select(rows.find(p=>p.id===active.id)??null);
   reset();
  }catch(e){
   const code=e instanceof Error?e.message:'';
   if(code==='duplicate')setError(es?'Elige otro apodo.':'That nickname is taken. Choose another.');
   else if(code==='invalid')setError(es?'Usa entre 1 y 32 caracteres visibles.':'Use 1 to 32 visible characters.');
   else if(code==='missing'){reset();await refresh();setError(es?'Este perfil ya no existe.':'This profile no longer exists.');}
   else setError(unavailable);
  }finally{unregister();setBusy(false);}
 }
 return <>
  <button type="button" class="profile-toggle" aria-haspopup="dialog" title={title}
   aria-label={title+' · '+(active?.name??guest)}
   onClick={()=>{reset();dialog.current?.showModal();void refresh();}}>
   <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8">
    <circle cx="10" cy="6" r="3.5"/><path d="M3 18v-2a7 5 0 0 1 14 0v2"/>
   </svg><span>{active?.name??guest}</span>
  </button>
  <dialog class="profile-dialog" ref={dialog} aria-labelledby="profiles-title" onCancel={e=>{if(busy)e.preventDefault();}}>
   <h2 id="profiles-title">{title}</h2>
   <p>{es?'Usa un apodo. Cualquiera que use este navegador puede ver, cambiar o borrar los perfiles. Se pierden al borrar los datos del sitio.':'Use a nickname. Anyone using this browser can see, change or delete profiles. Clearing site data removes them.'}</p>
   <p>{es?'Cada inicio comienza como invitado. Elige tu perfil para guardar tu progreso individual en este navegador.':'Each launch starts as Guest. Choose your profile to save individual progress in this browser.'}</p>
   <fieldset disabled={busy}>
    {!edit&&!remove&&<>
     <button type="button" aria-pressed={!active} onClick={()=>choose(null)}>{es?'Continuar como invitado':'Continue as Guest'}</button>
     {list.map(p=><div class="profile-row" key={p.id}>
      <button type="button" aria-pressed={active?.id===p.id} onClick={()=>choose(p)}>{p.name}</button>
      <button type="button" onClick={()=>{reset();setEdit(p);setName(p.name);}}>{es?'Renombrar':'Rename'}</button>
      <button type="button" onClick={()=>{reset();setRemove(p);}}>{es?'Borrar':'Delete'}</button>
     </div>)}
    </>}
    <form onSubmit={e=>{e.preventDefault();void save();}}>
     {remove?<p>{es?'¿Borrar este perfil y todo su progreso local?':'Delete this profile and all its local progress?'} <strong>{remove.name}</strong></p>:
      <label>{label}<input required value={name} autoComplete="off" onInput={e=>setName(e.currentTarget.value)}/></label>}
     {error&&<p role="alert">{error}</p>}
     <button class="profile-action" type="submit">{remove?(es?'Confirmar borrado':'Confirm deletion'):edit?(es?'Guardar':'Save'):(es?'Crear y usar perfil':'Create and use profile')}</button>
     <button type="button" onClick={()=>edit||remove?reset():dialog.current?.close()}>{edit||remove?cancel:(es?'Cerrar':'Close')}</button>
    </form>
   </fieldset>
  </dialog>
 </>;
}
