import {z} from 'zod';
import {reserveRequestLimit,type AuthEnvironment} from './auth';
import {boundedJson} from './request-body';

export type UsageConfig={USAGE_ORIGIN?:string;USAGE_ENABLED?:string;USAGE_RETENTION?:string};
const day=(time:number)=>new Date(time).toISOString().slice(0,10);
const batch=z.strictObject({
 version:z.literal(1),installation:z.uuidv4(),
 events:z.array(z.discriminatedUnion('kind',[
  z.strictObject({kind:z.literal('first_seen'),day:z.iso.date()}),
  z.strictObject({kind:z.literal('course_open'),day:z.iso.date(),
   provider:z.literal('019a0640-0000-7000-8000-000000000001'),course:z.literal('FGMM')})
 ])).min(1).max(20)
});

// Called after the hosted configuration / loopback checks. Never create an auth session.
export async function usage(request:Request,env:AuthEnvironment & UsageConfig,now=Date.now()){
 const origin=request.headers.get('Origin');
 const allowed=env.HOSTED_CMS==='true'
  ? origin===(env.CMS_DATASET_LABEL==='Staging'?'https://courses-test.novoapps.org':'https://courses.novoapps.org')
  : /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin||'');
 const headers=new Headers({'Cache-Control':'no-store','Vary':'Origin'});
 const reply=(status:number)=>new Response(null,{status,headers});
 if(!allowed||!origin||origin!==env.USAGE_ORIGIN||request.headers.has('Cookie')||
    request.headers.has('Authorization')||new URL(request.url).search)return reply(403);
 headers.set('Access-Control-Allow-Origin',origin);
 if(request.method==='OPTIONS'){
  if(request.headers.get('Access-Control-Request-Method')!=='POST')return reply(403);
  headers.set('Access-Control-Allow-Methods','POST');
  headers.set('Access-Control-Allow-Headers','Content-Type');
  return reply(204);
 }
 if(request.method!=='POST')return reply(405);
 if(env.USAGE_ENABLED!=='true'||env.USAGE_RETENTION!=='true')return reply(410);
 if(!env.CONTROL_DB||env.AUTH_REQUIRED!=='true')return reply(503);
 if(request.headers.get('Content-Type')?.toLowerCase()!=='application/json')return reply(415);
 if(!await reserveRequestLimit(env,'usage-global',request,now,120,'usage-global')||
    !await reserveRequestLimit(env,'usage-source',request,now,12)){
  headers.set('Retry-After','60');
  return reply(429);
 }
 const parsed=batch.safeParse(await boundedJson(request,8192));
 if(!parsed.success)return reply(400);
 const {installation,events}=parsed.data;
 const today=day(now);
 if(events.some(e=>e.day<day(now-30*86400000)||e.day>today))return reply(422);
 const db=env.CONTROL_DB;
 await db.batch(events.map(e=>db.prepare(
  'INSERT INTO learning_usage(installation_id,kind,event_day,provider_id,course_id,received_day) VALUES(?,?,?,?,?,?) ON CONFLICT DO NOTHING'
 ).bind(installation,e.kind,e.day,e.kind==='course_open'?e.provider:null,e.kind==='course_open'?e.course:null,today)));
 return reply(204);
}

export async function expireUsage(env:AuthEnvironment & UsageConfig,now=Date.now()){
 if(env.USAGE_RETENTION==='true'&&env.CONTROL_DB)
  await env.CONTROL_DB.prepare('DELETE FROM learning_usage WHERE rowid IN (SELECT rowid FROM learning_usage WHERE received_day<=? ORDER BY received_day LIMIT 1000)')
   .bind(day(now-60*86400000)).run();
}
