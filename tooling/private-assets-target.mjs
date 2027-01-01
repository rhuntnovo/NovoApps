// Keep historical production data readable for verification, never writable by
// staging/import tooling. Production media writes belong to the authenticated API.
export function privateAssetsTarget(config,{remote,verify}){
 const bindings=(config.r2_buckets||[]).filter(bucket=>bucket.binding==='DRAFT_MEDIA');
 if(bindings.length!==1)throw Error('Configure exactly one DRAFT_MEDIA binding.');
 const bucket=bindings[0].bucket_name;
 if(!['novoapps-drafts','novoapps-drafts-staging'].includes(bucket))throw Error('Unapproved private media bucket.');
 if(remote&&!verify&&bucket==='novoapps-drafts')throw Error('Production draft bucket is read-only in import tooling. Use isolated novoapps-drafts-staging for remote imports.');
 return bucket;
}
