import type { ComponentChildren } from 'preact';
import { version as appVersion } from '../../package.json';
import { LessonPlayer } from '@novoapps/content-runtime';
import { useCallback, useEffect, useState } from 'preact/hooks';
import type { Course } from '../types';
import type { Edition } from '../catalog';
import {restore,type Position,type Change} from '../progress';
import {progress} from '../progressStore';



import { UpdateNotice } from './UpdateNotice';
import { appUpdates } from '../pwa/updates';
import { saveLessonResume, takeLessonResume, lessonResumeIdentity, type LessonResume } from '../pwa/lessonResume';


type Mode = 'self-paced' | 'guided';
type Audience = 'individual' | 'group';

type ViewerProps={course:Course;courseControls?:ComponentChildren;initialMode?:Mode;learner?:{id:string;edition:Edition}};
export function CourseViewer(props:ViewerProps){
  const {learner,course}=props;
  const [saved,setSaved]=useState<ReturnType<typeof restore>|null>();
  useEffect(()=>{
    if(!learner)return;
    let live=true;
    progress(learner.id,learner.edition)
      .then(row=>restore(row,learner.edition,course.module.pages.map(p=>p.id)))
      .then(data=>{if(live)setSaved(data);},()=>{if(live)setSaved(null);});
    return ()=>{live=false;};
  },[learner?.id,learner?.edition]);
  if(learner&&saved===undefined)return <main><p role="status">{course.language==='es'?'Abriendo perfil…':'Opening profile…'}</p></main>;
  return <Viewer {...props} saved={saved}/>;
}

function Viewer({course,courseControls,learner,saved,initialMode='self-paced'}:ViewerProps & {saved?:ReturnType<typeof restore>|null}) {
  const resumeCourseId=lessonResumeIdentity(course);
  const [resume, setResume] = useState(() => {
    if(learner)return saved?.resume??null;
    const handoff = takeLessonResume(resumeCourseId, course.language) ||
      (course.course_id==='FGMM'&&course.module.id==='FGMM-M01'&&course.language==='en'&&course.country.toLowerCase()==='global'&&(!course.provider||course.provider.id==='019a0640-0000-7000-8000-000000000001')?takeLessonResume(course.course_id,course.language):null);
    return handoff && course.module.pages.some(page => page.id === handoff.pageId) ? handoff : null;
  });
  const [mode, setMode] = useState<Mode>(resume?.mode || initialMode);
  const [audience, setAudience] = useState<Audience>(resume?.audience || (initialMode === 'guided' ? 'group' : 'individual'));
  const [pageId, setPageId] = useState(() => {
    const requested = !learner?course.module.pages.find(page => `#${page.id}` === location.hash):undefined;
    return resume?.pageId || requested?.id || (initialMode === 'guided' ? course.module.pages.find(page => page.guided)?.id : undefined) || course.module.pages[0]?.id;
  });
  const [presenting, setPresenting] = useState(resume?.presenting || false);
  const pages = course.module.pages;
  const index = Math.max(0, pages.findIndex(page => page.id === pageId));
  const page = pages[index];
  const es=course.language==='es';
  const [completed,setCompleted]=useState(saved?.completed??[]);
  const [failed,setFailed]=useState(saved===null);
  const [marking,setMarking]=useState(false);
  const done=completed.includes(pageId);
  const save=useCallback(async(change:Change)=>{
    if(!learner||!saved)return;
    try{
      const row=await progress(learner.id,learner.edition,change);
      setCompleted(restore(row,learner.edition,pages.map(p=>p.id)).completed);
      setFailed(false);
    }catch{setFailed(true);}
  },[learner?.id,learner?.edition,saved,pages]);
  const position=useCallback((value:Position)=>{void save({position:value});},[save]);
  const personal=audience==='individual'&&!presenting;
  const controls=learner?<>{courseControls}
    {failed&&<span role="alert" class="study-status">{es?'Progreso no guardado':'Progress not saved'}</span>}
    {!personal?<span class="study-status">{es?'Progreso en pausa':'Progress paused'}</span>:saved&&
      <button type="button" class="study-complete" disabled={marking} aria-pressed={done}
        onClick={()=>{setMarking(true);void save({pageId,complete:!done}).finally(()=>setMarking(false));}}>
        {done?(es?'✓ Completada':'✓ Completed'):(es?'Marcar completa':'Mark complete')} · {completed.length}/{pages.length}
      </button>}
  </>:courseControls;

  useEffect(() => {
    const fullscreen = () => { if (!document.fullscreenElement) setPresenting(false); };
    document.addEventListener('fullscreenchange', fullscreen);
    return () => document.removeEventListener('fullscreenchange', fullscreen);
  }, []);
  useEffect(() => {
    document.body.classList.toggle('presenter', presenting);
    return () => document.body.classList.remove('presenter');
  }, [presenting]);
  useEffect(() => {
    if (!page) return;
    const url=new URL(location.href);
    if(learner){
      // A shared browser reloads as Guest. Do not leave a learner's position in the URL.
      url.hash='';url.searchParams.delete('mode');
    }else{
      if(mode==='guided')url.searchParams.set('mode','guided');else url.searchParams.delete('mode');
      url.hash=page.id;
    }
    history.replaceState(null,'',url.pathname+url.search+url.hash);
  }, [page?.id, mode]);

  async function togglePresent() {
    if (presenting) {
      if (document.fullscreenElement && document.exitFullscreen) await document.exitFullscreen();
      setPresenting(false);
    } else {
      setPresenting(true);
      setAudience('group');
      try { await document.documentElement.requestFullscreen?.(); } catch { /* in-app presentation fallback */ }
    }
  }

  function changeMode() {
    setMode(mode === 'guided' ? 'self-paced' : 'guided');
  }

  if (!page) return <main><p>No Guided pages are available.</p><button onClick={() => setMode('self-paced')}>Self Paced</button></main>;

  return <LessonPlayer appVersion={appVersion} courseControls={controls} key={page.id} course={course} page={page} mode={mode} index={index} total={pages.length}
    onPosition={learner&&saved?position:undefined}
    resume={resume?.pageId === page.id ? resume : null}
    brandName={course.provider?.id==='019a0640-0000-7000-8000-000000000001'?'New Vines Learning':course.provider?.name||'New Vines Learning'} logo={course.provider?.id==='019a0640-0000-7000-8000-000000000001'||!course.provider?{src:typeof course.provider?.logo==='string'?course.provider.logo:'/assets/NVI-logo-clear.png',alt:'New Vines International'}:undefined} releaseNotice={<UpdateNotice/>} beforeUpdate={prepare => appUpdates.beforeUpdate(prepare)}
    onPrepareUpdate={state => {if(!learner)saveLessonResume(resumeCourseId, course.language, state);}}
    audience={audience} onAudience={() => setAudience(audience === 'group' ? 'individual' : 'group')}
    presenting={presenting} onPresent={() => void togglePresent()} onMode={changeMode}
    onNavigate={delta => { const target = pages[index + delta]; if (target) { setResume(null); setPageId(target.id); } }}/>;
}
