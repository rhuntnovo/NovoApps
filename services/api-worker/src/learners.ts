import {Hono} from 'hono';
import {HTTPException} from 'hono/http-exception';
import {v7} from 'uuid';
import {z} from 'zod';
import {control,principal,reserveRequestLimit,type AuthEnvironment,type Principal} from './auth';
import {boundedJson} from './request-body';

type Course={id:string;title:string;provider_id:string;course_id:string;release_hash:string;policy:string;offline_days:number};
type Access={id:string;user_id:string|null;state:string;expires_at:number|null};
const day=86400000;
const email=z.string().trim().email().max(254).toLowerCase();
const base=z.object({course:z.string().uuid()});
const change=z.discriminatedUnion('action',[
 base.extend({action:z.literal('invite'),email}),
 base.extend({action:z.literal('policy'),policy:z.enum(['approval','invitation','registered']),days:z.number().int().min(1).max(365)}),
 base.extend({action:z.enum(['approve','revoke']),id:z.string().uuid()}),
 base.extend({action:z.enum(['accept','request'])})
]);
function status(who:Principal,row:Course,a?:Access){
 if(who.owner)return 'active';
 if(a?.user_id&&a.user_id!==who.user.id)return 'revoked';
 if(a?.expires_at&&a.expires_at<=Date.now())return 'expired';
 if(a?.state==='revoked')return 'revoked';
 if(row.policy==='registered')return 'active';
 return a?.state||'none';
}
async function library(env:AuthEnvironment,who:Principal){
 const db=control(env);
 const rows=(await db.prepare('SELECT * FROM learner_course ORDER BY title').all<Course>()).results;
 const access=(await db.prepare('SELECT * FROM learner_access WHERE email=?').bind(who.user.email).all<Access&{course:string}>()).results;
 return rows.map(row=>({...row,state:status(who,row,access.find(a=>a.course===row.id))}));
}
function event(db:D1Database,actor:string,course:string,action:string,id:string|null=null){
 return db.prepare('INSERT INTO learner_event VALUES(?,?,?,?,?,?)').bind(v7(),actor,course,action,Date.now(),id);
}
export const learnerRoutes=new Hono<{Bindings:AuthEnvironment;Variables:{who:Principal}}>();
learnerRoutes.use('*',async(c,next)=>{
 if(!c.env.LEARNER_ORIGIN||c.env.AUTH_REQUIRED!=='true')throw new HTTPException(404);
 const who=await principal(c.env,c.req.raw.headers);
 if(!who)throw new HTTPException(401,{message:'Sign in to view courses.'});
 if(!who.user.emailVerified)throw new HTTPException(403,{message:'Verify your email first.'});
 c.set('who',who);
 await next();
});
learnerRoutes.get('/library',async c=>{
 const who=c.get('who');
 const courses=(await library(c.env,who)).map(({id,title,policy,state,offline_days,release_hash})=>({
  id,title,policy,state,days:offline_days,version:state==='active'?release_hash:undefined
 }));
 return c.json({user:who.user.id,courses});
});
learnerRoutes.get('/download/:id',async c=>{
 const who=c.get('who'),db=control(c.env);
 const row=(await library(c.env,who)).find(r=>r.id===c.req.param('id'));
 if(row?.state!=='active')throw new HTTPException(403);
 if(!/^[a-f0-9]{64}$/.test(row.release_hash))throw new HTTPException(503);
 const file=await c.env.PUBLISHED_CONTENT?.get('learner/'+row.release_hash+'.json');
 if(!file)throw new HTTPException(503,{message:'Course package unavailable.'});
 await event(db,who.user.id,row.id,'download-started').run();
 return new Response(file.body,{headers:{'Content-Type':'application/json','Cache-Control':'private, no-store'}});
});
learnerRoutes.get('/report',async c=>{
 if(!c.get('who').owner)throw new HTTPException(403);
 const db=control(c.env);
 const access=(await db.prepare('SELECT * FROM learner_access ORDER BY changed_at DESC').all()).results;
 const history=(await db.prepare('SELECT e.course,e.action,e.occurred_at,u.email FROM learner_event e JOIN auth_user u ON u.id=e.actor ORDER BY occurred_at DESC LIMIT 100').all()).results;
 return c.json({access,history});
});
learnerRoutes.post('/change',async c=>{
 const who=c.get('who'),db=control(c.env);
 if(!await reserveRequestLimit(c.env,'learner-change',c.req.raw,Date.now(),30,who.user.id))throw new HTTPException(429);
 const input=change.parse(await boundedJson(c.req.raw,8192));
 const row=(await library(c.env,who)).find(r=>r.id===input.course);
 if(!row)throw new HTTPException(404);
 const now=Date.now(),user=who.user.id,course=row.id;
 let stmt:D1PreparedStatement,id:string|null=null;
 if(input.action==='request'||input.action==='accept'){
  if(input.action==='request'){
   if(row.policy!=='approval'||row.state!=='none')throw new HTTPException(403);
   id=v7();
   stmt=db.prepare("INSERT INTO learner_access SELECT ?,id,?,?,'requested',?,NULL FROM learner_course WHERE id=? AND policy='approval' ON CONFLICT DO NOTHING").bind(id,who.user.email,user,now,course);
  }else{
   stmt=db.prepare("UPDATE learner_access SET user_id=?,state='active',changed_at=?,expires_at=NULL WHERE course=? AND email=? AND state='invited' AND expires_at>? AND user_id IS NULL").bind(user,now,course,who.user.email,now);
  }
 }else{
  if(!who.owner)throw new HTTPException(403);
  if(input.action==='policy'){
   stmt=db.prepare('UPDATE learner_course SET policy=?,offline_days=? WHERE id=?').bind(input.policy,input.days,course);
  }else if(input.action==='invite'){
   id=(await db.prepare('SELECT id FROM learner_access WHERE course=? AND email=?').bind(course,input.email).first<{id:string}>())?.id||v7();
   stmt=db.prepare("INSERT INTO learner_access VALUES(?,?,?,NULL,'invited',?,?) ON CONFLICT(course,email) DO UPDATE SET user_id=NULL,state='invited',changed_at=excluded.changed_at,expires_at=excluded.expires_at WHERE state!='active'").bind(id,course,input.email,now,now+7*day);
  }else{
   if(!('id' in input))throw new HTTPException(400);
   id=input.id;
   stmt=db.prepare(input.action==='approve'?
    "UPDATE learner_access SET state='active',changed_at=? WHERE id=? AND course=? AND state='requested' AND user_id IS NOT NULL":
    "UPDATE learner_access SET state='revoked',changed_at=?,expires_at=NULL WHERE id=? AND course=? AND state!='revoked'").bind(now,id,course);
  }
 }
 const [result]=await db.batch([stmt,db.prepare('INSERT INTO learner_event SELECT ?,?,?,?,?,? WHERE changes()=1').bind(v7(),user,course,input.action,now,id)]);
 if(!result.meta.changes)throw new HTTPException(409,{message:'Access has changed. Refresh the list.'});
 return c.json({ok:true});
});
