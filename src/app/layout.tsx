import type { Metadata, Viewport } from 'next';
import { Suspense } from 'react';
import './globals.css';
import { LanguageProvider } from '@/lib/i18n/language';
import { requestLanguage } from '@/lib/i18n/server';
import { Providers } from './providers';
import { BottomNavigation } from '@/components/shared/BottomNavigation';
import { TopNavigation } from '@/components/shared/TopNavigation';
import { ChatFab } from '@/components/shared/ChatFab';
import { ToastHost } from '@/components/shared/Toast';
import { ArrivalNotice } from '@/components/shared/ArrivalNotice';
import { AlertDialogHost } from '@/components/shared/AlertDialog';
import { TeacherWorkspaceFrame } from '@/components/shared/TeacherWorkspaceFrame';
import { AccountRestrictionNotice } from '@/components/shared/AccountRestrictionNotice';
import { PageLoading } from '@/components/shared/PageLoading';
import { RouteProgress } from '@/components/shared/RouteProgress';
import { ErrorWatch } from '@/components/shared/ErrorWatch';
import { PresencePing } from '@/components/shared/PresencePing';

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', interactiveWidget: 'resizes-content' };

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_ORIGIN || 'http://localhost:3000'),
  title: 'GoSsaem | Learn Korean',
  description: 'Korean language education platform for global learners',
  openGraph: {
    title: 'GoSsaem | Learn Korean',
    description: 'Find the right Korean teacher for you.',
    type: 'website',
    images: [{ url: '/img/gossaem_logo_han01_share.png', width: 1200, height: 630, alt: 'GoSsaem' }],
  },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const language = await requestLanguage();
  return (
    <html lang={language} data-design="gossaem" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: "try{document.documentElement.dataset.design=localStorage.getItem('gossaem-design-mode')==='classic'?'classic':'gossaem'}catch(e){}try{if(self!==top)document.documentElement.dataset.embedded=''}catch(e){}" }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
      </head>
      <body>
        <LanguageProvider initialLanguage={language}>
          <Providers>
            <Suspense fallback={null}><RouteProgress /></Suspense>
            <TopNavigation />
            <AccountRestrictionNotice />
            <TeacherWorkspaceFrame>
              <Suspense fallback={<PageLoading />}>{children}</Suspense>
            </TeacherWorkspaceFrame>
            <BottomNavigation />
            <ChatFab />
            <ToastHost />
            <ArrivalNotice />
            <ErrorWatch />
            <PresencePing />
          </Providers>
          <AlertDialogHost />
        </LanguageProvider>
      </body>
    </html>
  );
}
