/**
 * Blurs what is behind the person in a camera picture. The camera's frames are split into person and background
 * in this browser (MediaPipe selfie segmentation) and drawn again with the background blurred; only that drawing is sent.
 * The model and its engine are fetched when blur is first switched on, from the publishers' own servers.
 */
const ENGINE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';
const RATE = 20;

export type BlurredCamera = { track: MediaStreamTrack; stop: () => void };

export async function blurBackground(camera: MediaStreamTrack): Promise<BlurredCamera> {
  const { FilesetResolver, ImageSegmenter } = await import('@mediapipe/tasks-vision');
  const files = await FilesetResolver.forVisionTasks(ENGINE);
  const options = { runningMode: 'VIDEO' as const, outputCategoryMask: false, outputConfidenceMasks: true };
  const segmenter = await ImageSegmenter.createFromOptions(files, { ...options, baseOptions: { modelAssetPath: MODEL, delegate: 'GPU' } })
    .catch(() => ImageSegmenter.createFromOptions(files, { ...options, baseOptions: { modelAssetPath: MODEL, delegate: 'CPU' } }));

  const source = document.createElement('video');
  source.muted = true; source.playsInline = true;
  source.srcObject = new MediaStream([camera]);
  await source.play();
  const width = source.videoWidth || 640, height = source.videoHeight || 480;
  const out = document.createElement('canvas'), cut = document.createElement('canvas'), shape = document.createElement('canvas');
  out.width = cut.width = width; out.height = cut.height = height;
  const paper = out.getContext('2d')!, person = cut.getContext('2d')!, mask = shape.getContext('2d')!;
  let pixels: ImageData | undefined, last = -1;

  const draw = () => {
    if (source.readyState < 2 || !camera.enabled) return;
    const now = Math.max(performance.now(), last + 1);
    last = now;
    try {
      segmenter.segmentForVideo(source, now, result => {
        // One mask: how sure the model is that each point is the person. With a mask per class, the person is the last.
        const sure = result.confidenceMasks?.[result.confidenceMasks.length - 1];
        if (!sure) return;
        const values = sure.getAsFloat32Array();
        if (!pixels || pixels.width !== sure.width || pixels.height !== sure.height) {
          shape.width = sure.width; shape.height = sure.height;
          pixels = mask.createImageData(sure.width, sure.height);
        }
        // A soft edge between "surely background" and "surely person", so hair does not flicker.
        for (let index = 0; index < values.length; index++) pixels.data[index * 4 + 3] = Math.max(0, Math.min(255, (values[index] - .35) * 850));
        mask.putImageData(pixels, 0, 0);
        person.globalCompositeOperation = 'copy';
        person.drawImage(shape, 0, 0, width, height);
        person.globalCompositeOperation = 'source-in';
        person.drawImage(source, 0, 0, width, height);
        paper.filter = 'blur(14px)';
        paper.drawImage(source, 0, 0, width, height);
        paper.filter = 'none';
        paper.drawImage(cut, 0, 0);
      });
    } catch { /* A frame that could not be read is skipped. */ }
  };
  paper.drawImage(source, 0, 0, width, height);
  const timer = window.setInterval(draw, 1000 / RATE);
  const track = out.captureStream(RATE).getVideoTracks()[0];
  return { track, stop() {
    window.clearInterval(timer);
    track.stop();
    source.srcObject = null;
    segmenter.close();
  } };
}
