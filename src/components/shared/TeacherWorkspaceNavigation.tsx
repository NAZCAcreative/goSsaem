'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';
import { SchoolLanguageSelect } from '@/components/school/SchoolUI';
import { LogoutButton } from './LogoutButton';
import { SchoolLogo } from './SchoolBrand';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, UserRound, BookOpen, FolderOpen, NotebookPen, ListChecks, Sprout, MessageCircle, Bell, ShieldCheck, Wallet, Star } from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';

const links = [
  { href: '/teacher/home', label: '홈', icon: Home },
  { href: '/teacher/profile', label: '내 페이지', icon: UserRound },
  { href: '/teacher/lessons', label: '수업 관리', icon: BookOpen },
  { href: '/teacher/students', label: '학생 노트', icon: NotebookPen },
  { href: '/teacher/profile/reviews', label: '후기 관리', icon: Star },
  { href: '/teacher/tasks', label: '할 일', icon: ListChecks },
  { href: '/teacher/materials', label: '자료실', icon: FolderOpen },
  { href: '/teacher/growth', label: '성장 기록', icon: Sprout },
  { href: '/teacher/settlement', label: '수익·정산', icon: Wallet },
];
export function TeacherWorkspaceNavigation({ onNotifications, unreadCount, isAdmin }: { onNotifications: () => void; unreadCount: number; isAdmin: boolean }) {
  const pathname = usePathname();
  const user = useAuthStore(s => s.user);
  return <UiCopy><>
    <aside className="fixed inset-y-0 left-0 z-[75] hidden w-56 flex-col bg-gradient-to-b from-[#254936] to-[#192f26] text-white lg:flex" aria-label="쌤 작업 공간">
      <Link href="/teacher/home" className="px-7 pb-7 pt-8">
        <SchoolLogo className="h-9 w-auto brightness-0 invert" />
        <span className="mt-2 block text-xs text-slate-300">쌤의 배움과 성장을 함께</span>
      </Link>
      <nav aria-label="쌤 작업 메뉴" className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3">{links.map(item => { const active = (pathname === item.href || pathname.startsWith(item.href + '/')) && !links.some(other => other.href !== item.href && other.href.startsWith(item.href + '/') && (pathname === other.href || pathname.startsWith(other.href + '/'))); return <Link key={item.href} href={item.href} aria-current={active ? 'page' : undefined} className={`flex min-h-12 items-center gap-3 rounded-xl px-4 text-sm font-semibold transition-colors ${active ? 'bg-gradient-to-r from-[#597757] to-[#436c51] text-white shadow-lg shadow-indigo-950/20' : 'text-slate-200 hover:bg-white/10'}`}><item.icon size={20} />{item.label}</Link>; })}</nav>
      <div className="space-y-1 border-t border-white/10 p-4"><button onClick={onNotifications} className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-sm hover:bg-white/10"><Bell size={19} />알림{unreadCount > 0 && <span className="h-2 w-2 rounded-full bg-[#f4bcc7]" />}</button><Link href="/teacher/chat" className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm hover:bg-white/10"><MessageCircle size={19} />메시지</Link>{isAdmin && <Link href="/admin" className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm text-[#dbe6c9]"><ShieldCheck size={19} />관리자</Link>}<Link href="/teacher/profile" className="mt-2 flex items-center gap-3 border-t border-white/10 px-3 pt-4"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 font-bold text-[#dbe6c9]">{user?.name?.slice(0, 1)}</span><span className="min-w-0 truncate text-sm"><span translate="no">{user?.name}</span> 쌤</span></Link></div>
    </aside>
    <header className="global-top-nav sticky top-0 z-[70] flex min-h-16 items-center justify-between border-b border-slate-200/60 bg-white/90 px-5 backdrop-blur lg:ml-56 lg:px-8">
      <Link href="/teacher/home" className="inline-flex min-h-11 items-center gap-3 text-sm font-semibold text-slate-600">
        <SchoolLogo className="h-8 w-auto lg:hidden" />
        <span className="hidden sm:inline">나의 쌤 작업 공간</span>
      </Link>
      <div className="flex items-center gap-1"><SchoolLanguageSelect /><LogoutButton /><button aria-label="알림" onClick={onNotifications} className="relative flex h-11 w-11 items-center justify-center rounded-lg hover:bg-primary-container"><Bell size={20} />{unreadCount > 0 && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#a86570]" />}</button><Link href="/teacher/chat" aria-label="메시지" className="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-primary-container"><MessageCircle size={20} /></Link></div>
    </header>
    <nav aria-label="쌤 추가 메뉴" className="flex gap-1 overflow-x-auto border-b border-slate-100 bg-white px-3 lg:hidden">{links.filter(item => ["/teacher/students", "/teacher/profile/reviews", "/teacher/tasks", "/teacher/growth", "/teacher/settlement"].includes(item.href)).map(item => <Link key={item.href} href={item.href} aria-current={pathname === item.href ? "page" : undefined} className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs ${pathname === item.href ? "bg-primary-container font-bold text-primary" : "text-slate-500"}`}><item.icon size={15} />{item.label}</Link>)}</nav>
  </></UiCopy>;
}
