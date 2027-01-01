import {HTTPException} from 'hono/http-exception';

// Cache only for the lifetime of the request. Throttling and handlers share one
// bounded read instead of teeing an unbounded stream with Request.clone().
const bodies=new WeakMap<Request,Promise<{text:string;bytes:number}>>();
export async function boundedText(request:Request,limit:number):Promise<string>{
 const declared=request.headers.get('Content-Length');
 if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>limit))throw new HTTPException(413,{message:'Request body is too large.'});
 let pending=bodies.get(request);
 if(!pending){
  pending=(async()=>{
   if(!request.body)return {text:'',bytes:0};
   const reader=request.body.getReader(),decoder=new TextDecoder();let bytes=0,text='';
   try{
    for(;;){const chunk=await reader.read();if(chunk.done)break;bytes+=chunk.value.byteLength;
     if(bytes>limit){void reader.cancel().catch(()=>{});throw new HTTPException(413,{message:'Request body is too large.'});}
     text+=decoder.decode(chunk.value,{stream:true});
    }
    return {text:text+decoder.decode(),bytes};
   }finally{reader.releaseLock();}
  })();
  bodies.set(request,pending);
 }
 const value=await pending;if(value.bytes>limit)throw new HTTPException(413,{message:'Request body is too large.'});return value.text;
}
export async function boundedJson(request:Request,limit:number):Promise<any>{
 const text=await boundedText(request,limit);
 try{return JSON.parse(text);}catch{throw new HTTPException(400,{message:'Invalid JSON.'});}
}
