'use client';

import { useEffect, useState } from 'react';
import { ShieldCheck, ShieldOff } from 'lucide-react';
import { useUiLanguage } from '@/lib/i18n/language';
import { actionClass, fieldClass } from '@/components/shared/ServicePage';
import { createClient } from '@/lib/supabase/client';
import { ADMIN_GRADES, type AdminGrade } from '@/lib/admin';

type Role = { /** Their grade, when they are an administrator. */ grade: AdminGrade | null; /** Whether the signed-in administrator (an owner) may give, take back or change rights. */ canManage: boolean; admin: boolean; /** An administrator by their own address or role: not changed here. */ fixed: boolean; self: boolean; /** An approved teacher. */ teacher: boolean };

/**
 * On a teacher's member page: whether they are an administrator, and giving or taking back those rights. Only an
 * approved teacher can be given them; the reason is asked for and written to the change history.
 */
export function AdminRoleSetting({ memberId, name }: { memberId: string; name: string }) {
  const { t } = useUiLanguage();
  const [role, setRole] = useState<Role | null>(null), [asking, setAsking] = useState(false), [reason, setReason] = useState(''), [busy, setBusy] = useState(false), [note, setNote] = useState(''), [bad, setBad] = useState(false);
  const [grade, setGrade] = useState<AdminGrade | null>(null), [gradeReason, setGradeReason] = useState('');
  useEffect(() => {
    let live = true;
    void createClient().rpc('admin_role', { p_id: memberId }).then(({ data, error }) => {
      if (!live) return;
      if (error || !data) { setBad(true); setNote(t('The administrator rights could not be loaded.', '관리자 권한 정보를 불러오지 못했습니다.')); } else setRole(data as Role);
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memberId]);
  async function save() {
    if (busy || !role || reason.trim().length < 3) return;
    const on = !role.admin;
    setBusy(true); setNote(''); setBad(false);
    const { data, error } = await createClient().rpc('admin_role_set', { p_id: memberId, p_on: on, p_reason: reason.trim() });
    setBusy(false);
    if (error || !data) { setBad(true); setNote(on ? t('The rights could not be given. Only an approved teacher whose account is not restricted can be an administrator.', '권한을 주지 못했습니다. 승인된 쌤이고 이용 제한이 없는 계정만 관리자가 될 수 있습니다.') : t('The rights could not be taken back.', '권한을 회수하지 못했습니다.')); return; }
    setRole(data as Role); setAsking(false); setReason('');
    setNote(on ? t(name + ' is now an administrator. The admin menu appears the next time they open the site.', name + ' 쌤에게 관리자 권한을 주었습니다. 다음에 사이트를 열면 관리자 메뉴가 보입니다.') : t('The administrator rights were taken back.', '관리자 권한을 회수했습니다.'));
  }
  async function saveGrade() {
    if (busy || !role || !grade || grade === role.grade || gradeReason.trim().length < 3) return;
    setBusy(true); setNote(''); setBad(false);
    const { data, error } = await createClient().rpc('admin_grade_set', { p_id: memberId, p_grade: grade, p_reason: gradeReason.trim() });
    setBusy(false);
    if (error || !data) { setBad(true); setNote(t('The grade could not be changed.', '등급을 바꾸지 못했습니다.')); return; }
    setRole(data as Role); setGrade(null); setGradeReason('');
    setNote(t('The grade was changed. It applies the next time they open the console.', '등급을 바꿨습니다. 다음에 관리 화면을 열 때부터 적용됩니다.'));
  }
  const reasonId = 'admin-role-reason-' + memberId;
  const locked = !!role && (!role.canManage || role.self || role.fixed || (!role.admin && !role.teacher));
  return <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4" data-admin-role={role ? (role.admin ? 'on' : 'off') : undefined}>
    <div className="flex flex-wrap items-center gap-3">
      <h3 className="font-bold">{t('Administrator rights', '관리자 권한')}</h3>
      {role && <span className={'inline-flex min-h-7 items-center gap-1 rounded-full px-3 text-xs font-bold ' + (role.admin ? 'bg-primary text-white' : 'bg-slate-200 text-slate-700')}>
        {role.admin ? <ShieldCheck size={14} aria-hidden /> : <ShieldOff size={14} aria-hidden />}{role.admin ? (role.grade ? t(ADMIN_GRADES[role.grade].label[0], ADMIN_GRADES[role.grade].label[1]) : t('Administrator', '관리자')) : t('Not an administrator', '관리자 아님')}</span>}
    </div>
    <p className="text-xs text-slate-500">{t('An administrator opens the parts of this console their grade allows. Only an approved teacher can be given the rights, only an owner gives them, and a new administrator starts as “Members and lessons”.', '관리자는 등급이 허용하는 메뉴만 쓸 수 있습니다. 승인된 쌤에게만, 최고 관리자만 줄 수 있고, 새 관리자는 “회원·수업 담당”으로 시작합니다.')}</p>
    {!role && !note && <p role="status" className="text-sm text-slate-500">{t('Loading…', '불러오는 중…')}</p>}
    {role?.admin && role.grade && <p className="text-xs text-slate-600" data-admin-grade-now={role.grade}>{t(ADMIN_GRADES[role.grade].does[0], ADMIN_GRADES[role.grade].does[1])}</p>}
    {role && locked && <p className="text-sm text-slate-600">{!role.canManage ? t('Only an owner changes administrator rights and grades.', '관리자 권한과 등급은 최고 관리자만 바꿀 수 있습니다.') : role.self ? t('Your own rights cannot be changed here.', '내 권한은 여기서 바꿀 수 없습니다.')
      : role.fixed ? t('This is a founding administrator account and cannot be changed here.', '기본 관리자 계정이라 여기서 바꿀 수 없습니다.')
      : t('The rights can be given once this teacher’s application is approved.', '쌤 심사가 승인된 뒤에 권한을 줄 수 있습니다.')}</p>}
    {role && !locked && !asking && <button type="button" className={role.admin ? 'min-h-11 rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50' : actionClass} onClick={() => { setAsking(true); setNote(''); setBad(false); }} data-admin-role-ask="">
      {role.admin ? t('Take back administrator rights', '관리자 권한 회수') : t('Give administrator rights', '관리자 권한 주기')}</button>}
    {role && !locked && asking && <form className="space-y-3 rounded-lg border border-slate-200 bg-white p-3" onSubmit={event => { event.preventDefault(); void save(); }}>
      <p className="text-sm font-semibold">{role.admin ? t('Take the administrator rights back from ' + name + '?', name + ' 쌤의 관리자 권한을 회수할까요?') : t('Give ' + name + ' administrator rights?', name + ' 쌤에게 관리자 권한을 줄까요?')}</p>
      <label className="block text-sm" htmlFor={reasonId}>{t('Reason (kept in the change history)', '사유 (관리 변경 이력에 남습니다)')}</label>
      <textarea id={reasonId} required minLength={3} maxLength={500} rows={2} className={fieldClass} value={reason} onChange={event => setReason(event.target.value)} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={actionClass} disabled={busy || reason.trim().length < 3} data-admin-role-save="">{busy ? t('Saving…', '저장 중…') : role.admin ? t('Take back', '회수하기') : t('Give rights', '권한 주기')}</button>
        <button type="button" className="min-h-11 rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold hover:bg-slate-50" disabled={busy} onClick={() => { setAsking(false); setReason(''); }}>{t('Cancel', '취소')}</button>
      </div>
    </form>}
    {role && !locked && role.admin && !asking && <form className="space-y-3 rounded-lg border border-slate-200 bg-white p-3" onSubmit={event => { event.preventDefault(); void saveGrade(); }} data-admin-grade-form="">
      <label className="block text-sm font-semibold" htmlFor={'admin-grade-' + memberId}>{t('Grade', '관리자 등급')}</label>
      <select id={'admin-grade-' + memberId} className={fieldClass} value={grade ?? role.grade ?? 'support'} onChange={event => setGrade(event.target.value as AdminGrade)}>
        {(Object.keys(ADMIN_GRADES) as AdminGrade[]).map(id => <option key={id} value={id}>{t(ADMIN_GRADES[id].label[0], ADMIN_GRADES[id].label[1])} — {t(ADMIN_GRADES[id].does[0], ADMIN_GRADES[id].does[1])}</option>)}
      </select>
      {grade && grade !== role.grade && <>
        <label className="block text-sm" htmlFor={'admin-grade-reason-' + memberId}>{t('Reason (kept in the change history)', '사유 (관리 변경 이력에 남습니다)')}</label>
        <textarea id={'admin-grade-reason-' + memberId} required minLength={3} maxLength={500} rows={2} className={fieldClass} value={gradeReason} onChange={event => setGradeReason(event.target.value)} />
        <button type="submit" className={actionClass} disabled={busy || gradeReason.trim().length < 3} data-admin-grade-save="">{busy ? t('Saving…', '저장 중…') : t('Change grade', '등급 바꾸기')}</button>
      </>}
    </form>}
    {note && <p role={bad ? 'alert' : 'status'} className={'text-sm ' + (bad ? 'text-error' : 'text-primary')}>{note}</p>}
  </section>;
}
