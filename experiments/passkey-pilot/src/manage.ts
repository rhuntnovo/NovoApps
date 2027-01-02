import {type AuthenticationResponseJSON,type RegistrationResponseJSON,generateAuthenticationOptions,generateRegistrationOptions,
  verifyAuthenticationResponse,verifyRegistrationResponse} from '@simplewebauthn/server';

type Key={id:string,credentialID:string,publicKey:string,counter:number};
type Pending={nonce:string,action:string,target:string,label:string,proof:string,expires:number};
const deny=(status=403)=>new Response(null,{status});
const rp='localhost';
const selection={residentKey:'required',userVerification:'required'} as const;
export const removeSQL=`DELETE FROM passkey WHERE userId=?1 AND id=?2 AND id<>?3
  AND EXISTS(SELECT 1 FROM passkey WHERE userId=?1 AND id=?3)
  AND EXISTS(SELECT 1 FROM session WHERE id=?4 AND userId=?1)`;

export async function manage(req:Request,db:D1Database,uid:string,sid:string,origin:string){
  if(req.method!=='POST'||req.headers.get('origin')!==origin||
    req.headers.get('content-type')!=='application/json')return deny();
  const size=Number(req.headers.get('content-length'));
  if(!size||size>32768)return deny(413);
  const input=await req.json<{action:string,target?:string,label?:string,response?:AuthenticationResponseJSON|RegistrationResponseJSON}>().catch(()=>null);
  if(!input)return deny(400);
  const {action,target='',response}=input;
  const label=typeof input.label==='string'?input.label.trim().normalize('NFC'):'';
  const now=Date.now();
  const list=async()=>Response.json({keys:(await db.prepare(
    'SELECT id,name,createdAt FROM passkey WHERE userId=? ORDER BY createdAt,id').bind(uid).all()).results});
  const keys=async()=> (await db.prepare('SELECT id,credentialID FROM passkey WHERE userId=?')
    .bind(uid).all<Key>()).results;
  if(action!=='finish'){
    if(!['list','rename','remove','add','revoke'].includes(action)||typeof target!=='string')return deny(400);
    if(['rename','add'].includes(action)&&(!label||label.length>40||/\p{C}/u.test(label)))return deny(400);
    const owned=await keys();
    if(!owned.length||(['remove','rename'].includes(action)&&!owned.some(k=>k.id===target)))return deny();
    const permitted=owned.filter(k=>action!=='remove'||k.id!==target);
    if(!permitted.length)return deny(409);
    const limit=await db.prepare(`INSERT INTO management_limit VALUES (?,?,1)
      ON CONFLICT(sid) DO UPDATE SET attempts=CASE WHEN minute=excluded.minute THEN attempts+1 ELSE 1 END,
      minute=excluded.minute RETURNING attempts`).bind(sid,Math.floor(now/60000)).first<number>('attempts');
    if(!limit||limit>12)return deny(429);
    const options=await generateAuthenticationOptions({rpID:rp,userVerification:'required',timeout:90000,
      allowCredentials:permitted.map(k=>({id:k.credentialID}))});
    await db.prepare('INSERT OR REPLACE INTO management VALUES (?,?,?,?,?,?,?)')
      .bind(sid,options.challenge,action,target,label,'',now+120000).run();
    return Response.json({authenticate:options});
  }
  const state=await db.prepare('DELETE FROM management WHERE sid=? AND expires>? RETURNING *')
    .bind(sid,now).first<Pending>();
  if(!state||!response||typeof response.id!=='string')return deny();
  async function finish(state:Pending,response:AuthenticationResponseJSON|RegistrationResponseJSON){
    const checks={expectedOrigin:origin,expectedRPID:rp,expectedChallenge:state.nonce,requireUserVerification:true};
    if(state.action==='register'){
      const verified=await verifyRegistrationResponse({...checks,response:response as RegistrationResponseJSON}).catch(()=>null);
      if(!verified?.verified||!verified.registrationInfo||Date.now()>=state.expires)return deny();
      const {credential,credentialDeviceType,credentialBackedUp,aaguid}=verified.registrationInfo;
      const saved=await db.prepare(`INSERT INTO passkey
        (id,name,publicKey,userId,credentialID,counter,deviceType,backedUp,transports,createdAt,aaguid)
        SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM passkey WHERE id=? AND userId=?)
        AND EXISTS(SELECT 1 FROM session WHERE id=? AND userId=?)`)
        .bind(crypto.randomUUID(),state.label,btoa(String.fromCharCode(...credential.publicKey)),uid,
          credential.id,credential.counter,credentialDeviceType,Number(credentialBackedUp),
          credential.transports?.join(',')??'',new Date().toISOString(),aaguid,state.proof,uid,sid,uid).run();
      return saved.meta.changes?list():deny();
    }
    const key=await db.prepare('SELECT * FROM passkey WHERE userId=? AND credentialID=?')
      .bind(uid,response.id).first<Key>();
    if(!key||(state.action==='remove'&&key.id===state.target))return deny();
    const check=await verifyAuthenticationResponse({...checks,response:response as AuthenticationResponseJSON,credential:{
      id:key.credentialID,publicKey:Uint8Array.from(atob(key.publicKey),c=>c.charCodeAt(0)),counter:key.counter
    }}).catch(()=>null);
    if(!check?.verified||!check.authenticationInfo.userVerified)return deny();
    const updated=await db.prepare(`UPDATE passkey SET counter=? WHERE userId=? AND id=? AND counter=?
      AND EXISTS(SELECT 1 FROM session WHERE id=? AND userId=?)`)
      .bind(check.authenticationInfo.newCounter,uid,key.id,key.counter,sid,uid).run();
    if(!updated.meta.changes||Date.now()>=state.expires)return deny();
    switch(state.action){
      case 'add':{
        const options=await generateRegistrationOptions({rpID:rp,rpName:'NovoApps local pilot',
          userName:state.label,authenticatorSelection:selection,timeout:90000,
          excludeCredentials:(await keys()).map(k=>({id:k.credentialID}))});
        await db.prepare('INSERT INTO management VALUES (?,?,?,?,?,?,?)')
          .bind(sid,options.challenge,'register','',state.label,key.id,state.expires).run();
        return Response.json({register:options});
      }
      case 'remove':{
        const result=await db.prepare(removeSQL).bind(uid,state.target,key.id,sid).run();
        if(!result.meta.changes)return deny(409);
        break;
      }
      case 'rename':{
        const result=await db.prepare(`UPDATE passkey SET name=? WHERE userId=? AND id=?
          AND EXISTS(SELECT 1 FROM session WHERE id=? AND userId=?)`).bind(state.label,uid,state.target,sid,uid).run();
        if(!result.meta.changes)return deny(409);
        break;
      }
      case 'revoke':
        await db.prepare(`DELETE FROM session WHERE userId=? AND id<>?
          AND EXISTS(SELECT 1 FROM session WHERE id=? AND userId=?)`).bind(uid,sid,sid,uid).run();
        break;
      case 'list':break;
      default:return deny();
    }
    return list();
  }
  const result=await finish(state,response).catch(()=>deny(500));
  await db.prepare('INSERT INTO management_event VALUES (?,?,unixepoch())')
    .bind(state.action,result.ok?'accepted':'declined').run().catch(()=>{});
  return result;
}
