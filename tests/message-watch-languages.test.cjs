const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Message monitoring checks what people write against watched words. Those words are kept language by language, so a
// language the site starts to offer must come with its own: a migration that inserts them into message_watch_terms
// with that language, and carries the line "-- watch terms language: <code>".
test('every language of the site has watched words for message monitoring', () => {
  const locale = fs.readFileSync('src/lib/i18n/locale.ts', 'utf8');
  const listed = locale.match(/UI_LANGUAGES\s*=\s*\[([^\]]+)\]/);
  assert.ok(listed, 'UI_LANGUAGES is the list of the site languages in src/lib/i18n/locale.ts');
  const languages = [...listed[1].matchAll(/'([a-z]{2,3})'/g)].map(match => match[1]);
  assert.ok(languages.includes('ko') && languages.includes('en'));
  const migrations = fs.readdirSync('supabase/migrations').map(name => fs.readFileSync(path.join('supabase/migrations', name), 'utf8')).join('\n');
  for (const language of languages) {
    assert.match(migrations, new RegExp('^-- watch terms language: ' + language + '$', 'm'),
      `The site offers "${language}" but message monitoring has no watched words for it. Add a migration that inserts ${language} words into public.message_watch_terms (language '${language}') with the line "-- watch terms language: ${language}".`);
  }
});
