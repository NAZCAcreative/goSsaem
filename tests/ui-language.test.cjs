const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

const folder = path.resolve('src/lib/i18n');
const catalog = {};
const modules = {};
function compile(file, imports) {
  const { outputText } = ts.transpileModule(fs.readFileSync(path.join(folder, file), 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  });
  const context = { exports: {}, require: name => imports[name] || require(name) };
  vm.runInNewContext(outputText, context);
  return context.exports;
}
for (const name of fs.readdirSync(folder).filter(name => name.endsWith('-en.ts'))) {
  const data = compile(name, {});
  modules['./' + path.basename(name, '.ts')] = data;
  Object.assign(catalog, data.default);
}
const messages = compile('messages.ts', modules);

test('English covers the website’s Korean UI copy, including accessibility text and interpolated messages', () => {
  const missing = new Set();
  for (const dir of ['src/app', 'src/components', 'src/lib', 'src/stores']) {
    for (const file of fs.readdirSync(dir, { recursive: true })) {
      if (!/\.tsx?$/.test(file) || file.startsWith('i18n' + path.sep) || file.endsWith('.generated.ts')) continue;
      const source = ts.createSourceFile(file, fs.readFileSync(path.join(dir, file), 'utf8'), ts.ScriptTarget.Latest, true);
      function visit(node) {
        // Explicitly bilingual expressions already carry their translation at the call site.
        if (ts.isCallExpression(node) && node.expression.getText(source) === 't') return;
        if (ts.isConditionalExpression(node) && /\b(en|ko|lang|language|locale|korean)\b/i.test(node.condition.getText(source))) return;
        let key;
        if (ts.isStringLiteralLike(node)) key = node.text;
        if (ts.isJsxText(node)) key = node.text.replaceAll('&quot;', '"').replaceAll('&apos;', "'").replaceAll('&amp;', '&');
        if (ts.isTemplateExpression(node)) {
          key = node.head.text + node.templateSpans.map((part, i) => '{' + i + '}' + part.literal.text).join('');
        }
        if (key && /[가-힣]/.test(key) && !Object.hasOwn(catalog, key.trim().replace(/\s+/g, ' '))) missing.add(file + ': ' + key.trim());
        ts.forEachChild(node, visit);
      }
      visit(source);
    }
  }
  assert.deepEqual([...missing], []);
});

test('localized UI keeps submitted values and original student text, and handles counters as numbers', () => {
  const { translateUi } = messages;
  assert.equal(translateUi('40원', 'en'), '₩40');
  assert.equal(translateUi('광명', 'en'), '광명');
  const original = '닫기';
  for (const lang of ['en', 'ko']) {
    const { UiCopy } = compile('UiCopy.tsx', { './messages': messages, './language': { useUiLanguage: () => ({ lang }) } });
    const h = React.createElement;
    const html = renderToStaticMarkup(h(UiCopy, null, h('section', null,
      h('button', { 'aria-label': original }, original),
      h('select', null, h('option', null, '여행')),
      h('span', { translate: 'no' }, original),
    )));
    assert.match(html, lang === 'en' ? /aria-label="Close">Close</ : /aria-label="닫기">닫기</);
    assert.match(html, lang === 'en' ? /value="여행">Travel</ : />여행<\/option>/);
    assert.match(html, /translate="no">닫기<\/span>/);
  }
});
