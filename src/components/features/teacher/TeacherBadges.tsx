'use client';

import { BadgeCheck } from 'lucide-react';
import { useUiLanguage } from '@/lib/i18n/language';
import { CREDENTIALS, type TeacherBadge } from '@/lib/queries/teacherApplications';

/** The credentials an administrator has checked, as small chips beside a teacher's name. Nothing is drawn when there are none. */
export function TeacherBadges({ badges, className = '' }: { badges?: TeacherBadge[]; className?: string }) {
  const { t } = useUiLanguage();
  if (!badges?.length) return null;
  return <ul className={'flex flex-wrap gap-1.5 ' + className} aria-label={t('Verified credentials', '확인된 자격')}>
    {badges.map(badge => {
      const kind = CREDENTIALS[badge.kind];
      // The licence shows its grade; the other two keep to the short name, with the detail on hover.
      const grade = badge.kind === 'korean_teacher_license' && /^[123]급$/.test(badge.detail) ? ' ' + t('grade ' + badge.detail[0], badge.detail) : '';
      return <li key={badge.kind} title={badge.detail ? t(kind.en, kind.ko) + ' · ' + badge.detail : t(kind.en, kind.ko)}
        className="inline-flex items-center gap-1 rounded-full bg-primary-container px-2.5 py-1 text-xs font-semibold text-on-primary-container">
        <BadgeCheck size={14} aria-hidden />{t(kind.short.en, kind.short.ko)}{grade}
      </li>;
    })}
  </ul>;
}
