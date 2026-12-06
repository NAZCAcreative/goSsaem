import type { ReactNode } from 'react';
import { CampusClassroomAvailability } from '@/components/campus/LessonRoomLink';
import { campusPlazaBackend } from '@/lib/school-flags';

export default function StudentLayout({ children }: { children: ReactNode }) {
  return <CampusClassroomAvailability open={Boolean(campusPlazaBackend())}>{children}</CampusClassroomAvailability>;
}
