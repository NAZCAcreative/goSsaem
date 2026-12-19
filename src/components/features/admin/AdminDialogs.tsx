'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';
import { useUiLanguage } from '@/lib/i18n/language';

import { useAlertState } from '@/components/shared/AlertDialog';

import { useEffect, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { AdminLessonDetail } from './AdminLessonDetail';
import { TeacherQuickApproval } from './TeacherQuickApproval';
import { AdminTeacherChecks } from './AdminTeacherChecks';
import { AdminTeacherCredentials } from './AdminTeacherCredentials';
import { AdminTeacherProfile } from './AdminTeacherProfile';
import { AdminRoleSetting } from './AdminRoleSetting';
import { AdminMemberAbout } from './AdminMemberAbout';
import { adminAuthoredFields, adminDisplay, ADMIN_SECTIONS, DETAIL_LABELS, STATUS_LABELS, type AdminAction, type AdminMember, type AdminRow, type AdminSection } from '@/lib/admin';

export function AdminModal({ title, onClose, onBack, children, wide }: { title: string; onClose: () => void; /** Opened from another layer: a way back to it, beside the way out. */ onBack?: () => void; children: React.ReactNode; /** A teacher's application is read side by side: it gets a wider layer. */ wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { dialog?.close(); document.body.style.overflow = overflow; };
  }, []);
  return (
    <UiCopy><dialog ref={ref} aria-label={title} onCancel={(event) => { event.preventDefault(); (onBack ?? onClose)(); }} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }} className={`m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] ${wide ? 'max-w-5xl' : 'max-w-3xl'} overflow-y-auto`+"  rounded-2xl bg-white p-0 text-on-surface shadow-2xl backdrop:bg-black/40"}>
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b bg-white px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          {onBack && <button type="button" onClick={onBack} data-admin-back="" className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-bold text-white hover:bg-primary/90"><span className="material-symbols-outlined text-lg" aria-hidden="true">arrow_back</span>이전으로</button>}
          <h2 className="truncate text-lg font-bold">{title}</h2>
        </div>
        <button autoFocus type="button" onClick={onClose} aria-label="닫기" title="닫기" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 hover:bg-slate-100"><span className="material-symbols-outlined" aria-hidden="true">close</span></button>
      </div>
      <div className="space-y-6 p-4 sm:p-6">{children}</div>
    </dialog></UiCopy>
  );
}

/** Keys that hold an identifier: of no use at a glance, so they are folded away under the rest. */
const isIdKey = (key: string) => key === 'id' || key.endsWith('_id') || key.endsWith('_key') || key === 'payout_reference';

type FieldKind = 'money' | 'status' | 'person' | 'date' | 'rating' | 'text';
/** What a field is about, from its name: it decides the tile's colour and icon, so the eye finds money, people and dates at once. */
function fieldKind(key: string): FieldKind {
  if (key === 'rating') return 'rating';
  if (/amount|price|fee|discount_value|balance|total/.test(key)) return 'money';
  if (/status|verif|is_active|environment|type$|method$|mode$/.test(key)) return 'status';
  if (key.endsWith('_name') || key === 'name' || key === 'account_holder') return 'person';
  if (key.endsWith('_at') || /date|day$/.test(key)) return 'date';
  return 'text';
}
/** Good, waiting or bad, from the stored value of a status: the colour of its badge. Always shown with its words. */
function statusTone(value: unknown) {
  const raw = String(value);
  if (/paid|approved|active|completed|resolved|verified|confirmed|settled|true|success|published|attended/.test(raw) && !/un|not|in(active)/.test(raw)) return 'bg-emerald-100 text-emerald-800 ring-emerald-300';
  if (/fail|reject|cancel|refund|blocked|expired|error|absent|false|inactive/.test(raw)) return 'bg-red-100 text-red-800 ring-red-300';
  if (/pending|review|processing|waiting|open|requested|draft|needs/.test(raw)) return 'bg-amber-100 text-amber-800 ring-amber-300';
  return 'bg-slate-100 text-slate-700 ring-slate-300';
}

/**
 * One record, as a card: a coloured head with its title, state and main figure; under it each fact as a tile with an
 * icon and a colour for its kind (money, state, person, date); long text across the full width; and the identifiers
 * folded away at the bottom, to be opened when one is needed.
 */
function RecordFields({ row }: { row: Record<string, unknown> }) {
  const { t } = useUiLanguage();
  const all = Object.entries(row).filter(([key, value]) => DETAIL_LABELS[key] && value !== null && value !== '' && key !== 'avatar_url');
  const ids = all.filter(([key]) => isIdKey(key)), seen = all.filter(([key]) => !isIdKey(key));
  const head = seen.find(([key]) => key === 'title') ?? seen.find(([key]) => key === 'name');
  const state = seen.find(([key]) => key === 'status');
  const figure = seen.find(([key]) => key === 'amount') ?? seen.find(([key]) => key === 'price') ?? seen.find(([key]) => key === 'rating');
  const rest = seen.filter(entry => entry !== head && entry !== state && entry !== figure);
  const text = (key: string, value: unknown) => adminDisplay(key, value, row);
  const isLong = (shown: unknown) => typeof shown === 'string' && (shown.length > 40 || shown.includes('\n'));
  // Long writing goes in its own full-width group whatever its kind; a rating counts as state.
  const groupOf = (key: string, value: unknown) => isLong(text(key, value)) ? 'text' : fieldKind(key) === 'rating' ? 'status' : fieldKind(key);
  const groups = ([
    ['person', t('People', '관련 회원'), 'group', 'border-violet-100 bg-violet-50 text-violet-900', 'bg-violet-600 text-white'],
    ['money', t('Money', '금액'), 'payments', 'border-emerald-100 bg-emerald-50 text-emerald-900', 'bg-emerald-600 text-white'],
    ['status', t('State and handling', '상태 · 처리'), 'fact_check', 'border-sky-100 bg-sky-50 text-sky-900', 'bg-sky-600 text-white'],
    ['date', t('Dates', '일시'), 'event', 'border-amber-100 bg-amber-50 text-amber-900', 'bg-amber-500 text-white'],
    ['text', t('Details', '내용'), 'notes', 'border-slate-200 bg-slate-50 text-slate-900', 'bg-slate-600 text-white'],
  ] as const).map(([kind, title, icon, headLook, chip]) => { const items = rest.filter(([key, value]) => groupOf(key, value) === kind); return { kind, title, icon, head: headLook, chip, items, wide: kind === 'text' && items.some(([key, value]) => isLong(text(key, value))) }; }).filter(group => group.items.length > 0);
  if (!all.length) return <UiCopy><p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">표시할 내용이 없습니다.</p></UiCopy>;
  return <UiCopy><div className="space-y-4" data-record="">
    {(head || state || figure) && <div className="overflow-hidden rounded-2xl bg-gradient-to-br from-primary to-emerald-800 p-5 text-white shadow-md">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          {head && <><p className="text-xs font-semibold uppercase tracking-wide text-white/70">{DETAIL_LABELS[head[0]]}</p>
            <p translate={adminAuthoredFields.has(head[0]) ? 'no' : undefined} className="mt-1 whitespace-pre-wrap break-words text-2xl font-extrabold leading-tight sm:text-3xl [overflow-wrap:anywhere]">{text(head[0], head[1])}</p></>}
          {state && <p className="mt-3"><span className={'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold ring-1 ' + statusTone(state[1])}><span className="h-2 w-2 rounded-full bg-current" aria-hidden="true" />{text(state[0], state[1])}</span></p>}
        </div>
        {figure && <div className="shrink-0 rounded-xl bg-white/15 px-4 py-3 text-right backdrop-blur">
          <p className="text-xs font-semibold text-white/75">{DETAIL_LABELS[figure[0]]}</p>
          <p className="mt-0.5 text-3xl font-extrabold tabular-nums">{figure[0] === 'rating' ? <><span aria-hidden="true">{'★'.repeat(Math.max(0, Math.min(5, Math.round(Number(figure[1])))))}<span className="text-white/35">{'★'.repeat(5 - Math.max(0, Math.min(5, Math.round(Number(figure[1])))))}</span> </span>{text(figure[0], figure[1])}</> : text(figure[0], figure[1])}</p>
        </div>}
      </div>
    </div>}
    {/* The facts in groups, each under its own heading: who, money, state, when, and what was written. */}
    {groups.length > 0 && <div className="grid gap-4 sm:grid-cols-2" data-record-groups="">{groups.map(group => <section key={group.kind} className={'overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm ' + (group.wide ? 'sm:col-span-2' : '')} data-record-group={group.kind}>
      <h3 className={'flex items-center gap-2.5 border-b px-4 py-3 text-base font-extrabold ' + group.head}>
        <span className={'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ' + group.chip} aria-hidden="true"><span className="material-symbols-outlined text-lg">{group.icon}</span></span>{group.title}
      </h3>
      <dl className="divide-y divide-slate-100 px-4">{group.items.map(([key, value]) => {
        const shown = text(key, value), long = isLong(shown);
        return <div key={key} className={long ? 'py-3' : 'flex items-baseline justify-between gap-4 py-3'}>
          <dt className="shrink-0 text-sm font-medium text-slate-500">{DETAIL_LABELS[key]}</dt>
          <dd translate={adminAuthoredFields.has(key) ? 'no' : undefined} className={'min-w-0 whitespace-pre-wrap break-words text-slate-900 [overflow-wrap:anywhere] ' + (long ? 'mt-1.5 text-sm leading-relaxed' : 'text-right text-base font-bold')}>
            {fieldKind(key) === 'status' && !long ? <span className={'inline-flex rounded-full px-2.5 py-0.5 text-sm font-bold ring-1 ' + statusTone(value)}>{shown}</span> : shown}
          </dd>
        </div>;
      })}</dl>
    </section>)}</div>}
    {ids.length > 0 && <details className="group rounded-2xl border border-slate-200 bg-slate-50" data-record-ids="">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-4 text-sm font-semibold text-slate-600 [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-2"><span className="material-symbols-outlined text-lg" aria-hidden="true">fingerprint</span>ID 정보 <span className="rounded-full bg-slate-200 px-2 text-xs font-bold text-slate-600">{ids.length}</span></span>
        <span className="material-symbols-outlined text-lg transition-transform group-open:rotate-180" aria-hidden="true">expand_more</span>
      </summary>
      <dl className="divide-y divide-slate-200 border-t border-slate-200 px-4">{ids.map(([key, value]) => <div key={key} className="grid gap-0.5 py-2 text-xs sm:grid-cols-[120px_1fr]">
        <dt className="font-medium text-slate-500">{DETAIL_LABELS[key]}</dt><dd translate="no" className="break-all font-mono text-slate-700">{String(value)}</dd>
      </div>)}</dl>
    </details>}
  </div></UiCopy>;
}

export function AdminDetail({ row, section, rowAction, onClose, onBack, onAction, onRelated, onSaved }: {
  row: AdminRow; section: AdminSection; rowAction: AdminAction | null; onClose: () => void; onBack?: () => void; onAction: (action: AdminAction) => void;
  onRelated: (section: AdminSection, memberId: string, name: string) => void;
  onSaved: () => void;
}) {
  const memberMode = section === 'members' || section === 'students' || section === 'teachers' || section === 'teacher_pending';
  const [member, setMember] = useState<AdminMember | null>(null);
  // A badge decision is read back here; the dialog stays open.
  const [revision, setRevision] = useState(0);
  const reload = () => setRevision(value => value + 1);
  const [error, setError] = useAlertState<string>('');
  useEffect(() => {
    let cancelled = false;
    if (!memberMode) return;
    createClient().rpc('admin_member', { p_id: row.id }).then(({ data, error: loadError }) => {
      if (cancelled) return;
      if (loadError) setError('회원 정보를 불러오지 못했습니다. 다시 열어주세요.');
      else setMember(data as AdminMember);
    });
    return () => { cancelled = true; };
  }, [memberMode, row.id, setError, revision]);
  const button = 'min-h-11 rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold hover:bg-slate-50';
  /** A way on to something related (the student, the teacher, the history): it opens over this, with a way back. */
  const relate = 'inline-flex min-h-11 items-center justify-between gap-2 rounded-xl border-2 border-primary/30 bg-primary/5 px-4 py-2 text-left text-sm font-bold text-primary hover:border-primary hover:bg-primary/10';
  const arrow = <span className="material-symbols-outlined text-lg" aria-hidden="true">chevron_right</span>;
  const shortcut = 'flex min-h-16 items-center gap-3 rounded-2xl border-2 p-3 text-left text-sm shadow-sm transition-colors';
  const badge = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-sm';
  return (
    <UiCopy><AdminModal wide={!!member?.teacher} title={memberMode ? `${String(row.name)} 회원 상세` : section === 'lessons' ? '수업 상세·관리' : (ADMIN_SECTIONS.find(item=>item.id===section)?.label || '') + ' 상세'} onClose={onClose} onBack={onBack}>
      {error && <p role="alert" className="text-red-600">{error}</p>}
      {memberMode && !member && !error && <p role="status">회원 정보를 불러오는 중...</p>}
      {member && member.teacher && <>
        <AdminTeacherProfile member={member} />
        {member.application && <section className="space-y-3 rounded-xl border border-primary/20 bg-primary/5 p-4"><h3 className="font-bold">쌤 심사 · {adminDisplay('status', member.application.status)}</h3><RecordFields row={member.application} /><TeacherQuickApproval id={row.id} application={member.application} onSaved={onSaved} /><button className={button} onClick={() => onAction({ kind: 'teacher_review', id: row.id, title: '쌤 심사', description: String(member.profile.name) + ' · 승인 시 인증 배지가 표시됩니다.', data: { status: member.application!.status, feedback: member.application!.feedback, internal_note: member.application!.internal_note }, expected: { updated_at: member.application!.updated_at } })}>심사 결과 작성</button></section>}
        {member.teacher && <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4"><h3 className="font-bold">인증 배지 심사</h3><p className="text-xs text-slate-500">쌤 승인과 따로 판단합니다. 승인한 배지만 학생에게 보입니다.</p><AdminTeacherCredentials credentials={member.credentials ?? []} onSaved={reload} /></section>}
        {member.teacher && <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4"><h3 className="font-bold">신분증·개설 분야</h3><p className="text-xs text-slate-500">신분증은 관리자만 열 수 있습니다. 쌤 승인과 따로 판단합니다.</p><AdminTeacherChecks teacherId={row.id} /></section>}
        <AdminRoleSetting memberId={row.id} name={String(member.profile.name)} />
        <div className="flex flex-wrap gap-2">
          <button className={button} onClick={() => onAction({ kind: 'profile', id: row.id, title: '회원 정보 수정', description: String(member.profile.name), data: { name: member.profile.name, native_language: member.profile.native_language || '', korean_level: member.profile.korean_level }, expected: { updated_at: member.profile.updated_at } })}>회원 정보 수정</button>
          <button className={button} onClick={() => onAction({ kind: 'note', id: row.id, title: '관리 메모 수정', description: `${String(member.profile.name)} · 관리자만 볼 수 있는 메모`, data: { note: member.note }, expected: { updated_at: member.noteUpdatedAt } })}>관리 메모 작성</button>
          <button className={button} onClick={() => onAction({ kind: 'teacher_featured', id: row.id, title: '메인 화면 노출 설정', description: `${String(member.profile.name)} 쌤을 학생 홈 화면의 "오늘의 추천 쌤"에 노출할지 설정합니다.`, data: { featured_rank: (member.teacher as { featured_rank: number | null }).featured_rank }, expected: { featured_rank: (member.teacher as { featured_rank: number | null }).featured_rank } })}>메인 노출 설정</button>
        </div>
        <section><h3 className="mb-2 font-bold">관리 메모</h3><p className="whitespace-pre-wrap rounded-xl border p-4 text-sm">{member.note ? <span translate="no">{member.note}</span> : '등록된 관리 메모가 없습니다.'}</p></section>
        <section><h3 className="mb-2 font-bold">관련 활동</h3>

          <div className="flex flex-wrap gap-2">{([

            ['bookings', `예약 내역 · ${member.bookings}건 (학생)`], ['payments', '결제 내역'], ['reviews', `리뷰 · ${member.reviews}건`],

            ...(member.teacher ? [['lessons', `수업 상품 · ${member.lessons}개`], ['sessions', `수업 일정 · ${member.sessions}건`], ['settlements', '정산 내역'], ['withdrawals', '출금 요청']] : []), ['tickets', '신고·문의 내역'], ['audit', '관리 변경 이력'],

          ] as [AdminSection, string][]).map(([target, label]) => <button key={target} className={relate} onClick={() => onRelated(target, row.id, String(member.profile.name))}>{label}{arrow}</button>)}</div>

        </section>
        <details className="rounded-xl border border-slate-200 p-4"><summary className="min-h-11 cursor-pointer content-center text-sm font-semibold text-slate-600">원본 정보 전체 보기</summary>
          <section className="mt-3"><h3 className="font-bold">기본 정보</h3><RecordFields row={member.profile} /></section>
          <section className="mt-4"><h3 className="font-bold">쌤 정보</h3><RecordFields row={member.teacher} /></section>
        </details>
      </>}
      {member && !member.teacher && <>
        <AdminMemberAbout member={member} />
          <div className="flex flex-wrap gap-2">

            <button className={button} onClick={() => onAction({ kind: 'profile', id: row.id, title: '회원 정보 수정', description: String(member.profile.name), data: { name: member.profile.name, native_language: member.profile.native_language || '', korean_level: member.profile.korean_level }, expected: { updated_at: member.profile.updated_at } })}>회원 정보 수정</button>

            <button className={button} onClick={() => onAction({ kind: 'note', id: row.id, title: '관리 메모 수정', description: `${String(member.profile.name)} · 관리자만 볼 수 있는 메모`, data: { note: member.note }, expected: { updated_at: member.noteUpdatedAt } })}>관리 메모 작성</button>

          </div>
        <section><h3 className="mb-2 font-bold">관리 메모</h3><p className="whitespace-pre-wrap rounded-xl border p-4 text-sm">{member.note ? <span translate="no">{member.note}</span> : '등록된 관리 메모가 없습니다.'}</p></section>
        <section><h3 className="mb-2 font-bold">관련 활동</h3>

          <div className="flex flex-wrap gap-2">{([

            ['bookings', `예약 내역 · ${member.bookings}건 (학생)`], ['payments', '결제 내역'], ['reviews', `리뷰 · ${member.reviews}건`],

            ...(member.teacher ? [['lessons', `수업 상품 · ${member.lessons}개`], ['sessions', `수업 일정 · ${member.sessions}건`], ['settlements', '정산 내역'], ['withdrawals', '출금 요청']] : []), ['tickets', '신고·문의 내역'], ['audit', '관리 변경 이력'],

          ] as [AdminSection, string][]).map(([target, label]) => <button key={target} className={relate} onClick={() => onRelated(target, row.id, String(member.profile.name))}>{label}{arrow}</button>)}</div>

        </section>
        <details className="rounded-xl border border-slate-200 p-4"><summary className="min-h-11 cursor-pointer content-center text-sm font-semibold text-slate-600">원본 정보 전체 보기</summary><div className="mt-3"><RecordFields row={member.profile} /></div></details>
      </>}
      {section === 'lessons' && <AdminLessonDetail id={row.id} publish={rowAction} onPublish={onAction} onSaved={onSaved} />}
      {!memberMode && section !== 'lessons' && <>
        <RecordFields row={row} />
        {rowAction && <button className={button} onClick={() => onAction(rowAction)}>{rowAction.title}</button>}
        {section === 'tickets' && <div className="flex flex-wrap gap-2"><button className={button} onClick={() => onAction({ kind: 'support_ticket', id: row.id, title: '신고·문의 처리', description: String(row.title), data: { status: row.status, response: row.response, internal_note: row.internal_note }, expected: { updated_at: row.updated_at } })}>답변·처리 상태 변경</button><button className={button} onClick={() => onRelated('members', String(row.requester_id), String(row.requester_name))}>접수자 정보</button></div>}
        {section !== 'audit' && <section className="space-y-3" data-admin-related="">
          <h3 className="flex items-center gap-2 text-sm font-bold"><span className="material-symbols-outlined text-lg text-primary" aria-hidden="true">link</span>관련 정보 바로가기</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            {row.student_id ? <button className={shortcut + ' border-violet-200 bg-violet-50 hover:border-violet-400'} onClick={() => onRelated('students', String(row.student_id), String(row.student_name || '학생'))}><span className={badge + ' bg-violet-600'} aria-hidden="true"><span className="material-symbols-outlined text-xl">school</span></span><span className="min-w-0 flex-1"><span className="block text-xs font-semibold text-slate-500">학생 정보</span><span className="block truncate font-bold text-slate-900" translate="no">{String(row.student_name || '학생')}</span></span>{arrow}</button> : null}
            {row.teacher_id ? <button className={shortcut + ' border-emerald-200 bg-emerald-50 hover:border-emerald-400'} onClick={() => onRelated('teachers', String(row.teacher_id), String(row.teacher_name || '쌤'))}><span className={badge + ' bg-emerald-600'} aria-hidden="true"><span className="material-symbols-outlined text-xl">co_present</span></span><span className="min-w-0 flex-1"><span className="block text-xs font-semibold text-slate-500">쌤 정보</span><span className="block truncate font-bold text-slate-900" translate="no">{String(row.teacher_name || '쌤')}</span></span>{arrow}</button> : null}
            <button className={shortcut + ' border-amber-200 bg-amber-50 hover:border-amber-400'} onClick={() => onRelated('audit', row.id, String(row.title || row.code || '선택한 항목'))}><span className={badge + ' bg-amber-500'} aria-hidden="true"><span className="material-symbols-outlined text-xl">history</span></span><span className="min-w-0 flex-1"><span className="block text-xs font-semibold text-slate-500">이 항목의</span><span className="block font-bold text-slate-900">변경 이력</span></span>{arrow}</button>
          </div>
          <p className="text-xs text-slate-500">누르면 이 창 위에 열리고, 왼쪽 위 “이전으로”를 누르면 여기로 돌아옵니다.</p>
        </section>}
        {section === 'audit' && row.actor_id ? <button className={button} onClick={() => onRelated('members', String(row.actor_id), String(row.actor_name || '작업자'))}>작업자 정보</button> : null}
        {section === 'audit' && <div className="grid gap-6 sm:grid-cols-2"><section><h3 className="font-bold">변경 전</h3><RecordFields row={(row.before_data || {}) as Record<string, unknown>} /></section><section><h3 className="font-bold">변경 후</h3><RecordFields row={(row.after_data || {}) as Record<string, unknown>} /></section></div>}
      </>}
    </AdminModal></UiCopy>
  );
}

export function AdminActionDialog({ action, onClose, onSaved }: { action: AdminAction; onClose: () => void; onSaved: () => void }) {
  const [data, setData] = useState(action.data);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useAlertState<string>('');
  const input = 'mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary';
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving || reason.trim().length < 3) return;
    setSaving(true); setError('');
    try {
      const { error: saveError } = await createClient().rpc('admin_mutate', { p_action: action.kind, p_id: action.id, p_data: JSON.parse(JSON.stringify(data)), p_reason: reason.trim(), p_expected: JSON.parse(JSON.stringify(action.expected)) });
      if (saveError) {
        setError(saveError.code === '40001' ? '다른 작업에서 변경된 정보입니다. 창을 닫고 새로고침 후 다시 시도해주세요.' : saveError.code === '42501' ? '관리자 권한을 확인할 수 없습니다. 다시 로그인해주세요.' : '저장하지 못했습니다. 입력값을 확인하고 다시 시도해주세요.');
        return;
      }
      onSaved();
    } catch { setError('연결에 실패했습니다. 잠시 후 다시 시도해주세요.'); }
    finally { setSaving(false); }
  };
  return <UiCopy><AdminModal title={action.title} onClose={() => { if (!saving) onClose(); }}>
    <form onSubmit={save} className="space-y-5">
      <p translate={['profile', 'support_ticket'].includes(action.kind) ? 'no' : undefined} className="rounded-xl bg-slate-50 p-4 text-sm">{action.description}</p>
      {action.kind === 'profile' && <>
        <label className="block text-sm font-semibold">이름<input required maxLength={80} className={input} value={String(data.name)} onChange={(e) => setData({ ...data, name: e.target.value })} /></label>
        <label className="block text-sm font-semibold">모국어<input maxLength={80} className={input} value={String(data.native_language)} onChange={(e) => setData({ ...data, native_language: e.target.value })} /></label>
        <label className="block text-sm font-semibold">한국어 수준<select className={input} value={String(data.korean_level)} onChange={(e) => setData({ ...data, korean_level: e.target.value })}>{['beginner', 'elementary', 'intermediate', 'advanced', 'topik1', 'topik2'].map((value) => <option key={value} value={value}>{STATUS_LABELS[value]}</option>)}</select></label>
      </>}
      {(action.kind === 'teacher_review' || action.kind === 'support_ticket') && <>
        <label className="block text-sm font-semibold">처리 상태<select required className={input} value={String(data.status)} onChange={(e) => setData({ ...data, status: e.target.value })}>{(action.kind === 'teacher_review' ? ['review_pending', 'needs_changes', 'approved', 'review_rejected'] : ['ticket_open', 'ticket_processing', 'ticket_resolved']).map((status) => <option key={status} value={status}>{STATUS_LABELS[status]}</option>)}</select></label>
        {action.kind === 'teacher_review' ? <label className="block text-sm font-semibold">쌤에게 공개되는 심사 안내<textarea className={input} rows={4} maxLength={2000} required={['needs_changes', 'review_rejected'].includes(String(data.status))} minLength={['needs_changes', 'review_rejected'].includes(String(data.status)) ? 3 : undefined} value={String(data.feedback || '')} onChange={(e) => setData({ ...data, feedback: e.target.value })} /><span className="text-xs text-slate-500">보완 요청·반려 시 사유와 수정할 내용을 3자 이상 안내해주세요.</span></label> : <label className="block text-sm font-semibold">회원에게 공개되는 답변<textarea className={input} rows={6} maxLength={5000} required={data.status === 'ticket_resolved'} minLength={data.status === 'ticket_resolved' ? 3 : undefined} value={String(data.response || '')} onChange={(e) => setData({ ...data, response: e.target.value })} /><span className="text-xs text-slate-500">저장 즉시 고객센터 내 접수 내역에 표시됩니다. 처리 완료 시 답변은 필수입니다.</span></label>}
        <label className="block text-sm font-semibold">관리자 내부 메모<textarea className={input} rows={3} maxLength={2000} value={String(data.internal_note || '')} onChange={(e) => setData({ ...data, internal_note: e.target.value })} /><span className="text-xs text-slate-500">회원에게 공개되지 않습니다.</span></label>
      </>}
      {action.kind === 'note' && <label className="block text-sm font-semibold">관리 메모<textarea rows={6} maxLength={2000} className={input} value={String(data.note)} onChange={(e) => setData({ ...data, note: e.target.value })} /><span className="text-xs text-slate-500">{String(data.note).length}/2,000자 · 학생과 쌤에게 공개되지 않습니다.</span></label>}
      {action.kind === 'teacher_featured' && <>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={data.featured_rank != null} onChange={(e) => setData({ ...data, featured_rank: e.target.checked ? Number(data.featured_rank) || 1 : null })} />
          메인 화면 &quot;오늘의 추천 쌤&quot;에 노출
        </label>
        {data.featured_rank != null && <label className="block text-sm font-semibold">노출 순서 (작을수록 먼저 표시)<input type="number" min={1} max={999} required className={input} value={String(data.featured_rank)} onChange={(e) => setData({ ...data, featured_rank: Number(e.target.value) })} /></label>}
      </>}
      {action.kind === 'home_banner' && <>
        <label className="block text-sm font-semibold">태그 문구 (예: LIVE)<input maxLength={20} className={input} value={String(data.tag || '')} onChange={(e) => setData({ ...data, tag: e.target.value })} /></label>
        <label className="block text-sm font-semibold">제목<textarea required rows={2} maxLength={100} className={input} value={String(data.title)} onChange={(e) => setData({ ...data, title: e.target.value })} /><span className="text-xs text-slate-500">줄바꿈하면 화면에서 두 줄로 표시됩니다.</span></label>
        <label className="block text-sm font-semibold">버튼 문구<input required maxLength={30} className={input} value={String(data.cta_label)} onChange={(e) => setData({ ...data, cta_label: e.target.value })} /></label>
        <label className="block text-sm font-semibold">버튼 이동 경로<input required maxLength={200} className={input} value={String(data.cta_href)} onChange={(e) => setData({ ...data, cta_href: e.target.value })} placeholder="/student/search" /></label>
        <label className="block text-sm font-semibold">배경 이미지<select className={input} value={String(data.image_scene)} onChange={(e) => setData({ ...data, image_scene: e.target.value })}>{(['seoul', 'cafe', 'desk'] as const).map((scene) => <option key={scene} value={scene}>{STATUS_LABELS[scene]}</option>)}</select></label>
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={Boolean(data.is_active)} onChange={(e) => setData({ ...data, is_active: e.target.checked })} />메인 화면에 배너 노출</label>
      </>}
      <label className="block text-sm font-semibold">변경 사유<textarea required minLength={3} maxLength={500} rows={3} className={input} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="변경 이유를 3자 이상 입력해주세요." /></label>
      <p className="text-xs text-slate-500">저장하면 변경 전후 내용과 사유가 관리 변경 이력에 기록됩니다.</p>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <div className="grid grid-cols-2 gap-2 border-t pt-4 sm:flex sm:justify-end"><button type="button" disabled={saving} onClick={onClose} className="min-h-11 rounded-lg border px-5 text-sm disabled:opacity-50">취소</button><button type="submit" disabled={saving || reason.trim().length < 3} className="min-h-11 rounded-lg bg-primary px-5 text-sm font-bold text-white disabled:opacity-50">{saving ? '저장 중...' : '변경 저장'}</button></div>
    </form>
  </AdminModal></UiCopy>;
}
