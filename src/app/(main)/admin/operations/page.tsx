import { redirect } from 'next/navigation';

/** The operations screen is a section of the administrators' console now; old links still arrive. */
export default function Page() {
  redirect('/admin?section=operations');
}
