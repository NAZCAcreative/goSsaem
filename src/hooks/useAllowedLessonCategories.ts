import { useEffect, useState } from 'react';
import { getMyLessonCategories } from '@/lib/queries/teacherApplications';

/** The subjects an administrator allowed this teacher to open lessons in, or null when every subject is open to them. */
export function useAllowedLessonCategories() {
  const [allowed, setAllowed] = useState<string[] | null>(null);
  useEffect(() => {
    let live = true;
    void getMyLessonCategories().then(list => { if (live) setAllowed(list && list.length ? list : null); });
    return () => { live = false; };
  }, []);
  return allowed;
}
