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
