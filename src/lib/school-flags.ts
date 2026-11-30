export const schoolEnabled = process.env.NEXT_PUBLIC_SCHOOL_V2 === 'true';
export const campusPreviewRequested = schoolEnabled && process.env.NEXT_PUBLIC_CAMPUS_PREVIEW === 'true';

/** Read the hosting environment on the server, including when the public Vercel variables are disabled. */
export function allowCampusPreviewOnServer() {
  if (!campusPreviewRequested) return false;
  const stages = [process.env.VERCEL_ENV, process.env.NEXT_PUBLIC_VERCEL_ENV].filter(Boolean);
  if (!stages.length) return process.env.NODE_ENV === 'development';
  return stages.every(stage => stage === 'preview' || stage === 'development');
}

export function isSchoolWorkspacePath(path: string) {
  return path === '/student/dashboard' || path === '/student/campus' || path === '/student/campus/preview' || path === '/student/campus/plaza';
}

export type SchoolSection = 'school' | 'find' | 'lessons' | 'campus' | 'record' | 'news' | 'settings';

/** The school frame is shared by its public campus pages and the signed-in student's menu destinations. */
export function schoolSectionFor(path: string, role?: string): SchoolSection | null {
  if (!schoolEnabled) return null;
  if (isSchoolWorkspacePath(path)) return path === '/student/dashboard' ? 'school' : 'campus';
  if (role !== 'student') return null;
  const [, area, section] = path.split('/');
  if (area === 'account' || area === 'support') return 'settings';
  if (area === 'notifications' || area === 'notification-settings') return 'news';
  if (area === 'lessons' || area === 'teachers') return 'find';
  if (area === 'sessions') return 'lessons';
  if (area !== 'student') return null;
  switch (section) {
    case 'home': return 'school';
    case 'search': case 'teachers': case 'wishlist': return 'find';
    case 'bookings': case 'booking': case 'chat': case 'confirmation': case 'payment': case 'payment-history': return 'lessons';
    case 'report': case 'reviews': return 'record';
    case 'profile': case 'coupons': return 'settings';
    default: return null;
  }
}
