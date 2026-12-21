import { redirect } from 'next/navigation';

/** The sharing board moved to its own page. Old links and the staff room on the map still land on it. */
export default function StaffroomPage() {
  redirect('/teacher/share');
}
