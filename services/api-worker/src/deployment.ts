export type HostedEnvironment={LEARNER_ORIGIN?:string;CMS_DATASET_LABEL?:string;PUBLIC_CONTENT_BUCKET?:string;HOSTED_CMS?:string;LOCAL_AUTHORING?:string;AUTH_REQUIRED?:string;CMS_STORAGE?:string;
 ACCOUNT_EMAIL_MODE?:string;AUTH_ORIGIN?:string;CMS_ORIGIN?:string;PLATFORM_ORIGIN?:string;PREVIEW_ORIGIN?:string;
 BETTER_AUTH_SECRET?:string;AI_CREDENTIAL_MASTER_KEY?:string;AI_CREDENTIAL_KEY_ID?:string;
 CONTENT_DB?:D1Database;CONTROL_DB?:D1Database;DRAFT_MEDIA?:R2Bucket;PUBLISHED_CONTENT?:R2Bucket};

const origin=(value?:string)=>{try{const url=new URL(value||'');return url.protocol==='https:'&&url.origin===value&&!url.username&&!url.password?url:null;}catch{return null;}};

export function hostedConfigurationError(env:HostedEnvironment,requestUrl?:string){
 if(env.HOSTED_CMS!=='true')return 'Hosted CMS mode is not enabled.';
 if(env.LOCAL_AUTHORING!=='false'||env.AUTH_REQUIRED!=='true'||env.CMS_STORAGE!=='r2'||env.ACCOUNT_EMAIL_MODE!=='external')return 'Hosted CMS mode is incomplete.';
 if(!env.BETTER_AUTH_SECRET||env.BETTER_AUTH_SECRET.length<32||!env.AI_CREDENTIAL_KEY_ID||!/^([a-fA-F0-9]{64})$/.test(env.AI_CREDENTIAL_MASTER_KEY||''))return 'Hosted authentication or credential encryption is not configured.';
 if(!env.CONTENT_DB||!env.CONTROL_DB||!env.DRAFT_MEDIA||!env.PUBLISHED_CONTENT)return 'Hosted D1 and R2 bindings are incomplete.';
 const auth=origin(env.AUTH_ORIGIN),cms=origin(env.CMS_ORIGIN),platform=origin(env.PLATFORM_ORIGIN),preview=origin(env.PREVIEW_ORIGIN);
 const staging=env.CMS_DATASET_LABEL==='Staging';
 const suffix=staging?'-test.novoapps.org':'.novoapps.org';
 if(staging&&(env.PUBLIC_CONTENT_BUCKET!=='novoapps-content-staging'||env.LEARNER_ORIGIN!=='https://courses-test.novoapps.org'))return 'Staging storage or learner origin is invalid.';
 if(!staging&&env.LEARNER_ORIGIN&&env.LEARNER_ORIGIN!=='https://courses.novoapps.org')return 'Invalid learner origin.';
 if(auth?.origin!=='https://api'+suffix||cms?.origin!=='https://cms'+suffix||platform?.origin!=='https://app'+suffix||preview?.origin!==cms?.origin)return 'Hosted application origins are invalid.';
 if(requestUrl&&new URL(requestUrl).origin!==auth?.origin)return 'Request host does not match the hosted API origin.';
 return null;
}