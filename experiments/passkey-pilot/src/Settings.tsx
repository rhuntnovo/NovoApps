import {useEffect,useState} from 'preact/hooks';
import {startAuthentication,startRegistration} from '@simplewebauthn/browser';

type Item={id:string,name:string|null,createdAt:string};
async function post(body:unknown){
  const res=await fetch('/api/manage',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify(body),cache:'no-store'});
  if(!res.ok)throw Error();
  return await res.json() as {keys?:Item[],authenticate?:Parameters<typeof startAuthentication>[0]['optionsJSON'],
    register?:Parameters<typeof startRegistration>[0]['optionsJSON']};
}

export function Settings({es,refresh}:{es:boolean,refresh:()=>Promise<void>}){
  const t=(en:string,spanish:string)=>es?spanish:en;
  const [items,show]=useState<Item[]>();
  const [busy,wait]=useState(false);
  const [message,say]=useState('');
  useEffect(()=>{
    if(!items)return;
    const close=()=>{show(undefined);say('')};
    const timer=setTimeout(close,120000);
    document.addEventListener('visibilitychange',close);
    return ()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',close)};
  },[items]);
  async function run(action:string,target='',label=''){
    if(busy)return;
    if(action==='remove'&&!confirm(t('Verify with a different passkey. Removal may affect several devices. Existing sessions stay open. Continue?',
      'Verifica con otra llave. Eliminar esta llave puede afectar varios dispositivos. Las sesiones seguirán abiertas. ¿Continuar?')))return;
    if(action==='revoke'&&!confirm(t('People using other sessions may notice. This does not erase offline data. Continue?',
      'Otras personas podrían notarlo. Los datos sin conexión no se borrarán. ¿Continuar?')))return;
    wait(true);say(t('Verify with your existing passkey.','Verifica con tu llave actual.'));
    try{
      const start=await post({action,target,label});
      if(!start.authenticate)throw Error();
      const response=await startAuthentication({optionsJSON:start.authenticate});
      let result=await post({action:'finish',response});
      if(result.register){
        say(t('Now save the new passkey.','Ahora guarda la nueva llave.'));
        const added=await startRegistration({optionsJSON:result.register});
        result=await post({action:'finish',response:added});
      }
      if(!result.keys)throw Error();
      show(result.keys);
      say(action==='revoke'?t('Other sessions signed out.','Otras sesiones cerradas.'):
        action==='list'?'':t('Passkeys updated.','Llaves actualizadas.'));
    }catch{
      show(undefined);
      say(t('Could not confirm the change. Check your connection and review your passkeys before trying again.',
        'No se pudo confirmar el cambio. Revisa la conexión y las llaves antes de volver a intentarlo.'));
      await refresh().catch(()=>{});
    }finally{wait(false)}
  }
  function form(action:string,target='',name=''){
    const text=action==='add'?t('Add Passkey','Agregar llave'):t('Rename','Cambiar nombre');
    return <form onSubmit={e=>{
      e.preventDefault();
      void run(action,target,String(new FormData(e.currentTarget).get('label')));
    }}>
      <input required maxLength={40} autoComplete="off" name="label" defaultValue={name}
        aria-label={text} placeholder={t('Private label','Nombre privado')}/>
      <button>{text}</button>
    </form>
  }
  return <fieldset disabled={busy}>
    <p>{t('Anyone who knows a shared phone’s PIN may be able to use its passkeys. Only continue if it is safe.',
      'Quien conoce el PIN de un teléfono compartido podría usar sus llaves. Continúa solo si es seguro.')}</p>
    {!items?<button onClick={()=>run('list')}>{t('Manage Passkeys','Administrar llaves')}</button>:<>
      <h2>{t('Your passkeys','Tus llaves')}</h2>
      <button onClick={()=>{show(undefined);say('')}}>{t('Hide Passkeys','Ocultar llaves')}</button>
      <p>{t('A synced passkey may work on several devices. Keep an independent backup. Verify each change with a passkey.',
        'Una llave sincronizada puede funcionar en varios dispositivos. Conserva otra independiente. Verifica cada cambio con una llave.')}</p>
      {items.map(k=><section key={k.id+'-'+k.name}>
        <strong>{k.name||t('Passkey','Llave')}</strong> · {new Date(k.createdAt).toLocaleDateString(es?'es':'en')}
        {form('rename',k.id,k.name||'')}
        <button disabled={items.length<2} onClick={()=>run('remove',k.id)}>{t('Remove','Eliminar')}</button>
      </section>)}
      {items.length===1&&<p>{t('Keep at least one passkey.','Conserva al menos una llave.')}</p>}
      {form('add')}
      <button onClick={()=>run('revoke')}>{t('Sign Out Other Sessions','Cerrar otras sesiones')}</button>
    </>}
    <p role="status">{message}</p>
  </fieldset>
}
