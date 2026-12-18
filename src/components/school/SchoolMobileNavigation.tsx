'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MY_ROOM } from '@/lib/campus/campus-menu';
import { openOverRoom, ROOM_PAGE_KEYS } from '@/components/campus/RoomPages';
import { LogIn } from 'lucide-react';
import { useStudentMenu } from '@/components/shared/StudentMenu';
import { useSchoolLanguage } from './SchoolUI';
import { useUnreadMessages } from '@/hooks/useUnreadMessages';
import styles from './SchoolMobileNavigation.module.css';

/** The student menu on a narrow screen: the same five entries as everywhere else, as tabs along the bottom. */
export default function SchoolMobileNavigation({ member, pending }: { member: boolean; /** Not yet known whether someone is signed in: the log-in tab waits. */ pending?: boolean }) {
  const { lang, t } = useSchoolLanguage();
  const menu = useStudentMenu(member), atHome = usePathname() === MY_ROOM, unread = useUnreadMessages();
  return <UiCopy><nav aria-label={t('Student menu', '학생 메뉴')} lang={lang} className={`global-bottom-nav ${styles.nav}`} data-student-tabs="">
    {/* In one's own room there is no tab for the room: one is already there. */}
    {menu.filter(item => !(atHome && item.key === 'me')).map(({ key, href, label, Icon, active }) => <Link key={key} href={href} prefetch={false} aria-current={active ? 'page' : undefined} aria-label={label} title={label}
      onClick={atHome && (ROOM_PAGE_KEYS as readonly string[]).includes(key) ? event => { event.preventDefault(); openOverRoom({ href, title: label }); } : undefined}>
      <Icon aria-hidden="true" size={21} strokeWidth={1.8} /><span>{label}</span>
      {key === 'chat' && unread > 0 && <b className={styles.badge} data-unread-messages="" aria-label={t(unread + ' unread', '안 읽은 메시지 ' + unread + '개')}>{unread > 99 ? '99+' : unread}</b>}</Link>)}
    {!member && !pending && <Link href="/login?role=student" aria-label={t('Log in', '로그인')} title={t('Log in', '로그인')}><LogIn aria-hidden="true" size={21} strokeWidth={1.8} /><span>{t('Log in', '로그인')}</span></Link>}
  </nav></UiCopy>;
}
