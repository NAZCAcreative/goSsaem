import { createClient } from '@/lib/supabase/client';
import { isLocalStudentPreview } from '@/lib/local-student-test';

export type NotificationRow = {
  id: string;
  type: 'lesson_reminder' | 'booking_status' | 'chat_message' | 'payment' | 'settlement';
  title: string;
  body: string | null;
  linkUrl: string | null;
  isRead: boolean;
  createdAt: string;
};

const TYPE_ICON: Record<NotificationRow['type'], string> = {
  lesson_reminder: 'notifications_active',
  booking_status: 'event_available',
  chat_message: 'chat_bubble',
  payment: 'payments',
  settlement: 'account_balance_wallet',
};

export function iconForNotification(type: NotificationRow['type']) {
  return TYPE_ICON[type] ?? 'notifications';
}

export async function listNotifications(userId: string, limit = 20, page = 1): Promise<NotificationRow[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('notifications')
    .select('id, type, title, body, link_url, is_read, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false }).range((page - 1) * limit, page * limit - 1);

  if (error) throw new Error(error.message);

  return (data ?? []).map((row) => ({
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body,
    linkUrl: row.link_url,
    isRead: row.is_read,
    createdAt: row.created_at,
  }));
}

export async function countUnreadNotifications(userId: string): Promise<number> {
  const supabase = createClient();
  const { count, error } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('is_read', false);

  if (error) throw new Error(error.message);
  return count ?? 0;
}

export async function markAllNotificationsRead(userId: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.from('notifications').update({ is_read: true }).eq('user_id', userId).eq('is_read', false);
  if (error) throw new Error(error.message);
}

export async function markNotificationRead(id: string): Promise<void> {
  const { error } = await createClient().from('notifications').update({ is_read: true }).eq('id', id).eq('is_read', false);
  if (error) throw new Error(error.message);
}

/**
 * How often a page that is being looked at asks for new notifications: every ten seconds, so a message or a booking
 * is announced almost as it happens. One small question answered from an index; a page nobody is looking at does not ask.
 */
const NOTIFICATION_PACE = 10_000;
type Watch = { listeners: Set<(notification: NotificationRow) => void>; stop: () => void };
const watches = new Map<string, Watch>();

/**
 * Tells of each new notification of this person. It asks the database every ten seconds (and when the page is looked at
 * again) instead of holding a live line open: a live line for every signed-in person is what the service runs out of
 * first, and those lines are kept for chat, classrooms and video. Every part of a page that listens shares one asking.
 */
export function subscribeToNotifications(userId: string, onInsert: (notification: NotificationRow) => void) {
  // The read-only local fixture has no incoming notifications.
  if (typeof window !== 'undefined' && isLocalStudentPreview(window.location)) return () => {};
  let watch = watches.get(userId);
  if (!watch) {
    const listeners = new Set<(notification: NotificationRow) => void>(), supabase = createClient();
    let since = new Date().toISOString(), busy = false, gone = false;
    const ask = async () => {
      if (busy || gone || document.visibilityState !== 'visible') return;
      busy = true;
      try {
        const { data } = await supabase.from('notifications').select('id, type, title, body, link_url, is_read, created_at')
          .eq('user_id', userId).gt('created_at', since).order('created_at', { ascending: true }).limit(20);
        for (const row of data ?? []) {
          since = row.created_at;
          const told: NotificationRow = { id: row.id, type: row.type, title: row.title, body: row.body, linkUrl: row.link_url, isRead: row.is_read, createdAt: row.created_at };
          if (!gone) listeners.forEach(listen => listen(told));
          // A new chat message: the menus' count of unread messages is taken again (see useUnreadMessages).
          if (row.type === 'chat_message') window.dispatchEvent(new Event('gossaem:unread-changed'));
        }
      } catch { /* Asked again at the next turn. */ } finally { busy = false; }
    };
    // Not everyone at the same second: each page keeps its own beat.
    const timer = window.setInterval(() => void ask(), NOTIFICATION_PACE + Math.round(Math.random() * 2000));
    const back = () => { if (document.visibilityState === 'visible') void ask(); };
    document.addEventListener('visibilitychange', back); window.addEventListener('focus', back);
    watch = { listeners, stop: () => { gone = true; window.clearInterval(timer); document.removeEventListener('visibilitychange', back); window.removeEventListener('focus', back); } };
    watches.set(userId, watch);
  }
  const mine = watch;
  mine.listeners.add(onInsert);
  return () => {
    mine.listeners.delete(onInsert);
    if (!mine.listeners.size) { mine.stop(); if (watches.get(userId) === mine) watches.delete(userId); }
  };
}
