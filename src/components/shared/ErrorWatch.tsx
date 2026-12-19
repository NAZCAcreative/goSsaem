'use client';

import { useEffect } from 'react';
import { noteError, sendWaitingErrors } from '@/lib/errorLog';

/** Errors nothing else caught, anywhere on the site, are written down for the administrators. Shows nothing. */
export function ErrorWatch() {
  useEffect(() => {
    const broke = (event: ErrorEvent) => noteError('script', event.error ?? event.message, event.error ?? `${event.filename ?? ''}:${event.lineno ?? ''}`);
    const refused = (event: PromiseRejectionEvent) => noteError('script', event.reason instanceof Error ? event.reason : String((event.reason as { message?: unknown } | null)?.message ?? event.reason ?? ''), event.reason);
    void sendWaitingErrors();
    window.addEventListener('error', broke);
    window.addEventListener('unhandledrejection', refused);
    return () => { window.removeEventListener('error', broke); window.removeEventListener('unhandledrejection', refused); };
  }, []);
  return null;
}
