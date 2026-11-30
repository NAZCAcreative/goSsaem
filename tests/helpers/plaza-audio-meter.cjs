// Loaded in each Chrome document before the application. The original Web Audio graph
// still drives the real destination. A silent branch samples exactly that graph's PCM.
function installPlazaAudioMeter() {
  if (window.plazaAudioMeter) return;
  const tones = [], blocks = [], monitors = new Map();
  const nativeConnect = AudioNode.prototype.connect;
  const nativeStart = OscillatorNode.prototype.start;
  function monitor(context) {
    if (monitors.has(context)) return monitors.get(context);
    const meter = context.createScriptProcessor(512, 1, 1);
    meter.onaudioprocess = event => {
      const pcm = event.inputBuffer.getChannelData(0);
      let peak = 0, squares = 0, rising = 0, lastCross = -1;
      const periods = [];
      for (let i = 0; i < pcm.length; i++) {
        peak = Math.max(peak, Math.abs(pcm[i]));
        squares += pcm[i] * pcm[i];
        if (i && pcm[i - 1] < 0 && pcm[i] >= 0) {
          const cross = i - pcm[i] / (pcm[i] - pcm[i - 1]);
          if (lastCross >= 0) periods.push(cross - lastCross);
          lastCross = cross; rising++;
        }
      }
      // A median period avoids estimating pitch from an attack's partial first cycle.
      if (peak > .00002) {
        periods.sort((a, b) => a - b);
        const period = periods[Math.floor(periods.length / 2)];
        blocks.push({ peak, squares, rising, size: pcm.length, rate: context.sampleRate,
          pitch: periods.length >= 3 ? Math.round(context.sampleRate / period) : 0 });
      }
      // No samples are written to the meter's output. Its destination branch is silent.
    };
    nativeConnect.call(meter, context.destination);
    monitors.set(context, meter);
    return meter;
  }
  AudioNode.prototype.connect = function (destination, ...options) {
    const connected = nativeConnect.call(this, destination, ...options);
    if (destination === this.context.destination && this.context instanceof AudioContext) {
      nativeConnect.call(this, monitor(this.context), options[0] || 0);
    }
    return connected;
  };
  OscillatorNode.prototype.start = function (...args) {
    tones.push({ type: this.type, context: this.context.state });
    return nativeStart.apply(this, args);
  };
  window.plazaAudioMeter = {
    sample: () => ({ tones: [...tones], blocks: [...blocks] }),
  };
}

const attachedSessions = new WeakMap();
async function readWithoutGesture(page, expression) {
  let session = attachedSessions.get(page);
  if (!session) { session = await page.context().newCDPSession(page); attachedSessions.set(page, session); }
  const response = await session.send('Runtime.evaluate', { expression, returnByValue: true, userGesture: false });
  if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text);
  return response.result.value;
}

async function readMeter(page) {
  return readWithoutGesture(page, 'window.plazaAudioMeter.sample()');
}

function elapsedAudio(before, after) {
  const tones = after.tones.slice(before.tones.length);
  const blocks = after.blocks.slice(before.blocks.length);
  let peak = 0, squares = 0, n = 0, rising = 0;
  for (const block of blocks) {
    peak = Math.max(peak, block.peak);
    squares += block.squares; n += block.size; rising += block.rising;
  }
  const rate = blocks[0]?.rate || 0;
  const pitch = blocks.filter(b => b.pitch && b.peak > peak * .015).map(b => b.pitch);
  return {
    count: tones.length, tones, peak: +peak.toFixed(5), peakDbFS: peak ? +(20 * Math.log10(peak)).toFixed(2) : null,
    rms: n ? +Math.sqrt(squares / n).toFixed(5) : 0, startHz: pitch[0] || 0, endHz: pitch.at(-1) || 0,
    activeMs: rate ? Math.round(1000 * n / rate) : 0, sampleRate: rate,
    positiveCrossingsPerSecond: n ? Math.round(rising * rate / n) : 0,
  };
}

module.exports = { installPlazaAudioMeter, readWithoutGesture, readMeter, elapsedAudio };
