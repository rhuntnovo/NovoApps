import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';

const output = resolve(process.env.VITE_LEARNING_API?'.wrangler/staging':'dist');
let template = await readFile(new URL('../public/sw.js', import.meta.url), 'utf8');
if(process.env.VITE_LEARNING_API){
 const {cp}=await import('node:fs/promises');
 for(const file of ['_headers','robots.txt','icons'])await cp(join('public',file),join(output,file),{recursive:true});
 const web=JSON.parse(await readFile('public/manifest.webmanifest','utf8'));
 web.name=web.short_name='Novo Apps Test';
 await writeFile(join(output,'manifest.webmanifest'),JSON.stringify(web));
 template=template.replace('event.respondWith(respond(event.request, event));',`
 if(new URL(event.request.url).pathname.startsWith('/delivery/')){
  event.respondWith((async()=>{
   const index=await caches.open('learner-index');
   for(const key of await index.keys()){
    const grant=await (await index.match(key))?.json();
    if(!grant||grant.until<=Date.now())continue;
    const saved=await (await caches.open(grant.cache)).match(event.request);
    if(saved)return cachedResponse(event.request,saved);
   }
   return new Response('Access required',{status:403});
  })());
 }else event.respondWith(respond(event.request,event));`);
}
const files = (await readdir(output, { recursive: true, withFileTypes: true }))
  .filter(entry => entry.isFile())
  .map(entry => relative(output, join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
  .filter(file => file !== 'sw.js')
  .sort();

if (!files.includes('index.html') || !files.some(file => /^assets\/.*\.js$/.test(file)) ||
    !files.some(file => /^assets\/.*\.css$/.test(file))) {
  throw new Error('Build the complete Vite app before generating its service worker.');
}

// Include content, media, and worker behavior, not just the package version.
// A change to any published file gets an independent release cache.
const hash = createHash('sha256').update(template);
for (const file of files) {
  hash.update(file).update('\0').update(await readFile(join(output, file))).update('\0');
}
// Cloudflare consumes deployment directives; they are not downloadable assets.
// Keep them in the release hash, but never require them for offline installation.
const urls = files.filter(file => !['_headers', '_redirects'].includes(file))
  .map(file => file === 'index.html' ? '/' : `/${file}`);
const optionalMedia = url => /^\/(audio\/|assets\/illustrations\/)/.test(url) || /^\/delivery\/.*\/(audio|assets|icons)\//.test(url);
const manifest = {
  revision: hash.digest('hex').slice(0, 20),
  core: urls.filter(url => !optionalMedia(url)),
  optional: urls.filter(optionalMedia)
};
await writeFile(join(output, 'sw.js'), template.replace('__NOVOAPPS_PRECACHE__', JSON.stringify(manifest)));
console.log(`Offline release ${manifest.revision}: ${manifest.core.length} required files, ${manifest.optional.length} optional media files.`);
