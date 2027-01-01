import {useEffect,useState} from 'react';
type Course={id:string;title:string;state:string;policy:string;days:number};
type Report={access:{course:string;id:string;email:string;state:string;expires_at:number|null}[];history:{course:string;action:string;email:string;occurred_at:number}[]};
export function Learners({owner,request,origin}:{owner:boolean;request:<T>(path:string,body?:unknown)=>Promise<T>;origin:string}){
 const [courses,setCourses]=useState<Course[]>([]),[report,setReport]=useState<Report>({access:[],history:[]});
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 async function refresh(body?:object){
  setBusy(true);setMessage('');
  try{
   if(body)await request('v1/learning/change',body);
   setCourses((await request<{courses:Course[]}>('v1/learning/library')).courses);
   if(owner)setReport(await request<Report>('v1/learning/report'));
   if(body)setMessage('Access updated.');
  }catch(e){setMessage(String(e));}finally{setBusy(false);}
 }
 useEffect(()=>{void refresh();},[]);
 return <section><h2>{owner?'Learner Access':'My Courses'}</h2>
 <a className="button primary" href={origin}>Open Learning Center</a>
 <button disabled={busy} onClick={()=>void refresh()}>Refresh Access</button>
 <p role="status">{message}</p>
 {courses.map(c=><fieldset key={c.id} disabled={busy}>
  <h3>{c.title}</h3><p>{c.state==='none'?'No access yet':c.state} · {c.days} days offline</p>
  {c.state==='invited'&&<button onClick={()=>void refresh({course:c.id,action:'accept'})}>Accept Invitation</button>}
  {c.state==='none'&&c.policy==='approval'&&<button onClick={()=>void refresh({course:c.id,action:'request'})}>Request Access</button>}
  {c.state==='none'&&c.policy==='invitation'&&<p>Contact your course provider for an invitation.</p>}
  {owner&&<>
   <form key={c.policy+c.days} onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void refresh({course:c.id,action:'policy',policy:f.get('policy'),days:Number(f.get('days'))});}}>
    <label>Enrollment<select name="policy" defaultValue={c.policy}><option value="approval">Approval Required</option><option value="invitation">Invitation Only</option><option value="registered">All Verified Accounts</option></select></label>
    <label>Days Offline<input name="days" type="number" min="1" max="365" required defaultValue={c.days}/></label><button>Save Policy</button>
   </form>
   <form onSubmit={e=>{e.preventDefault();void refresh({course:c.id,action:'invite',email:new FormData(e.currentTarget).get('email')});}}>
    <label>Learner Email<input name="email" type="email" required/></label><button>Invite Learner</button>
    <p>Share {location.origin} with the recipient. The invitation appears after email verification and expires in seven days. No invitation email is sent.</p>
   </form>
   <ul>{report.access.filter(a=>a.course===c.id).map(a=><li key={a.id}>{a.email} · {a.expires_at&&a.expires_at<=Date.now()?'expired':a.state}
    {a.state==='requested'&&<button onClick={()=>void refresh({course:c.id,id:a.id,action:'approve'})}>Approve</button>}
    {a.state!=='revoked'&&<button onClick={()=>void refresh({course:c.id,id:a.id,action:'revoke'})}>Revoke</button>}</li>)}</ul>
   <details><summary>Recent Activity (Latest 100 Across Courses)</summary><ul>{report.history.filter(e=>e.course===c.id).map((e,i)=><li key={i}>{new Date(e.occurred_at).toLocaleString()} · {e.email} · {e.action}</li>)}</ul></details>
  </>}
 </fieldset>)}</section>;
}
