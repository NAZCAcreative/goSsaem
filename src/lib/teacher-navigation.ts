const workspaceSections = new Set([
  'teacher', 'teachers', 'lessons', 'sessions', 'account',
  'notifications', 'notification-settings', 'support',
]);

export function isTeacherWorkspace(pathname: string) {
  return workspaceSections.has(pathname.split('/')[1]);
}
