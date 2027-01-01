import {betterAuth} from 'better-auth';
import {emailOTP} from 'better-auth/plugins';
import {passkey} from '@better-auth/passkey';

const base='http://localhost:8795';
const allowed=(email:string)=>/^(alice|bob)@example\.invalid$/.test(email);
const otpRoutes=['/email-otp/send-verification-otp','/sign-in/email-otp'];
const routes=new Set([...otpRoutes,'/sign-out','/passkey/generate-register-options',
  '/passkey/verify-registration','/passkey/generate-authenticate-options','/passkey/verify-authentication']);
type Config=Env & {BETTER_AUTH_SECRET:string;INBOX_KEY:string};
function identity(env:Config){
  return betterAuth({
    baseURL:base, trustedOrigins:[base], secret:env.BETTER_AUTH_SECRET,
    database:env.AUTH_DB, logger:{disabled:true},
    session:{expiresIn:1800,freshAge:300,cookieCache:{enabled:false}},
    advanced:{cookiePrefix:'novo_pilot',ipAddress:{ipAddressHeaders:['cf-connecting-ip']}},
    rateLimit:{enabled:true,storage:'database',window:60,max:30,
      customRules:{'/passkey/generate-authenticate-options':{window:60,max:5}}},
    plugins:[
      emailOTP({expiresIn:120,storeOTP:'hashed',allowedAttempts:3,
        async sendVerificationOTP({email,otp,type}){
          if(type!=='sign-in'||!allowed(email)) throw Error();
          const response=await fetch('http://127.0.0.1:8796/'+email.split('@')[0],{
            method:'POST',redirect:'manual',headers:{Authorization:'Bearer '+env.INBOX_KEY},body:otp
          });
          if(response.status!==204) throw Error();
        }}),
      passkey({rpID:'localhost',rpName:'NovoApps local pilot',origin:base,
        registration:{requireSession:true},
        authenticatorSelection:{residentKey:'required',requireResidentKey:true,userVerification:'required'}})
    ]
  });
}
const deny=(status:number)=>new Response(null,{status});
async function handle(req:Request,env:Config){
  const url=new URL(req.url);
  if(url.origin!==base||env.BASE_URL!==base||env.RP_ID!=='localhost'||!env.AUTH_DB||
    !env.BETTER_AUTH_SECRET||env.BETTER_AUTH_SECRET.length<32||!env.INBOX_KEY)return deny(503);
  if(req.headers.get('origin') && req.headers.get('origin')!==base)return deny(403);
  if(req.headers.get('sec-fetch-site')!=='same-origin')return deny(403);
  const auth=identity(env);
  if(url.pathname==='/api/me' && req.method==='GET'){
    const session=await auth.api.getSession({headers:req.headers,query:{disableCookieCache:true}});
    if(!session?.user.emailVerified||!allowed(session.user.email))return deny(401);
    const {id,email}=session.user;
    await env.AUTH_DB.prepare('INSERT OR IGNORE INTO pilot_note VALUES (?,?)')
      .bind(id,'Practice record for '+email.split('@')[0]).run();
    const note=await env.AUTH_DB.prepare('SELECT label FROM pilot_note WHERE owner=?').bind(id).first<string>('label');
    return Response.json({note});
  }
  if(!url.pathname.startsWith('/api/auth/'))return deny(404);
  const route=url.pathname.slice('/api/auth'.length);
  if(!routes.has(route))return deny(404);
  if(req.method==='POST'){
    if(req.headers.get('origin')!==base)return deny(403);
    const length=Number(req.headers.get('content-length'));
    if(!Number.isInteger(length)||length>32768||!req.headers.has('content-length'))return deny(413);
    if(otpRoutes.includes(route)){
      const body=await req.clone().json<{email:string,type?:string}>();
      if(typeof body.email!=='string'||!allowed(body.email)||(route===otpRoutes[0]&&body.type!=='sign-in'))return deny(403);
    }
  }
  const headers=new Headers(req.headers);
  // One fixed local bucket. Never accept a browser-supplied proxy address.
  headers.set('cf-connecting-ip','127.0.0.1');
  const result=await auth.handler(new Request(req,{headers}));
  if(!result.ok)return Response.json({message:'Request declined'},{status:result.status});
  if(route==='/sign-in/email-otp'||route==='/passkey/verify-authentication'){
    const out=new Headers();
    for(const cookie of result.headers.getSetCookie())out.append('Set-Cookie',cookie);
    return Response.json({ok:true},{headers:out});
  }
  return result;
}
export default {async fetch(req:Request,env:Config){
  const result=await handle(req,env).catch(()=>deny(500));
  const response=new Response(result.body,result);
  response.headers.set('Cache-Control','no-store');
  return response;
}};
