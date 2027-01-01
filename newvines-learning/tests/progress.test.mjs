import assert from 'node:assert/strict';
import test from 'node:test';
import {progressKey,restore,changeProgress} from '../src/progress.ts';

const en={id:'english',providerId:'owner',courseId:'primary',moduleId:'module',contentVersion:'v1'};
const es={...en,id:'spanish'};
const empty={profile:'one',scope:progressKey('one',en)[1],completed:[],positions:{}};
const position={pageId:'page2',blockId:'b',showAll:true,mode:'self-paced'};
const pages=['page1','page2'];

test('keys separate people, providers, courses and modules, sharing only canonical scope',()=>{
 assert.deepEqual(progressKey('one',en),progressKey('one',es));
 assert.notDeepEqual(progressKey('one',en),progressKey('two',en));
 for(const field of ['providerId','courseId','moduleId'])
  assert.notDeepEqual(progressKey('one',en),progressKey('one',{...en,[field]:'other'}));
});
test('position is edition-specific, completion explicit, reversible and independent of mode',()=>{
 let data=changeProgress(empty,en,{position});
 assert.deepEqual(data.completed,[]);
 data=changeProgress(data,es,{position:{...position,mode:'guided',pageId:'page1'}});
 for(let i=0;i<2;i++)data=changeProgress(data,en,{pageId:'page2',complete:true});
 assert.deepEqual(restore(data,es,pages).completed,['page2']);
 assert.equal(restore(data,en,pages).resume.blockId,'b');
 assert.equal(restore(data,es,pages).resume.pageId,'page1');
 assert.equal(restore(data,en,pages).resume.mode,'self-paced');
 assert.equal(restore(data,es,pages).resume.mode,'guided');
 assert.deepEqual(changeProgress(data,es,{pageId:'page2',complete:false}).completed,[]);
});
test('releases retain surviving pages, discard old section positions and exclude deleted pages',()=>{
 const data=changeProgress(changeProgress(empty,en,{position}),en,{pageId:'page2',complete:true});
 const updated=restore(data,{...en,contentVersion:'v2'},pages);
 assert.equal(updated.resume.pageId,'page2');
 assert.equal(updated.resume.blockId,null);
 assert.equal(updated.resume.showAll,false);
 assert.deepEqual(updated.completed,['page2']);
 assert.deepEqual(restore(data,en,['page1']),{resume:null,completed:[]});
});
