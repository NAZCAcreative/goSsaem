'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSchoolLanguage } from '@/components/school/SchoolUI';
import { ProfileFlag } from '@/components/shared/ProfileFlag';
import { blockStudent, blockedKey, friendThreadsKey, loadBlocked } from '@/lib/campus/room-visit';
import styles from './SafetyActions.module.css';

/** The students the reader blocked, each with a way to take the block back. Nothing is shown when there are none. */
export function BlockedFriends() {
  const { t } = useSchoolLanguage(), queries = useQueryClient();
  const blocked = useQuery({ queryKey: blockedKey, queryFn: loadBlocked, staleTime: 60_000, retry: 1 });
  const [busy, setBusy] = useState<string | null>(null);
  if (!blocked.data?.length) return null;
  async function undo(id: string) {
    setBusy(id);
    if (await blockStudent(id, false)) await Promise.all([queries.invalidateQueries({ queryKey: blockedKey }), queries.invalidateQueries({ queryKey: friendThreadsKey })]);
    setBusy(null);
  }
  return <section className={styles.blocked} data-blocked-friends="" aria-label={t('Blocked friends', '차단한 친구')}>
    <h3>{t('Blocked friends', '차단한 친구')}</h3>
    <ul>{blocked.data.map(one => <li key={one.id}>
      <span><ProfileFlag flag={one.flag} symbolOnly /><b translate="no">{one.name}</b></span>
      <button type="button" onClick={() => void undo(one.id)} disabled={busy === one.id}>{busy === one.id ? t('Undoing…', '푸는 중…') : t('Unblock', '차단 풀기')}</button>
    </li>)}</ul>
  </section>;
}
