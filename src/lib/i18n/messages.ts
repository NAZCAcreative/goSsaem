import admin from './admin-en';
import campus from './campus-en';
import shared from './shared-en';
import student from './student-en';
import teacher from './teacher-en';
import common from './root-en';
import type { UiLanguage } from './locale';

const english: Record<string, string> = { ...common, ...teacher, ...admin, ...student, ...campus, ...shared };
const normalize = (value: string) => value.trim().replace(/\s+/g, ' ');
const hangul = /[가-힣]/;
const slots = /(\{\d+\})/g;

// Match interpolated UI messages as complete phrases. Prefer the most specific
// template so a short unit like "{0}원" cannot swallow a full status message.
const templates = Object.entries(english).filter(([key]) => /\{\d+\}/.test(key)).map(([key, translation]) => {
  const parts = key.split(slots);
  return { parts, translation, specificity: parts.filter((_, i) => i % 2 === 0).join('').length };
}).sort((a, b) => b.specificity - a.specificity);

function translated(value: string): string | undefined {
  if (!hangul.test(value)) return;
  const key = normalize(value);
  if (Object.hasOwn(english, key)) return english[key];
  for (const { parts, translation } of templates) {
    if (!key.startsWith(parts[0]) || !key.endsWith(parts[parts.length - 1])) continue;
    let offset = parts[0].length;
    const values: string[] = [];
    let complete = true;
    for (let i = 1; i < parts.length; i += 2) {
      const delimiter = parts[i + 1];
      const end = i + 2 === parts.length ? key.length - delimiter.length : delimiter ? key.indexOf(delimiter, offset) : -1;
      if (end < offset) { complete = false; break; }
      const part = key.slice(offset, end);
      // Korean counters are also common syllables in personal names.
      if (/^(?:원|명|분|개|건|회|점|장|년|월|일|자리|도)(?:$|[\s가-힣·/.,])/.test(delimiter) && !/^[\d,.+−-]+$/.test(part)) {
        complete = false;
        break;
      }
      values[Number(parts[i].slice(1, -1))] = part;
      offset = end + delimiter.length;
    }
    if (complete && offset === key.length && values.length) {
      return translation.replace(/\{(\d+)\}/g, (_, n: string) => values[Number(n)] ?? '');
    }
  }
}

export function translateUi(value: string, language: UiLanguage): string {
  if (language === 'ko') return value;
  const result = translated(value);
  if (result === undefined) return value;
  return (value.match(/^\s*/)?.[0] || '') + result + (value.match(/\s*$/)?.[0] || '');
}
