'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell } from 'lucide-react';
import { countUnreadNotifications, subscribeToNotifications } from '@/lib/queries/notifications';
import { useAuthStore } from '@/stores/auth-store';
import { useSchoolLanguage } from '@/components/school/SchoolUI';
import hud from './CampusHud.module.css';

/** The plaza has no top navigation, so a teacher's reply or a booking update shows up here. */
export function PlazaBell({ className }: { className: string }) {
  const { t } = useSchoolLanguage();
  const userId = useAuthStore(state => state.user?.id);
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    const refresh = () => { void countUnreadNotifications(userId).then(count => { if (active) setUnread(count); }).catch(() => {}); };
    refresh();
    const unsubscribe = subscribeToNotifications(userId, () => setUnread(count => count + 1));
    // Coming back to the tab after reading messages elsewhere clears the dot.
    window.addEventListener('focus', refresh);
    return () => { active = false; unsubscribe(); window.removeEventListener('focus', refresh); };
  }, [userId]);

  const label = unread > 0 ? t(`Notifications · ${unread} new`, `알림 · 새 알림 ${unread}개`) : t('Notifications', '알림');
  return <Link href="/notifications" prefetch={false} className={className} style={{ position: 'relative' }} aria-label={label} title={label} data-plaza-bell={unread}>
    <Bell size={18} aria-hidden />
    {unread > 0 && <i className={hud.dot} aria-hidden />}
  </Link>;
}
