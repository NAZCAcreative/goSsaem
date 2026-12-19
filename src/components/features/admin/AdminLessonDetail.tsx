'use client';
import { useUiLanguage } from '@/lib/i18n/language';
import { UiCopy } from '@/lib/i18n/UiCopy';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { adminDisplay, type AdminAction } from '@/lib/admin';

const fields = {title:'수업명',description:'소개',category:'카테고리',level:'난이도',price:'가격',capacity:'정원'} as const;
type Field = keyof typeof fields;
type Lesson = Record<Field,string | number> & {id:string;teacher_id:string;updated_at:string;is_published:boolean;scheduling_mode:string;currency:string};
type Entry = {action:string;reason:string;actor:string;time:string;before:Record<string,unknown>|null;after:Record<string,unknown>|null};
type Detail = {lesson:Lesson;available:boolean;visible:boolean;sessions:{id:string;time:string;capacity:number;students:{name:string;status:string}[]}[];history:Entry[]};
const actions:Record<string,string> = {lesson_request:'수정 요청',lesson_submitted:'수정 제출',lesson_reviewed:'확인 완료',lesson_edit:'수업 정보 수정',lesson_published:'공개 상태 변경'};
const button='inline-flex min-h-11 items-center justify-center rounded-lg border px-4 py-2 text-sm font-semibold hover:bg-slate-50';
const primary='min-h-11 rounded-lg bg-primary px-5 py-2 text-sm font-bold text-white disabled:opacity-50';

export function AdminLessonDetail({id,publish,onPublish,onSaved}:{id:string;publish:AdminAction|null;onPublish:(a:AdminAction)=>void;onSaved:()=>void}) {
  const { t } = useUiLanguage();
  const [detail,setDetail]=useState<Detail|null>(null);
  const [revision,reload]=useState(0);
  const [mode,setMode]=useState('');
  const [reason,setReason]=useState('');
  const [error,setError]=useState('');
  const [saving,setSaving]=useState(false);
  useEffect(()=>{
    let active=true;
    createClient().rpc('admin_lesson_detail',{p_id:id}).then(({data,error})=>{
      if(!active)return;
      if(error)setError('수업 정보를 불러오지 못했습니다.');
      else setDetail(data as unknown as Detail);
    });
    return ()=>{active=false};
  },[id,revision]);
  if(!detail)return error?<UiCopy><p role="alert">{error} <button className={button} onClick={()=>{setError('');reload(v=>v+1)}}>다시 시도</button></p></UiCopy>:<UiCopy><p role="status">수업 정보를 불러오는 중…</p></UiCopy>;
  const {lesson:l,sessions,history}=detail;
  const workflow=history.find(h=>['lesson_request','lesson_submitted','lesson_reviewed'].includes(h.action))?.action;
  const confirmed=sessions.reduce((n,s)=>n+s.students.filter(p=>p.status==='confirmed').length,0);
  const status=!l.is_published?'비공개':!detail.visible?'쌤 비노출':detail.available?(l.scheduling_mode==='request'?'신청 접수 중':'예약 가능'):'예약 가능한 시간 없음';
  const selectMode=(value:string)=>{setMode(value);setReason('');setError('')};
  async function save(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(saving)return;
    const data=Object.fromEntries(new FormData(event.currentTarget).entries());
    setSaving(true);setError('');
    try {
      const result=await createClient().rpc('admin_lesson_change',{p_id:id,p_expected:l.updated_at,p_action:mode,p_reason:reason,p_data:JSON.parse(JSON.stringify(data))});
      if(result.error){setError(result.error.code==='40001'?'수업 정보가 변경됐습니다. 창을 다시 열어주세요.':result.error.code==='P0002'?'결제 대기 중인 예약이 있어 가격을 변경할 수 없습니다.':'저장하지 못했습니다. 입력값과 현재 처리 상태를 확인해주세요.');return}
      onSaved();
    }catch{setError('연결에 실패했습니다. 다시 시도해주세요.')}finally{setSaving(false)}
  }
  const tone=!l.is_published||!detail.visible?'bg-slate-200 text-slate-800':detail.available?'bg-emerald-100 text-emerald-800':'bg-amber-100 text-amber-900';
  const seats=sessions.reduce((n,s)=>n+s.capacity,0), taken=sessions.reduce((n,s)=>n+s.students.length,0);
  const facts:[string,string,string][]=[
    ['payments',t('Price','가격'),adminDisplay('price',l.price,l)],
    ['groups',t('Seats in a session','회차당 정원'),t(`${l.capacity}`,`${l.capacity}명`)],
    ['event',t('Upcoming sessions','예정 회차'),t(`${sessions.length}`,`${sessions.length}개`)],
    ['how_to_reg',t('Confirmed bookings','확정 예약'),t(`${confirmed}`,`${confirmed}건`)],
  ];
  return <UiCopy><>
    <section className="overflow-hidden rounded-2xl bg-gradient-to-br from-primary to-emerald-800 p-5 text-white shadow-md" data-lesson-head="">
      <div className="flex flex-wrap items-center gap-2">
        <span className={'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold '+tone}><span className="h-2 w-2 rounded-full bg-current" aria-hidden="true"/>{status}</span>
        <span className="text-xs text-white/75">오늘부터 14일 기준</span>
      </div>
      <h3 translate="no" className="mt-3 break-words text-2xl font-extrabold leading-tight sm:text-3xl">{l.title}</h3>
      <p className="mt-3 flex flex-wrap gap-2 text-sm font-semibold">{[l.category,l.level,l.scheduling_mode==='request'?'학생 신청형':'시간 확정형'].filter(Boolean).map((chip,i)=><span key={i} className="rounded-full bg-white/15 px-3 py-1">{chip}</span>)}</p>
    </section>
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4" data-lesson-facts="">{facts.map(([icon,label,value])=><div key={label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <dt className="flex items-center gap-1.5 text-xs font-semibold text-slate-500"><span className="material-symbols-outlined text-base text-primary" aria-hidden="true">{icon}</span>{label}</dt>
      <dd className="mt-1 text-xl font-extrabold tabular-nums text-slate-900">{value}</dd>
    </div>)}</dl>
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <h3 className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3 text-base font-extrabold"><span className="material-symbols-outlined text-lg text-slate-600" aria-hidden="true">notes</span>{t('Lesson introduction','수업 소개')}</h3>
      <p translate="no" className="whitespace-pre-wrap break-words px-4 py-3 text-sm leading-relaxed">{l.description||'—'}</p>
      {l.is_published && detail.visible && <p className="border-t border-slate-100 px-4 py-3"><a className={button} target="_blank" rel="noreferrer" href={'/teachers/'+l.teacher_id+'#lesson-'+id}>학생 화면 보기 ↗</a></p>}
    </section>
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" data-lesson-sessions="">
      <h3 className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-100 bg-amber-50 px-4 py-3 text-base font-extrabold text-amber-900"><span className="flex items-center gap-2"><span className="material-symbols-outlined text-lg" aria-hidden="true">event</span>{t('Upcoming sessions and bookings','예정 회차 · 예약 현황')}</span>
        <span className="text-sm font-bold">{t(`${taken} of ${seats} seats taken`,`전체 ${seats}석 중 ${taken}석 예약`)}</span></h3>
      {sessions.length===0 && <p className="px-4 py-6 text-center text-sm text-slate-500">예정된 회차가 없습니다.</p>}
      <ul className="divide-y divide-slate-100">{sessions.map(s=>{const full=s.students.length>=s.capacity;return <li key={s.id} className="px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <b className="text-base">{adminDisplay('created_at',s.time)}</b>
          <span className="flex items-center gap-2 text-sm font-bold"><span className="h-2.5 w-28 overflow-hidden rounded-full bg-slate-100" aria-hidden="true"><span className={'block h-full rounded-full '+(full?'bg-red-500':'bg-primary')} style={{width:Math.min(100,s.capacity?s.students.length/s.capacity*100:0)+'%'}}/></span>{t(`${s.students.length}/${s.capacity} seats`, `${s.students.length}/${s.capacity}명`)}{full && <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs text-red-800">정원 마감</span>}</span>
        </div>
        {s.students.length?<ul className="mt-2 flex flex-wrap gap-2 text-sm">{s.students.map((p,i)=><li key={i} className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1"><span translate="no" className="font-semibold">{p.name}</span> · {adminDisplay('status',p.status)}</li>)}</ul>:<p className="mt-1 text-sm text-slate-500">예약자가 없습니다.</p>}
      </li>})}</ul>
    </section>
    <details className="group rounded-2xl border border-slate-200 bg-slate-50"><summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-4 font-bold [&::-webkit-details-marker]:hidden"><span className="flex items-center gap-2"><span className="material-symbols-outlined text-lg" aria-hidden="true">history</span>{t(`Change history (${history.length})`, `변경 이력 ${history.length}건`)}</span><span className="material-symbols-outlined text-lg transition-transform group-open:rotate-180" aria-hidden="true">expand_more</span></summary>
      <div className="border-t border-slate-200 px-4">{history.length===0 && <p className="py-3 text-sm text-slate-500">{t('No changes yet.','변경 이력이 없습니다.')}</p>}
      {history.map((h,i)=><div key={i} className="border-b border-slate-200 py-2 text-sm last:border-0"><strong>{actions[h.action]||h.action}</strong> · <span translate="no">{h.actor}</span> · {adminDisplay('created_at',h.time)}<p><span translate="no">{h.reason}</span></p>
        {Object.entries({...fields,is_published:'공개 상태'}).filter(([key])=>h.before?.[key]!==h.after?.[key]).map(([key,label])=><p key={key} className="break-words">{label} · {adminDisplay(key,h.before?.[key])} → {adminDisplay(key,h.after?.[key])}</p>)}</div>)}</div>
    </details>
    {workflow && <p>최근 수정 요청 상태 · {actions[workflow]}</p>}
    {!mode?<div className="grid gap-2 border-t pt-4 sm:flex sm:flex-wrap sm:justify-end">
      {publish && <button className={button} onClick={()=>onPublish({...publish,description:publish.description + t(` Upcoming sessions: ${sessions.length}. Confirmed bookings: ${confirmed}.`, ` 예정 회차 ${sessions.length}개 · 확정 예약 ${confirmed}건.`)})}>{publish.title}</button>}
      {workflow!=='lesson_request' && <button className={button} onClick={()=>selectMode('lesson_request')}>쌤에게 수정 요청</button>}
      {workflow==='lesson_submitted' && <button className={button} onClick={()=>selectMode('lesson_reviewed')}>수정 확인 완료</button>}
      <button className={primary} onClick={()=>selectMode('lesson_edit')}>수업 정보 수정</button>
    </div>:<form onSubmit={save} className="space-y-3 border-t pt-4"><h3 className="font-bold">{actions[mode]}</h3>
      {mode==='lesson_edit' && <>{Object.entries(fields).map(([key,label])=><label key={key} className="block text-sm">{label}{key==='description'?<textarea name={key} defaultValue={l.description||''} className="block w-full rounded-lg border p-2"/>:<input name={key} defaultValue={l[key as Field]??''} required={key!=='level'} type={['price','capacity'].includes(key)?'number':'text'} min={key==='capacity'?1:0} className="block min-h-11 w-full rounded-lg border px-3"/>}</label>)}<p className="text-sm">정원은 새 회차에 적용됩니다. 이미 결제된 금액은 유지됩니다.</p></>}
      <label className="block text-sm">{mode==='lesson_request'?'쌤에게 전달할 수정 항목과 사유':'처리 사유'}<textarea required minLength={3} maxLength={500} value={reason} onChange={e=>setReason(e.target.value)} className="block w-full rounded-lg border p-2"/></label>
      {error && <p role="alert">{error}</p>}
      <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end"><button type="button" disabled={saving} className={button} onClick={()=>selectMode('')}>취소</button><button disabled={saving||reason.trim().length<3} className={primary}>{saving?'저장 중…':'저장'}</button></div>
    </form>}
  </></UiCopy>;
}
