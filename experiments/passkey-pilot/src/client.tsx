import {render} from 'preact';
import {useEffect,useState} from 'preact/hooks';
import {createAuthClient} from 'better-auth/client';
import {passkeyClient} from '@better-auth/passkey/client';
import {emailOTPClient} from 'better-auth/client/plugins';
const auth=createAuthClient({baseURL:location.origin,plugins:[passkeyClient(),emailOTPClient()]});
function Pilot(){
  const [note,setNote]=useState('');
  const [email,select]=useState('alice@example.invalid');
  const [status,say]=useState('');
  const [busy,wait]=useState(true);
  async function refresh(){
    const res=await fetch('/api/me',{cache:'no-store'});
    if(res.status===401){setNote('');return}
    if(!res.ok)throw Error();
    setNote((await res.json() as {note:string}).note);
  }
  async function run(action:()=>Promise<{error?:unknown}|void>,message:string){
    wait(true);say('');
    try{
      if((await action())?.error)throw Error();
      await refresh();say(message);
    }catch{try{await refresh()}catch{setNote('')}say('Could not finish. Check the local inbox or try again.')}
    finally{wait(false)}
  }
  useEffect(()=>{void run(async()=>{},'')},[]);
  return <article><small>NOVOAPPS / LOCAL TEST</small><h1>Passkey pilot</h1>
    <fieldset disabled={busy}>{note?<><p>{note}</p>
      <button onClick={()=>run(()=>auth.passkey.addPasskey({name:'Pilot'}),'Passkey saved')}>Add Passkey</button>
      <button onClick={()=>run(()=>auth.signOut(),'Signed out')}>Sign Out</button></>:<>
      <button onClick={()=>run(()=>auth.signIn.passkey(),'Signed in')}>Sign In With Passkey</button>
      <h2>Test enrollment</h2>
      <select aria-label="Test user" onChange={e=>select(e.currentTarget.value)} value={email}>
        <option>alice@example.invalid</option><option>bob@example.invalid</option>
      </select>
      <button onClick={()=>run(()=>auth.emailOtp.sendVerificationOtp({email,type:'sign-in'}),'Check .pilot-inbox for your two-minute code.')}>Send Local Code</button>
      <form onSubmit={e=>{e.preventDefault();const input=e.currentTarget.querySelector('input')!;
        const otp=input.value;input.value='';void run(()=>auth.signIn.emailOtp({email,otp}),'Ready to enroll')}}>
        <input type="password" inputMode="numeric" aria-label="Local code" required pattern="[0-9]{6}" autoComplete="off"/>
        <button>Verify Code</button></form></>}</fieldset>
    <p role="status">{status}</p></article>
}
render(<Pilot/>,document.querySelector('main')!);
