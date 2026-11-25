export function isLocalStudentPreview(location: Pick<Location, 'origin'>) {
  return process.env.NODE_ENV === 'development' &&
    process.env.NEXT_PUBLIC_LOCAL_STUDENT_TEST === 'true' &&
    process.env.NEXT_PUBLIC_SUPABASE_URL === 'http://127.0.0.1:33855' &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY === 'local-fixture' &&
    (location.origin === 'http://localhost:3005' || location.origin === 'http://127.0.0.1:3005');
}

/** Only the local campus runner supplies this disposable account and its loopback API. */
export function localStudentTestAccount(location: Pick<Location, 'origin'>) {
  if (!isLocalStudentPreview(location)) return null;
  const email = process.env.NEXT_PUBLIC_LOCAL_STUDENT_EMAIL;
  const password = process.env.NEXT_PUBLIC_LOCAL_STUDENT_PASSWORD;
  return email && password ? { email, password } : null;
}
