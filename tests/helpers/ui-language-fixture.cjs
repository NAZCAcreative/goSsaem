const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const sourceDir = path.join(__dirname, '../../src/lib/i18n');
const files = ['UiCopy.tsx', 'locale.ts', 'messages.ts', 'teacher-format.ts',
  ...fs.readdirSync(sourceDir).filter(name => name.endsWith('-en.ts'))];

// Exercise the real translation catalog and renderer in isolated UMD React
// fixtures. The language hook reads the test document instead of a Next router.
const factories = files.map(file => {
  const id = './' + file.replace(/\.tsx?$/, '');
  const { outputText } = ts.transpileModule(fs.readFileSync(path.join(sourceDir, file), 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  });
  return 'modules[' + JSON.stringify(id) + '] = function(exports, require) {\n' + outputText + '\n};';
}).join('\n');

async function installUiFixture(page, language = 'ko') {
  await page.evaluate(({ factories, language }) => {
    document.documentElement.lang = language;
    const react = window.React;
    const jsx = (type, props, key) => react.createElement(type, { ...props, key });
    const modules = {};
    new Function('modules', factories)(modules);
    const cache = {
      react,
      'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: react.Fragment },
    };
    function load(id) {
      if (!cache[id]) {
        cache[id] = {};
        modules[id](cache[id], load);
      }
      return cache[id];
    }
    const locale = load('./locale');
    cache['./language'] = {
      ...locale,
      useUiLanguage() {
        const lang = document.documentElement.lang;
        return { lang, t: (english, korean) => lang === 'en' ? english : korean };
      },
    };
    window.uiFixtureImports = Object.fromEntries(
      ['locale', 'language', 'UiCopy', 'messages', 'teacher-format'].map(name => ['@/lib/i18n/' + name, load('./' + name)]),
    );
    window.uiFixtureImports['./i18n/locale'] = locale;
  }, { factories, language });
}

module.exports = { installUiFixture };
