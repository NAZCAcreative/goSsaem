export const schoolEnabled = process.env.NEXT_PUBLIC_SCHOOL_V2 !== 'false';
export const campusPreviewRequested = schoolEnabled && process.env.NEXT_PUBLIC_CAMPUS_PREVIEW === 'true';

export function campusPlazaBackend(): 'supabase' | 'local' | null {
  if (!schoolEnabled) return null;
  const stage = process.env.VERCEL_ENV || process.env.NEXT_PUBLIC_VERCEL_ENV || process.env.NODE_ENV;
  if (stage === 'production' || (stage === 'preview' && campusPreviewRequested)) {
    return process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ? 'supabase' : null;
  }
  return allowCampusPreviewOnServer() ? 'local' : null;
}

/** Read the hosting environment on the server, including when the public Vercel variables are disabled. */
export function allowCampusPreviewOnServer() {
  if (!campusPreviewRequested) return false;
  const stages = [process.env.VERCEL_ENV, process.env.NEXT_PUBLIC_VERCEL_ENV].filter(Boolean);
  if (!stages.length) return process.env.NODE_ENV === 'development';
  return stages.every(stage => stage === 'preview' || stage === 'development');
}

export function isSchoolWorkspacePath(path: string) {
  return path === '/student/dashboard' || path === '/student/campus' || path === '/student/campus/preview' || path === '/student/campus/plaza' ||
    path.startsWith('/student/campus/room/') || path.startsWith('/student/campus/class/'); // rooms entered through a door on the plaza, and a lesson's own classroom
}

export type SchoolSection = 'school' | 'find' | 'lessons' | 'chat' | 'campus' | 'record' | 'news' | 'settings';

/** Public discovery and private student pages share the same dashboard navigation. */
export function schoolSectionFor(path: string, role?: string): SchoolSection | null {
  if (!schoolEnabled) return null;
  if (isSchoolWorkspacePath(path)) return path === '/student/dashboard' ? 'school' : 'campus';
  const [, area, section] = path.split('/');
  if (path === '/student' || path === '/student/home') return 'school';
  // A teacher who opens a teacher's or a lesson's public page (their own, to see what students see) keeps the teacher's menu.
  if (path === '/student/search' || path === '/student/teachers' || ((area === 'lessons' || area === 'teachers') && role !== 'teacher')) return 'find';
  if (role !== 'student') return null;
  if (area === 'account' || area === 'support') return 'settings';
  if (area === 'notifications' || area === 'notification-settings') return 'news';
  if (area === 'sessions') return 'lessons';
  if (area !== 'student') return null;
  switch (section) {
    case 'home': return 'school';
    case 'search': case 'teachers': case 'wishlist': return 'find';
    case 'chat': return 'chat';
    case 'bookings': case 'booking': case 'confirmation': case 'payment': case 'payment-history': return 'lessons';
    case 'report': case 'reviews': return 'record';
    case 'profile': case 'coupons': return 'settings';
    default: return null;
  }
}

/** The avatar shop (coins, buying and reselling outfits) is closed while the clay characters are built. Set to true to reopen it. */
export const AVATAR_SHOP_OPEN = false;
