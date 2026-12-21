'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';
import { SchoolLanguageSelect } from '@/components/school/SchoolUI';
import { LogoutButton } from './LogoutButton';
import { SchoolLogo } from './SchoolBrand';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { Home, Globe2, UserRound, BookOpen, FolderOpen, Share2, NotebookPen, ListChecks, Sprout, MessageCircle, Bell, ShieldCheck, Wallet, Star, ChevronDown } from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';
import { teacherNickname } from '@/lib/i18n/teacher-format';
import { MyLevelBadge } from '@/components/features/teacher/share/MyLevelBadge';
import { useTeacherWorldOpen } from '@/lib/sitePlaces';
import { CountBadge } from './CountBadge';
import { useUnreadMessages } from '@/hooks/useUnreadMessages';

type Item = { href: string; label: string; icon: typeof Home };
/** The side menu: a few entries, with related screens folded into one category each. */
const WORLD = '/teacher/world';
const fullMenu: (Item | { label: string; icon: typeof Home; items: Item[] })[] = [
  { href: '/teacher/home', label: '홈', icon: Home },
  { href: WORLD, label: '고쌤월드', icon: Globe2 },
  { label: '수업', icon: BookOpen, items: [
    { href: '/teacher/lessons', label: '수업 관리', icon: BookOpen },
    { href: '/teacher/students', label: '학생 노트', icon: NotebookPen },
    { href: '/teacher/materials', label: '내 자료실', icon: FolderOpen },
    { href: '/teacher/tasks', label: '할 일', icon: ListChecks },
  ] },
  { href: '/teacher/share', label: '자료 나눔', icon: Share2 },
  { label: '프로필·후기', icon: UserRound, items: [
    { href: '/teacher/profile', label: '내 프로필', icon: UserRound },
    { href: '/teacher/profile/reviews', label: '받은 후기', icon: Star },
    { href: '/teacher/growth', label: '경력 기록', icon: Sprout },
  ] },
  { href: '/teacher/settlement', label: '수익·정산', icon: Wallet },
];
const row = 'flex w-full items-center gap-3 rounded-xl px-4 text-sm font-semibold transition-colors';
const on = 'bg-gradient-to-r from-[#597757] to-[#436c51] text-white shadow-lg shadow-indigo-950/20';
const off = 'text-slate-200 hover:bg-white/10';

export function TeacherWorkspaceNavigation({ onNotifications, unreadCount, isAdmin }: { onNotifications: () => void; unreadCount: number; isAdmin: boolean }) {
  const pathname = usePathname();
  const user = useAuthStore(s => s.user);
  // GoSsaem World is in the menu only while the administrators have it open.
  const worldOpen = useTeacherWorldOpen(), unreadMessages = useUnreadMessages();
  const menu = worldOpen ? fullMenu : fullMenu.filter(entry => !('href' in entry && entry.href === WORLD));
  const links = menu.flatMap(entry => 'items' in entry ? entry.items : entry);
  const under = (href: string) => pathname === href || pathname.startsWith(href + '/');
  // The most specific entry wins: reviews live under the profile path but are their own screen.
  const current = links.filter(item => under(item.href)).sort((a, b) => b.href.length - a.href.length)[0]?.href;
  const home = menu.find(entry => 'items' in entry && entry.items.some(item => item.href === current))?.label;
  // The category holding the current screen is open; a category you open or close by hand stays that way until you move on.
  const [chosen, setChosen] = useState<{ at: string; label?: string }>();
  const open = chosen?.at === pathname ? chosen.label : home;
  const link = (item: Item, nested?: boolean) => <Link key={item.href} href={item.href} aria-current={item.href === current ? 'page' : undefined}
    className={`${row} ${nested ? 'min-h-11 pl-6 font-medium' : 'min-h-12'} ${item.href === current ? on : off}`}><item.icon size={nested ? 17 : 20} />{item.label}</Link>;
  return <UiCopy><>
    <aside data-teacher-nav="" className="fixed inset-y-0 left-0 z-[75] hidden w-56 flex-col bg-gradient-to-b from-[#254936] to-[#192f26] text-white lg:flex" aria-label="쌤 작업 공간">
      <Link href="/teacher/home" className="px-7 pb-7 pt-8">
        <SchoolLogo className="h-9 w-auto brightness-0 invert" />
        <span className="mt-2 block text-xs text-slate-300">쌤의 배움과 성장을 함께</span>
      </Link>
      <nav aria-label="쌤 작업 메뉴" className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3">{menu.map(entry => {
        if (!('items' in entry)) return link(entry);
        const expanded = open === entry.label;
        return <div key={entry.label}>
          <button type="button" aria-expanded={expanded} onClick={() => setChosen({ at: pathname, label: expanded ? undefined : entry.label })}
            className={`${row} min-h-12 ${!expanded && home === entry.label ? on : off}`}>
            <entry.icon size={20} />{entry.label}<ChevronDown size={16} className={`ml-auto transition-transform ${expanded ? 'rotate-180' : ''}`} />
          </button>
          {expanded && <div className="ml-6 mt-1 space-y-1 border-l border-white/15 pl-1">{entry.items.map(item => link(item, true))}</div>}
        </div>;
      })}</nav>
      <div className="space-y-1 border-t border-white/10 p-4">{isAdmin && <Link href="/admin" className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm text-[#dbe6c9]"><ShieldCheck size={19} />관리자</Link>}<Link href="/teacher/profile" className="flex min-h-11 items-center gap-3 px-3"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 font-bold text-[#dbe6c9]">{user?.name?.slice(0, 1)}</span><span className="min-w-0 truncate text-sm" translate="no">{teacherNickname(user?.name)}</span>{user && <MyLevelBadge owner={user.id} />}</Link></div>
    </aside>
    <header className="global-top-nav sticky top-0 z-[70] flex min-h-16 items-center justify-between border-b border-slate-200/60 bg-white/90 px-5 backdrop-blur lg:ml-56 lg:px-8">
      <Link href="/teacher/home" className="inline-flex min-h-11 items-center gap-3 text-sm font-semibold text-slate-600">
        <SchoolLogo className="h-8 w-auto lg:hidden" />
        <span className="hidden sm:inline">나의 쌤 작업 공간</span>
      </Link>
      <div className="flex items-center gap-1"><SchoolLanguageSelect /><LogoutButton /><button aria-label={unreadCount ? `알림 ${unreadCount}개` : "알림"} onClick={onNotifications} data-bell="" className="relative flex h-11 w-11 items-center justify-center rounded-lg hover:bg-primary-container"><Bell size={20} /><CountBadge count={unreadCount} /></button><Link href="/teacher/chat" aria-label={unreadMessages ? `메시지 ${unreadMessages}개` : "메시지"} data-message-icon="" className="relative flex h-11 w-11 items-center justify-center rounded-lg hover:bg-primary-container"><MessageCircle size={20} /><CountBadge count={unreadMessages} /></Link></div>
    </header>
    {/* The phone menu strip: chips large enough to read and press, slid sideways with a finger; the faded right edge says there is more. */}
    <div className="relative border-b border-slate-100 bg-white lg:hidden"><nav data-teacher-nav="" aria-label="쌤 추가 메뉴" className="flex gap-2 overflow-x-auto px-3 py-2 pr-8 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">{user && <Link href="/teacher/share" data-teacher-level="" aria-label="내 등급" className="inline-flex min-h-11 shrink-0 items-center"><MyLevelBadge owner={user.id} full className="!px-3 !py-2 !text-[13px]" /></Link>}{isAdmin && <Link href="/admin" data-teacher-admin="" className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-purple-200 bg-purple-50 px-4 text-[15px] font-bold text-purple-700"><ShieldCheck size={18} />관리자</Link>}{links.filter(item => ["/teacher/world", "/teacher/students", "/teacher/share", "/teacher/profile/reviews", "/teacher/tasks", "/teacher/growth", "/teacher/settlement"].includes(item.href)).map(item => <Link key={item.href} href={item.href} aria-current={pathname === item.href ? "page" : undefined} className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-[15px] ${pathname === item.href ? "border-primary bg-primary-container font-bold text-primary" : "border-slate-200 bg-slate-50 font-medium text-slate-700"}`}><item.icon size={18} />{item.label}</Link>)}</nav><span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-white to-transparent" /></div>
  </></UiCopy>;
}
