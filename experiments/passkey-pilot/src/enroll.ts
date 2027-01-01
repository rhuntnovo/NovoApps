const cookie='pilot_start';
export function ticket(req:Request){
  return req.headers.get('cookie')?.match(/(?:^|; *)pilot_start=([a-f0-9-]{36})(?:;|$)/)?.[1];
}
export async function count(db:D1Database,event:string){
  await db.prepare('INSERT INTO pilot_counts VALUES (?,1) ON CONFLICT(event) DO UPDATE SET total=total+1')
    .bind(event).run();
}
export async function start(req:Request,db:D1Database){
  const size=Number(req.headers.get('content-length'));
  if(!size||size>512)return new Response(null,{status:413});
  const data=await req.json<Record<string,unknown>>().catch(()=>null);
  if(!data||typeof data.nickname!=='string'||Object.keys(data).some(k=>!['nickname','locale','country'].includes(k)))
    return new Response(null,{status:400});
  const name=data.nickname.trim().normalize('NFC');
  const {locale,country}=data;
  if(!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} .’'-]{0,39}$/u.test(name)||
    (locale!=='en'&&locale!=='es')||(country!==''&&country!=='NI'&&country!=='US'&&country!=='other'))
    return new Response(null,{status:400});
  const now=Date.now(),key=crypto.randomUUID();
  const result=await db.batch([
    db.prepare('DELETE FROM enrollment WHERE expires<=?').bind(now),
    db.prepare(`DELETE FROM user WHERE email IN (SELECT address FROM unfinished WHERE since<unixepoch()-86400)
      AND NOT EXISTS(SELECT 1 FROM passkey WHERE userId=user.id)`),
    db.prepare('DELETE FROM unfinished WHERE since<unixepoch()-86400'),
    db.prepare(`INSERT INTO enrollment(ticket,handle,nickname,locale,country,expires)
      SELECT ?,?,?,?,?,? WHERE (SELECT count(*) FROM enrollment)<12`)
      .bind(key,crypto.randomUUID(),name,locale,country,now+120000)
  ]);
  if(!result[3].meta.changes)return new Response(null,{status:429});
  return new Response(null,{status:204,headers:{'Set-Cookie':cookie+'='+key+'; HttpOnly; SameSite=Strict; Path=/api/new; Max-Age=120'}});
}
export function consume(db:D1Database,key:string,handle:string){
  return db.prepare(
    'DELETE FROM enrollment WHERE ticket=? AND handle=? AND issued=1 AND expires>? RETURNING nickname'
  ).bind(key,handle,Date.now()).first<{nickname:string}>();
}
export function registration(db:D1Database,key:string){
  return {
    requireSession:false,
    async resolveUser(){
      const row=await db.prepare(`UPDATE enrollment SET issued=1 WHERE ticket=? AND issued=0 AND expires>?
        RETURNING handle,nickname`).bind(key,Date.now()).first<{handle:string,nickname:string}>();
      if(!row)throw Error('Start again');
      return {id:row.handle,name:row.nickname,displayName:row.nickname};
    }
  };
}
