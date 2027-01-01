const apiBase=(import.meta.env.VITE_API_BASE_URL||'').replace(/\/+$/,'');
export const apiUrl=(path:string)=>apiBase?apiBase+path:'/api'+path;
export const apiAssetUrl=(path:string|undefined)=>path&&apiBase&&(/^\/(assets|audio)\/cms\//.test(path))?apiBase+path:path;
export const apiAssetCrossOrigin=(path:string|undefined)=>apiBase&&path&&apiAssetUrl(path)!==path?'use-credentials' as const:undefined;
export async function api<T>(path:string,method='GET',body?:unknown):Promise<T>{
  const response=await fetch(apiUrl('/v1/cms'+path),{method,credentials:'include',
    ...(body!==undefined?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
  const data=await response.json();
  if(response.status===401)window.dispatchEvent(new Event('novoapps-session-ended'));
  if(!response.ok)throw new Error([data.error,...(data.issues||[])].filter(Boolean).join(' '));
  return data;
}
