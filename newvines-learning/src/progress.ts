import type {Edition} from './catalog';
import type {LessonResume} from './pwa/lessonResume';

export type Position=Pick<LessonResume,'pageId'|'blockId'|'showAll'|'mode'>;
export type Progress={
 profile:string;scope:string;completed:string[];
 positions:Record<string,Position & {version:string}>;
};
export type Change={position:Position}|{pageId:string;complete:boolean};
export function progressKey(profile:string,e:Edition){
 return [profile,JSON.stringify([e.providerId,e.courseId,e.moduleId])];
}
export function restore(row:Progress|undefined,e:Edition,pages:string[]){
 const completed=Array.from(new Set(row?.completed.filter(id=>pages.includes(id))??[]));
 const position=row?.positions[e.id];
 if(!position||!pages.includes(position.pageId))return {completed,resume:null};
 const same=position.version===e.contentVersion;
 const resume:LessonResume={
  schema:1,pageId:position.pageId,mode:position.mode,audience:'individual',presenting:false,
  blockId:same?position.blockId:null,showAll:same&&position.showAll,
  showPrompt:false,reflected:false,voiceOverride:null
 };
 return {completed,resume};
}
export function changeProgress(row:Progress,e:Edition,change:Change):Progress{
 if('position' in change)return {...row,positions:{...row.positions,
  [e.id]:{...change.position,version:e.contentVersion}}};
 const completed=new Set(row.completed);
 if(change.complete)completed.add(change.pageId);
 else completed.delete(change.pageId);
 return {...row,completed:[...completed]};
}
