import test from 'node:test';
import assert from 'node:assert/strict';
import {changeProfiles,learnerId} from '../src/profiles.ts';

test('learner identifiers use UUIDv7 version, timestamp and variant with independent random bits',()=>{
 const ids=new Set(Array.from({length:100},()=>learnerId(0x019123456789)));
 assert.equal(ids.size,100);
 for(const id of ids)assert.match(id,/^01912345-6789-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});
test('renaming preserves identity and deletion never reassigns the original ID',()=>{
 const first=changeProfiles([],{kind:'add',name:' Blue   tree '});
 assert.equal(first[0].name,'Blue tree');
 const id=first[0].id;
 const both=changeProfiles(first,{kind:'add',name:'Oak'});
 const renamed=changeProfiles(both,{kind:'rename',id,name:'Pine'});
 assert.deepEqual(renamed,[{name:'Pine',id},both[1]]);
 const left=changeProfiles(renamed,{kind:'remove',id});
 assert.deepEqual(left,[both[1]]);
 assert.throws(()=>changeProfiles(left,{kind:'rename',id,name:'Lost'}),/missing/);
 assert.notEqual(changeProfiles(left,{kind:'add',name:'Pine'})[1].id,id);
});
test('shared roster rejects ambiguous duplicates, blank, hidden and overlong nicknames',()=>{
 for(const name of ['Guest','invitado'])assert.throws(()=>changeProfiles([],{kind:'add',name}),/duplicate/);
 const first=changeProfiles([],{kind:'add',name:'Árbol'});
 assert.throws(()=>changeProfiles(first,{kind:'add',name:'  a\u0301rbol '}),/duplicate/);
 for(const name of ['   ','a'.repeat(33),'\u202e','\0'])
  assert.throws(()=>changeProfiles(first,{kind:'add',name}),/invalid/);
});
