import { UiCopy } from '@/lib/i18n/UiCopy';
import Image from 'next/image';
import Link from 'next/link';

export function SchoolLogo({ className, priority }: { className?: string; priority?: boolean }) {
  return (
    <UiCopy><Image
      src="/img/gossaem_logo_han01_school.png"
      alt="GoSsaem"
      width={960}
      height={263}
      sizes="180px"
      className={className}
      priority={priority}
    /></UiCopy>
  );
}

export function SchoolBrand({ href = '/student', label = 'GO SSAEM Global Korean School' }: { href?: string; label?: string }) {
  return (
    <UiCopy><Link href={href} className="school-brand" aria-label={label}>
      <SchoolLogo />
    </Link></UiCopy>
  );
}
