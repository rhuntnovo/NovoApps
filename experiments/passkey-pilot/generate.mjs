import { DatabaseSync } from 'node:sqlite';
import { getMigrations } from 'better-auth/db/migration';
import { passkey } from '@better-auth/passkey';
import { emailOTP } from 'better-auth/plugins';
import { mkdirSync, writeFileSync } from 'node:fs';
const database = new DatabaseSync(':memory:');
const plan = await getMigrations({database,rateLimit:{storage:'database',enabled:true},
  plugins:[passkey(), emailOTP({sendVerificationOTP:async()=>{throw Error()}})]});
mkdirSync('migrations',{recursive:true});
writeFileSync('migrations/0001_auth.sql',await plan.compileMigrations(),{flag:'wx'});
