import { redirect } from 'next/navigation';

/** Teachers sign up on the shared sign-up page; this address only forwards old links there. */
export default function TeacherSignupPage() {
  redirect('/signup?role=teacher');
}
