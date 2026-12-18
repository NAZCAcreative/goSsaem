'use client';

import { UiCopy } from '@/lib/i18n/UiCopy';
import Link from "next/link";
import type { ReactNode } from "react";

export function ServicePage({
  title,
  description,
  back,
  children,
}: {
  title: ReactNode;
  description?: string;
  /** The page this one was opened from, shown as the way back above the title. */
  back?: { href: string; label: string };
  children: ReactNode;
}) {
  return (
    <UiCopy><main className="mx-auto w-full max-w-5xl space-y-6 px-container-margin pb-32 pt-8 text-on-surface">
      <div>
        {back && <Link href={back.href} data-page-back="" className="-ml-2 mb-2 inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-primary hover:bg-surface-container">
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">chevron_left</span>{back.label}</Link>}
        <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
        {description && (
          <p className="mt-3 leading-relaxed text-on-surface-variant">
            {description}
          </p>
        )}
      </div>
      {children}
      <nav
        aria-label="서비스 안내"
        className="flex flex-wrap gap-x-5 gap-y-2 border-t border-outline-variant/30 pt-6 text-sm text-primary"
      >
        <Link className="inline-flex min-h-11 items-center" href="/guide">
          이용 안내
        </Link>
        <Link
          className="inline-flex min-h-11 items-center"
          href="/policies/terms"
        >
          이용약관
        </Link>
        <Link
          className="inline-flex min-h-11 items-center"
          href="/policies/privacy"
        >
          개인정보
        </Link>
        <Link
          className="inline-flex min-h-11 items-center"
          href="/policies/refunds"
        >
          취소·환불
        </Link>
        <Link className="inline-flex min-h-11 items-center" href="/support">
          고객센터
        </Link>
      </nav>
    </main></UiCopy>
  );
}
