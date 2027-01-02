import {Settings} from './Settings';
import {render} from 'preact';
import {useEffect,useState} from 'preact/hooks';
import {createAuthClient} from 'better-auth/client';
import {passkeyClient} from '@better-auth/passkey/client';
import {emailOTPClient} from 'better-auth/client/plugins';
const auth=createAuthClient({baseURL:location.origin,plugins:[passkeyClient(),emailOTPClient()]});
const onboard=createAuthClient({baseURL:location.origin+'/api/new',plugins:[passkeyClient()]});
function Pilot(){
  const [es,language]=useState(false);
  const [first,setFirst]=useState(false);
  const supported=window.isSecureContext&&!!window.PublicKeyCredential;
  const t=(en:string,spanish:string)=>es?spanish:en;
  const [note,setNote]=useState('');
  const [email,select]=useState('alice@example.invalid');
  const [status,say]=useState('');
  const [busy,wait]=useState(true);
  async function refresh(){
    const res=await fetch('/api/me',{cache:'no-store'});
    if(res.status===401){setNote('');return}
    if(!res.ok)throw Error();
    const data=await res.json() as {note:string,first:boolean};
    setFirst(data.first);setNote(data.note);
  }
  async function run(action:()=>Promise<{error?:unknown}|void>,message:string,enrolling=false){
    wait(true);say('');
    try{
      if((await action())?.error)throw Error();
      await refresh();say(message);
    }catch{try{await refresh()}catch{setNote('')}say(enrolling?t('Enrollment interrupted. Reconnect and try signing in first. If you cancelled, start again.','Registro interrumpido. Intenta entrar primero. Si cancelaste, vuelve a empezar.'): !navigator.onLine?t('Offline. Reconnect and retry.','Sin conexión. Vuelve a conectarte.'):t('Could not finish. Check the local inbox or try again.','No se pudo completar. Inténtalo de nuevo.'))}
    finally{wait(false)}
  }
  useEffect(()=>{void run(async()=>{},'')},[]);
  return <article><small>NOVOAPPS / LOCAL TEST</small><h1>{t('Passkey pilot','Prueba de acceso')}</h1>
    <button disabled={busy} onClick={()=>language(!es)}>{es?'English':'Español'}</button>
    <fieldset disabled={busy}>{note?<><h2>{t('Account settings','Configuración de cuenta')}</h2>
      <button onClick={()=>run(()=>auth.signOut(),t('Signed out','Sesión cerrada'))}>{t('Sign Out','Cerrar sesión')}</button>
      <p>{es?note.replace('Practice record for ','Registro de prueba de '):note}</p>
      <p>{t('Keep access to your passkey provider. Losing your only passkey can lock you out. There is no recovery here. Add another passkey on a second device when possible.',
      'Conserva el acceso a tu proveedor de llaves. Si pierdes tu única llave, no podrás recuperar la cuenta aquí. Agrega otra llave en otro dispositivo cuando puedas.')}</p>
      {first?<button onClick={()=>run(()=>auth.passkey.addPasskey({name:'Pilot'}),'Passkey saved')}>Add Passkey</button>:<Settings es={es} refresh={refresh}/>}
      </>:<>
      {!supported?<p>{t('Use a browser that supports passkeys.','Usa un navegador compatible con llaves de acceso.')}</p>:<>
      <button onClick={()=>run(()=>auth.signIn.passkey(),t('Signed in','Sesión iniciada'))}>{t('Sign In With Passkey','Entrar con llave de acceso')}</button>
      <h2>{t('New account','Cuenta nueva')}</h2>
      <form onSubmit={e=>{
        e.preventDefault();
        const fields=new FormData(e.currentTarget);
        void run(async()=>{
          const res=await fetch('/api/enroll',{method:'POST',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({nickname:fields.get('nickname'),country:fields.get('country'),locale:es?'es':'en'})});
          if(!res.ok)throw Error();
          return onboard.passkey.addPasskey({createSession:true});
        },t('Account created','Cuenta creada'),true);
      }}>
        <label>{t('Nickname','Apodo')}<input name="nickname" pattern="[\p{L}\p{N}][\p{L}\p{M}\p{N} .’'\-]{0,39}" required maxLength={40} autoComplete="off"/></label>
        <label>{t('Country (optional, for counts only)','País (opcional, solo para estadísticas)')}
          <select name="country"><option value="">—</option><option value="NI">Nicaragua</option>
          <option value="US">{t('United States','Estados Unidos')}</option><option value="other">{t('Other','Otro')}</option></select></label>
        <p>{t('Use a test nickname. Your device will ask for a fingerprint, face or PIN. A nickname cannot recover an account.',
        'Usa un apodo de prueba. Tu dispositivo pedirá huella, rostro o PIN. El apodo no recupera la cuenta.')}</p>
        <button>{t('Create Account With Passkey','Crear cuenta con llave de acceso')}</button>
      </form></>}
      <details><summary>{t('Phase 1 test users','Usuarios de prueba de la fase 1')}</summary>
      <h2>Test enrollment</h2>
      <select aria-label="Test user" onChange={e=>select(e.currentTarget.value)} value={email}>
        <option>alice@example.invalid</option><option>bob@example.invalid</option>
      </select>
      <button onClick={()=>run(()=>auth.emailOtp.sendVerificationOtp({email,type:'sign-in'}),'Check .pilot-inbox for your two-minute code.')}>Send Local Code</button>
      <form onSubmit={e=>{e.preventDefault();const input=e.currentTarget.querySelector('input')!;
        const otp=input.value;input.value='';void run(()=>auth.signIn.emailOtp({email,otp}),'Ready to enroll')}}>
        <input type="password" inputMode="numeric" aria-label="Local code" required pattern="[0-9]{6}" autoComplete="off"/>
        <button>Verify Code</button></form></details></>}</fieldset>
    <p role="status">{status}</p></article>
}
render(<Pilot/>,document.querySelector('main')!);
