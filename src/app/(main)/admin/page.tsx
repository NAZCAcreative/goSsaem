import { UiCopy } from '@/lib/i18n/UiCopy';
import { Suspense } from 'react';
import { AdminConsole } from '@/components/features/admin/AdminConsole';

export default function AdminPage() {
  return <UiCopy><Suspense fallback={<p className="p-8">관리자 화면을 불러오는 중...</p>}><AdminConsole /></Suspense></UiCopy>;
}
