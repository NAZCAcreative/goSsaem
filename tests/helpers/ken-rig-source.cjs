const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.resolve(__dirname, '../..');
const modules = new Map();

// Load the actual editable CPU rig without a DOM. Its versioned art descriptors
// use the same default JSON imports as the production asset packer.
function source(file) {
  if (modules.has(file)) return modules.get(file);
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  });
  const result = {};
  new Function('exports', 'require', outputText)(result, (id) => {
    const base = id.startsWith('@/') ? path.join(root, 'src', id.slice(2)) : path.resolve(path.dirname(file), id);
    return base.endsWith('.json') ? { default: JSON.parse(fs.readFileSync(base, 'utf8')) } : source(base + '.ts');
  });
  modules.set(file, result);
  return result;
}

module.exports = { source };
