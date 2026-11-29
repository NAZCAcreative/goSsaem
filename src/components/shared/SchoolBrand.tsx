import Link from 'next/link';
import { Sprout } from 'lucide-react';

export function SchoolBrand({ href = '/student', label = 'GO SSAEM Global Korean School' }: { href?: string; label?: string }) {
  return <Link href={href} className="school-brand" aria-label={label}>
    <span className="school-crest" aria-hidden="true"><Sprout size={15} /><b>G</b></span>
    <span><strong>GO SSAEM</strong><small>GLOBAL KOREAN SCHOOL</small></span>
  </Link>;
}
