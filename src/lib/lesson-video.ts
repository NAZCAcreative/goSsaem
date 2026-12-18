/**
 * A lesson's video link as it is saved: '' for none, the link (https:// put before a bare address), or null when it could not be shown.
 * Only https links are shown on the lesson's page, so anything else is refused when it is entered, not dropped later.
 */
export function lessonVideoLink(value: string): string | null {
  const text = value.trim();
  if (!text) return '';
  const link = /^https?:\/\//i.test(text) ? text.replace(/^http:/i, 'https:') : /^[\w-]+(\.[\w-]+)+([/?#].*)?$/.test(text) ? 'https://' + text : '';
  try { const url = new URL(link); return url.protocol === 'https:' && url.hostname.includes('.') ? url.href : null; } catch { return null; }
}
