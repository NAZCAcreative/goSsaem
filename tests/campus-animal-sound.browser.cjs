const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { chromium } = require('playwright');
const { installPlazaAudioMeter, readMeter, elapsedAudio } = require('./helpers/plaza-audio-meter.cjs');

// Mount the actual sound hook in a small React page. Each button supplies a trusted
// gesture; the meter records digital PCM at the browser's real audio destination.
const hook = fs.readFileSync(path.resolve(__dirname, '../src/components/campus/usePlazaChatSound.ts'), 'utf8');
const compiled = ts.transpileModule(hook, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const fixture = `<!doctype html><meta charset="utf-8"><main></main>
  <script src="/react.js"></script><script src="/react-dom.js"></script><script src="/sound.js"></script>
  <script>
    function Controls() {
      const { enabled, toggle, play } = window.sound.usePlazaChatSound();
      const buttons = ['dog', 'cat', 'bird'].map(species => [species,
        () => dispatchEvent(new CustomEvent('campus-animal-greeting', { detail: species }))]);
      buttons.push([enabled ? 'Mute' : 'Unmute', toggle], ['Send', () => play(false)],
        ['Receive', () => play(true)], ['Jump', () => dispatchEvent(new Event('campus-jump'))]);
      return buttons.map(([name, onClick]) => React.createElement('button', { key: name, onClick }, name));
    }
    ReactDOM.createRoot(document.querySelector('main')).render(React.createElement(Controls));
  </script>`;

async function main() {
  const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser = await chromium.launch({ executablePath: fs.existsSync(chrome) ? chrome : undefined });
  try {
    const page = await browser.newPage();
    await page.addInitScript(installPlazaAudioMeter);
    await page.route('http://campus-audio.test/**', route => {
      const file = new URL(route.request().url()).pathname;
      if (file === '/') return route.fulfill({ contentType: 'text/html', body: fixture });
      if (file === '/sound.js') return route.fulfill({ contentType: 'text/javascript', body: 'window.sound = {}; (function(exports, require){' + compiled + '})(window.sound, () => React);' });
      const pkg = file === '/react.js' ? 'react' : 'react-dom';
      return route.fulfill({ contentType: 'text/javascript', path: path.join(path.dirname(require.resolve(pkg + '/package.json')), 'umd', pkg + '.production.min.js') });
    });
    await page.goto('http://campus-audio.test/');
    const button = name => page.getByRole('button', { name, exact: true });
    await button('Mute').waitFor();
    assert.equal((await readMeter(page)).tones.length, 0, 'idle animals stay silent');
    async function measure(gesture, expected) {
      const before = await readMeter(page);
      await gesture();
      await page.waitForTimeout(720);
      const audio = elapsedAudio(before, await readMeter(page));
      assert.equal(audio.count, expected);
      if (expected) {
        assert.ok(audio.peak > .001 && audio.peak < .15, 'quiet, audible PCM');
        assert.ok(audio.activeMs >= 35 && audio.activeMs < 720, 'brief greeting');
      } else assert.equal(audio.peak, 0);
      return audio;
    }
    const dog = await measure(() => button('dog').dblclick(), 1);
    await page.waitForTimeout(450);
    const bird = await measure(() => button('bird').press('Enter'), 2);
    await page.waitForTimeout(450);
    const cat = await measure(() => button('cat').click(), 1);
    assert.ok(bird.positiveCrossingsPerSecond > 1500 && dog.positiveCrossingsPerSecond > 270 && dog.positiveCrossingsPerSecond < 800);
    assert.ok(cat.positiveCrossingsPerSecond < 150 && cat.activeMs > 430);
    await button('Mute').click();
    await page.reload();
    await button('Unmute').waitFor();
    await measure(() => button('dog').click(), 0);
    await button('Unmute').click();
    await page.evaluate(() => Object.defineProperty(document, 'hidden', { configurable: true, value: true }));
    await measure(() => button('bird').click(), 0);
    await page.evaluate(() => { delete document.hidden; });
    await measure(() => button('dog').click(), 1);
    await measure(() => button('Jump').click(), 2);
    await measure(() => button('Send').click(), 2);
    await measure(() => button('Receive').dblclick(), 4);
    console.log('Animal greetings, mute, hidden tab, repeated input, jump and chat audio passed.');
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
