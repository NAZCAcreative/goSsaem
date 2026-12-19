/**
 * Effects on the teacher's own camera picture, made in this browser before anything is sent: the frames are drawn again
 * with the background blurred, the beauty filter applied and/or the face slimmed, and only that drawing goes to the others.
 * Background blur splits each frame into person and background (MediaPipe selfie segmentation) and slimming finds the
 * face (MediaPipe face detection); their models and engine are fetched when first switched on, from the publishers' own
 * servers. The beauty filter needs nothing extra: it smooths skin-coloured areas only, brightens and warms the picture
 * a little and lays a soft light over it, so eyes, hair and outlines stay sharp.
 */
import { isCameraScene, paintCameraScene, type CameraScene } from './camera-scenes';

const ENGINE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';
const FACE = 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/latest/blaze_face_short_range.tflite';
const RATE = 20;
/** How strong the beauty filter is at each step: 0 is off. */
const GLOW = [0, .3, .45, .6];
export const GLOW_STEPS = GLOW.length - 1;

export type CameraEffects = {
  track: MediaStreamTrack;
  /** Changes what is applied. Switching blur on for the first time loads the model and fails if that cannot be done. */
  /** `scene` puts a painted picture behind the person in place of their room; it is found the same way as for blur, and wins over it. */
  set: (wanted: { blur: boolean; glow: number; slim?: boolean; scene?: string }) => Promise<void>;
  stop: () => void;
};
type Segmenter = import('@mediapipe/tasks-vision').ImageSegmenter;
type Finder = import('@mediapipe/tasks-vision').FaceDetector;
/** How much narrower the jaw is drawn, at most. */
const SLIM = .075;

async function loadFinder(): Promise<Finder> {
  const { FilesetResolver, FaceDetector } = await import('@mediapipe/tasks-vision');
  const files = await FilesetResolver.forVisionTasks(ENGINE);
  return FaceDetector.createFromOptions(files, { runningMode: 'VIDEO', baseOptions: { modelAssetPath: FACE, delegate: 'GPU' } })
    .catch(() => FaceDetector.createFromOptions(files, { runningMode: 'VIDEO', baseOptions: { modelAssetPath: FACE, delegate: 'CPU' } }));
}

async function loadSegmenter(): Promise<Segmenter> {
  const { FilesetResolver, ImageSegmenter } = await import('@mediapipe/tasks-vision');
  const files = await FilesetResolver.forVisionTasks(ENGINE);
  const options = { runningMode: 'VIDEO' as const, outputCategoryMask: false, outputConfidenceMasks: true };
  return ImageSegmenter.createFromOptions(files, { ...options, baseOptions: { modelAssetPath: MODEL, delegate: 'GPU' } })
    .catch(() => ImageSegmenter.createFromOptions(files, { ...options, baseOptions: { modelAssetPath: MODEL, delegate: 'CPU' } }));
}

export async function cameraEffects(camera: MediaStreamTrack): Promise<CameraEffects> {
  const source = document.createElement('video');
  source.muted = true; source.playsInline = true;
  source.srcObject = new MediaStream([camera]);
  await source.play();
  // A camera that is switched off sends tiny black frames (2 by 2), and a lesson is entered with the camera off: the
  // size is then taken from the camera's own settings, and followed again as soon as real frames arrive.
  const real = (w: number, h: number) => w >= 16 && h >= 16;
  const told = camera.getSettings();
  let width = real(source.videoWidth, source.videoHeight) ? source.videoWidth : told.width && real(told.width, told.height ?? 0) ? told.width : 640;
  let height = real(source.videoWidth, source.videoHeight) ? source.videoHeight : told.width && real(told.width, told.height ?? 0) ? told.height! : 480;
  const sheets: HTMLCanvasElement[] = [];
  const sheet = () => { const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height; sheets.push(canvas); return canvas; };
  const out = sheet(), frame = sheet(), cut = sheet(), shape = document.createElement('canvas'), slimmed = sheet(), soft = sheet();
  const paper = out.getContext('2d')!, base = frame.getContext('2d')!, person = cut.getContext('2d')!, mask = shape.getContext('2d')!;
  const narrow = slimmed.getContext('2d')!, smooth = soft.getContext('2d')!;
  // Skin is looked for on a small copy of the frame: fast, and its coarse edge is feathered when it is laid back.
  const small = document.createElement('canvas'), skin = document.createElement('canvas');
  small.width = skin.width = 160; small.height = skin.height = Math.round(160 * height / width);
  /** The drawing follows the camera's real picture size: it differs from the first guess when the camera was off, or was turned. */
  const fit = () => {
    const w = source.videoWidth, h = source.videoHeight;
    if (!real(w, h) || (w === width && h === height)) return;
    width = w; height = h;
    sheets.forEach(canvas => { canvas.width = w; canvas.height = h; });
    small.height = skin.height = Math.round(160 * h / w);
    face = undefined;
  };
  const sample = small.getContext('2d', { willReadFrequently: true })!, skinned = skin.getContext('2d')!;
  let pixels: ImageData | undefined, last = -1, segmenter: Segmenter | undefined, loading: Promise<Segmenter> | undefined;
  let finder: Finder | undefined, finding: Promise<Finder> | undefined, face: { x: number; y: number; w: number; h: number } | undefined, unseen = 0, turn = 0;
  const now = { blur: false, glow: 0, slim: false, scene: '' as CameraScene | '' };
  // The scene is painted once for the size in use, and again when either changes.
  const backdrop = document.createElement('canvas'); let painted = '';
  const behind = (scene: CameraScene) => {
    const key = scene + ':' + width + 'x' + height;
    if (painted !== key) { backdrop.width = width; backdrop.height = height; paintCameraScene(backdrop.getContext('2d')!, scene, width, height); painted = key; }
    return backdrop;
  };
  let dark = false;

  /** Where the face is, looked up on every other frame and eased so the slimming does not tremble. */
  const findFace = () => {
    if (turn++ % 2) return;
    const time = Math.max(performance.now(), last + 1);
    last = time;
    try {
      const box = finder!.detectForVideo(source, time).detections[0]?.boundingBox;
      if (!box) { if (++unseen > 8) face = undefined; return; }
      unseen = 0;
      const seen = { x: box.originX, y: box.originY, w: box.width, h: box.height };
      face = face ? { x: face.x + (seen.x - face.x) * .5, y: face.y + (seen.y - face.y) * .5, w: face.w + (seen.w - face.w) * .5, h: face.h + (seen.h - face.h) * .5 } : seen;
    } catch { /* This frame is drawn with the face where it last was. */ }
  };
  /** The frame with cheeks and jaw drawn a little narrower: each thin row is squeezed towards the middle of the face, most at the jaw. */
  const slim = (from: HTMLCanvasElement) => {
    narrow.drawImage(from, 0, 0);
    if (!face) return;
    const middle = face.x + face.w / 2, half = face.w / 2, reach = half * 1.7, top = face.y + face.h * .42, bottom = Math.min(height, face.y + face.h * 1.15);
    for (let y = Math.max(0, Math.round(top)); y < bottom; y += 2) {
      const scale = 1 - SLIM * Math.sin(Math.PI * (y - top) / (bottom - top)), edge = half * scale;
      narrow.drawImage(from, middle - reach, y, reach - half, 2, middle - reach, y, reach - edge, 2);
      narrow.drawImage(from, middle - half, y, half * 2, 2, middle - edge, y, edge * 2, 2);
      narrow.drawImage(from, middle + half, y, reach - half, 2, middle + edge, y, reach - edge, 2);
    }
  };
  /** A soft copy of the frame, kept only where the colour is skin. */
  const smoothSkin = (from: HTMLCanvasElement, strength: number) => {
    sample.drawImage(from, 0, 0, small.width, small.height);
    const shot = sample.getImageData(0, 0, small.width, small.height), data = shot.data;
    for (let index = 0; index < data.length; index += 4) {
      const r = data[index], g = data[index + 1], b = data[index + 2];
      const cb = 128 - .169 * r - .331 * g + .5 * b, cr = 128 + .5 * r - .419 * g - .081 * b;
      // Dark points are left out, so eyes, brows and hair keep their edge.
      data[index + 3] = .299 * r + .587 * g + .114 * b > 85 && cb > 80 && cb < 127 && cr > 136 && cr < 172 ? 255 : 0;
    }
    skinned.putImageData(shot, 0, 0);
    smooth.globalCompositeOperation = 'copy';
    smooth.filter = 'blur(' + (1.5 + strength * 3.5) + 'px)';
    smooth.drawImage(from, 0, 0);
    smooth.globalCompositeOperation = 'destination-in';
    smooth.filter = 'blur(3px)';
    smooth.drawImage(skin, 0, 0, width, height);
    smooth.filter = 'none';
  };

  /** The frame with what is behind the person blurred, drawn onto `base`. False when the frame could not be split. */
  const blurBehind = () => {
    let done = false;
    const time = Math.max(performance.now(), last + 1);
    last = time;
    try {
      segmenter!.segmentForVideo(source, time, result => {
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
        // A touch out of focus, as a wall behind a person is to a camera.
        if (now.scene) { base.filter = 'blur(1.5px)'; base.drawImage(behind(now.scene), 0, 0, width, height); base.filter = 'none'; }
        else { base.filter = 'blur(14px)'; base.drawImage(source, 0, 0, width, height); base.filter = 'none'; }
        base.drawImage(cut, 0, 0);
        done = true;
      });
    } catch { /* A frame that could not be read is shown as it is. */ }
    return done;
  };
  const draw = () => {
    // A camera that is switched off goes black at once: its last picture is neither kept on screen nor sent on.
    if (!camera.enabled) { if (!dark) { dark = true; paper.filter = 'none'; paper.globalAlpha = 1; paper.globalCompositeOperation = 'source-over'; paper.fillStyle = '#000'; paper.fillRect(0, 0, width, height); } return; }
    if (source.readyState < 2) return;
    dark = false;
    fit();
    if (!((now.blur || now.scene) && segmenter && blurBehind())) base.drawImage(source, 0, 0, width, height);
    let shot = frame;
    if (now.slim && finder) { findFace(); slim(frame); shot = slimmed; }
    const glow = GLOW[now.glow] ?? 0;
    paper.globalAlpha = 1; paper.globalCompositeOperation = 'source-over';
    // Beauty: a little brighter and warmer; skin smoothed; then a blurred copy laid over where it is lighter, which
    // softens small shadows while eyes and outlines stay sharp.
    paper.filter = glow ? 'brightness(' + (1 + glow * .1) + ') saturate(' + (1 + glow * .12) + ') contrast(' + (1 + glow * .04) + ')' : 'none';
    paper.drawImage(shot, 0, 0);
    if (glow) {
      smoothSkin(shot, glow);
      paper.globalAlpha = .4 + glow * .4;
      paper.drawImage(soft, 0, 0);
      paper.filter = 'blur(' + (2 + glow * 3) + 'px) brightness(' + (1.03 + glow * .06) + ')';
      paper.globalCompositeOperation = 'lighten'; paper.globalAlpha = glow * .28;
      paper.drawImage(shot, 0, 0);
      paper.globalCompositeOperation = 'screen'; paper.globalAlpha = glow * .12;
      paper.drawImage(shot, 0, 0);
      // A breath of rosy warmth over everything.
      paper.filter = 'none'; paper.globalCompositeOperation = 'soft-light'; paper.globalAlpha = glow * .22;
      paper.fillStyle = '#ffd9d2';
      paper.fillRect(0, 0, width, height);
      paper.globalAlpha = 1; paper.globalCompositeOperation = 'source-over';
    }
  };
  paper.drawImage(source, 0, 0, width, height);
  const timer = window.setInterval(draw, 1000 / RATE);
  const track = out.captureStream(RATE).getVideoTracks()[0];
  return { track,
    async set(wanted) {
      now.glow = Math.max(0, Math.min(GLOW_STEPS, Math.round(wanted.glow)));
      const scene = isCameraScene(wanted.scene) ? wanted.scene : '';
      if ((wanted.blur || scene) && !segmenter) segmenter = await (loading ??= loadSegmenter()).catch(error => { loading = undefined; throw error; });
      now.blur = wanted.blur; now.scene = scene;
      if (wanted.slim && !finder) finder = await (finding ??= loadFinder()).catch(error => { finding = undefined; throw error; });
      now.slim = !!wanted.slim;
    },
    stop() {
      window.clearInterval(timer);
      track.stop();
      source.srcObject = null;
      segmenter?.close(); finder?.close();
    } };
}
