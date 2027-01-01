import {execFileSync} from 'node:child_process';
import {cp, mkdir, rm} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

const root=resolve(fileURLToPath(new URL('..',import.meta.url)));
const npmCli=process.env.npm_execpath;
if(!npmCli)throw new Error('Run this command with npm.cmd run build:cms:hosted.');

function build(args,extra={}){
 execFileSync(process.execPath,[npmCli,...args],{cwd:root,env:{...process.env,...extra},stdio:'inherit'});
}

build(['run','build','--workspace','@novoapps/cms-web'],{
 VITE_API_BASE_URL:'https://api.novoapps.org/cms',
 VITE_PLATFORM_ORIGIN:'https://app.novoapps.org',
 VITE_PREVIEW_ORIGIN:'https://cms.novoapps.org/preview/'
});
build(['run','build','--workspace','@novoapps/cms-preview'],{
 VITE_CMS_ORIGIN:'https://cms.novoapps.org',
 CMS_PREVIEW_BASE:'/preview/'
});
build(['run','build','--workspace','@novoapps/platform-web'],{
 VITE_API_BASE_URL:'https://api.novoapps.org/platform',
 VITE_CMS_ORIGIN:'https://cms.novoapps.org'
});

const preview=resolve(root,'apps/cms-preview/dist'),target=resolve(root,'apps/cms-web/dist/preview');
await rm(target,{recursive:true,force:true});
await mkdir(target,{recursive:true});
await cp(preview,target,{recursive:true});
// Nested routing/header files are not Cloudflare configuration. The CMS root
// policy covers /preview/; never publish its copied controls as download assets.
for(const name of ['_headers','_redirects'])await rm(resolve(target,name),{force:true});
console.log('Packaged hosted CMS and its preview at apps/cms-web/dist/preview/.');
