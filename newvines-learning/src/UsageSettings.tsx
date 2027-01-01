import {useEffect,useRef,useState} from 'preact/hooks';
import {usageClient} from './usage';

export function UsageSettings({endpoint,es}:{endpoint:string;es:boolean}){
 const dialog=useRef<HTMLDialogElement>(null);
 const client=useRef<ReturnType<typeof usageClient>|null>(null);
 const [enabled,show]=useState<boolean>();
 const [failed,fail]=useState(false);
 useEffect(()=>{
  const current=usageClient(endpoint,value=>{show(value);fail(value===undefined);});
  client.current=current;
  return ()=>current.dispose();
 },[endpoint]);
 const title=es?'Estadísticas de uso':'Usage counts';
 return <>
  <button class="usage-toggle" type="button" aria-label={title} title={title}
   onClick={()=>dialog.current?.showModal()}>☰</button>
  <dialog ref={dialog} class="usage-dialog" aria-labelledby="usage-title">
   <h2 id="usage-title">{title}</h2>
   <p>{es?'Es opcional. Puedes estudiar sin compartir datos. Si aceptas, enviamos un identificador aleatorio de este navegador, el día de activación y los días en que abres este curso. No enviamos tu nombre ni tus respuestas.'
    :'Sharing is optional. You can study without it. If you agree, we send a random browser ID, the day you opt in and the days you open this course, including its course and provider IDs. We never send your name or answers.'}</p>
   <p>{es?'Los datos sin conexión se envían al reconectar. Desactivar borra la cola local. Los registros enviados se eliminan después de 60 días.'
    :'Offline counts are sent when you reconnect. Turning sharing off clears unsent counts. Sent records are scheduled for deletion after 60 days.'}</p>
   {failed&&<p role="alert">{es?'No se pudo guardar la opción.':'Could not save this setting.'}</p>}
   <label><input type="checkbox" checked={enabled===true} disabled={enabled===undefined&&!failed}
    onChange={event=>void client.current?.run(event.currentTarget.checked)}/>
    {es?'Compartir estadísticas de uso':'Share usage counts'}</label>
   <button type="button" onClick={()=>dialog.current?.close()}>{es?'Cerrar':'Close'}</button>
  </dialog>
 </>;
}
