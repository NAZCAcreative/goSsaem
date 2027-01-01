'use client';

import { useState } from 'react';
import { SignupForm } from './SignupForm';

type Role = 'student' | 'teacher';

/** One sign-up page for both kinds of account. What was typed stays when the kind is switched. */
export function SignupSwitch({ initial, next }: { initial: Role; next?: string }) {
  const [role, setRole] = useState<Role>(initial);
  const choose = (chosen: Role) => {
    setRole(chosen);
    // The address follows the switch, so a reload or a shared link opens the same form.
    const url = new URL(window.location.href);
    url.searchParams.set('role', chosen);
    window.history.replaceState(null, '', url);
  };
  return <SignupForm role={role} next={next} onRole={choose} />;
}
