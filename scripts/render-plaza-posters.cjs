// The image shown before the first canvas frame uses the same character and camera as the plaza.
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
function load(file, dependencies = {}) {
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const result = {};
  new Function('exports', 'require', outputText)(result, name => dependencies[name]);
  return result;
}

async function main() {
  const avatar = load('src/lib/campus/plaza-avatar.ts');
  const mesh = load('src/components/campus/avatar-mesh.ts');
  const spring = load('src/components/campus/avatar-spring.ts', { './avatar-mesh': mesh });
  const { studentModel } = load('src/components/campus/avatar-student.ts', {
    './avatar-mesh': mesh, './avatar-spring':spring, '@/lib/campus/plaza-avatar': avatar,
  });
  const width = 448, height = 560;
  for (const name of avatar.avatarChoices.model) {
    if (avatar.isPicnicKen(name)) continue; // Each issued edition has its own released portrait.
    const pixels = new Uint8ClampedArray(width * height * 4);
    mesh.renderModel(studentModel(avatar.modelLook(name), 'idle', 0), 0, width, height, pixels);
    const file = path.join(root, 'public/campus/plaza/students', name + '-3d.webp');
    await sharp(Buffer.from(pixels), { raw: { width, height, channels: 4 } })
      .resize(224, 280).webp({ quality: 94, alphaQuality: 100 }).toFile(file);
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
