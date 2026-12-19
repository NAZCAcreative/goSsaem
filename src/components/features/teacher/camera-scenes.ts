/**
 * The pictures a person can put behind themselves in a video, in place of their own room. Each is painted here, in the
 * browser, at whatever size the camera has: nothing is fetched and no photograph of a real place is used.
 */
export const CAMERA_SCENES = [
  { id: 'cream', en: 'Warm wall', ko: '따뜻한 벽' },
  { id: 'board', en: 'Chalkboard', ko: '칠판 교실' },
  { id: 'shelf', en: 'Bookshelf', ko: '책장' },
  { id: 'hanok', en: 'Hanok window', ko: '한옥 창' },
  { id: 'sky', en: 'Blue sky', ko: '파란 하늘' },
  { id: 'forest', en: 'Deep green', ko: '짙은 초록' },
] as const;
export type CameraScene = typeof CAMERA_SCENES[number]['id'];
export const isCameraScene = (value: unknown): value is CameraScene => CAMERA_SCENES.some(scene => scene.id === value);

type Pen = CanvasRenderingContext2D;
const fade = (pen: Pen, x0: number, y0: number, x1: number, y1: number, stops: [number, string][]) => {
  const paint = pen.createLinearGradient(x0, y0, x1, y1);
  stops.forEach(([at, colour]) => paint.addColorStop(at, colour));
  return paint;
};
/** A soft darkening towards the corners, as a lens gives a real room. */
const corners = (pen: Pen, w: number, h: number, strength = .28) => {
  const paint = pen.createRadialGradient(w / 2, h * .45, Math.min(w, h) * .3, w / 2, h / 2, Math.max(w, h) * .75);
  paint.addColorStop(0, 'rgba(0,0,0,0)'); paint.addColorStop(1, 'rgba(0,0,0,' + strength + ')');
  pen.fillStyle = paint; pen.fillRect(0, 0, w, h);
};
const box = (pen: Pen, x: number, y: number, w: number, h: number, colour: string) => { pen.fillStyle = colour; pen.fillRect(x, y, w, h); };

const PAINT: Record<CameraScene, (pen: Pen, w: number, h: number) => void> = {
  cream(pen, w, h) {
    box(pen, 0, 0, w, h, '#f1e7d3');
    pen.fillStyle = fade(pen, 0, 0, w, h, [[0, '#fbf4e4'], [1, '#e3d3b6']]); pen.fillRect(0, 0, w, h);
    // Light from a window at the left, and a line of wainscot low on the wall.
    pen.fillStyle = fade(pen, 0, 0, w * .6, h * .5, [[0, 'rgba(255,255,255,.55)'], [1, 'rgba(255,255,255,0)']]); pen.fillRect(0, 0, w, h);
    box(pen, 0, h * .8, w, h * .012, '#cdb990'); box(pen, 0, h * .812, w, h * .188, '#e6d7ba');
    corners(pen, w, h, .2);
  },
  board(pen, w, h) {
    box(pen, 0, 0, w, h, '#efe6d2');
    const x = w * .07, y = h * .09, bw = w * .86, bh = h * .6, rim = Math.max(6, w * .014);
    box(pen, x - rim, y - rim, bw + rim * 2, bh + rim * 2, '#8a5a34');
    pen.fillStyle = fade(pen, x, y, x + bw, y + bh, [[0, '#2f6a50'], [1, '#1f4a38']]); pen.fillRect(x, y, bw, bh);
    // Chalk left on the board: a few wiped lines, and the tray under it.
    pen.strokeStyle = 'rgba(255,255,255,.16)'; pen.lineWidth = Math.max(2, h * .006); pen.lineCap = 'round';
    for (let line = 0; line < 4; line++) { pen.beginPath(); pen.moveTo(x + bw * .08, y + bh * (.2 + line * .17)); pen.lineTo(x + bw * (.5 + (line % 2) * .3), y + bh * (.2 + line * .17)); pen.stroke(); }
    box(pen, x - rim, y + bh + rim, bw + rim * 2, h * .022, '#6f4526');
    box(pen, x + bw * .1, y + bh + rim - h * .012, w * .05, h * .012, '#fff'); box(pen, x + bw * .18, y + bh + rim - h * .012, w * .035, h * .012, '#f2c94c');
    box(pen, 0, h * .86, w, h * .14, '#d9c7a3');
    corners(pen, w, h, .22);
  },
  shelf(pen, w, h) {
    box(pen, 0, 0, w, h, '#5b3d27');
    const rows = 4, shelf = h / rows, board = Math.max(5, h * .022), spines = ['#c8553d', '#e0a43a', '#2f6a50', '#3d6fa3', '#efe6d2', '#8a4f7d', '#d97b4a', '#56806b', '#b9c4d6'];
    let seed = 7;
    const next = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    for (let row = 0; row < rows; row++) {
      const top = row * shelf;
      box(pen, 0, top, w, shelf - board, '#3d2718');
      for (let x = w * .01; x < w * .99;) {
        const thick = w * (.018 + next() * .026), tall = (shelf - board) * (.62 + next() * .3);
        if (next() < .12) { x += thick * 1.6; continue; }
        box(pen, x, top + shelf - board - tall, thick - 1.5, tall, spines[Math.floor(next() * spines.length)]);
        box(pen, x, top + shelf - board - tall * .82, thick - 1.5, Math.max(1.5, h * .004), 'rgba(255,255,255,.35)');
        x += thick;
      }
      box(pen, 0, top + shelf - board, w, board, '#8a5f3c');
    }
    box(pen, 0, 0, w, h, 'rgba(30,18,10,.18)');
    corners(pen, w, h, .35);
  },
  hanok(pen, w, h) {
    box(pen, 0, 0, w, h, '#efe3cc');
    pen.fillStyle = fade(pen, 0, 0, 0, h, [[0, '#f6ecd8'], [1, '#e2d2b3']]); pen.fillRect(0, 0, w, h);
    const wood = '#6b4326', post = w * .035;
    // Two paper windows with their lattice, between dark wooden posts and beams.
    [[w * .08, w * .36], [w * .56, w * .36]].forEach(([x, bw]) => {
      const y = h * .14, bh = h * .62, bar = Math.max(3, w * .008);
      box(pen, x, y, bw, bh, '#fffaf0');
      pen.fillStyle = fade(pen, x, y, x + bw, y + bh, [[0, 'rgba(255,236,190,.55)'], [1, 'rgba(255,255,255,0)']]); pen.fillRect(x, y, bw, bh);
      for (let column = 1; column < 4; column++) box(pen, x + bw * column / 4 - bar / 2, y, bar, bh, wood);
      for (let row = 1; row < 5; row++) box(pen, x, y + bh * row / 5 - bar / 2, bw, bar, wood);
      pen.strokeStyle = wood; pen.lineWidth = bar * 2.2; pen.strokeRect(x, y, bw, bh);
    });
    box(pen, 0, 0, w, h * .07, wood); box(pen, 0, h * .84, w, h * .03, wood); box(pen, 0, h * .87, w, h * .13, '#c9a877');
    box(pen, 0, 0, post, h, wood); box(pen, w - post, 0, post, h, wood); box(pen, w * .5 - post / 2, 0, post, h * .87, wood);
    corners(pen, w, h, .2);
  },
  sky(pen, w, h) {
    pen.fillStyle = fade(pen, 0, 0, 0, h, [[0, '#4f9be0'], [.6, '#a9d4f5'], [1, '#e8f4fb']]); pen.fillRect(0, 0, w, h);
    const cloud = (cx: number, cy: number, size: number) => {
      pen.fillStyle = 'rgba(255,255,255,.92)';
      [[0, 0, 1], [-.9, .18, .7], [.95, .2, .75], [-.35, -.35, .7], [.45, -.3, .8]].forEach(([dx, dy, r]) => { pen.beginPath(); pen.arc(cx + dx * size, cy + dy * size, r * size, 0, Math.PI * 2); pen.fill(); });
    };
    cloud(w * .2, h * .24, h * .075); cloud(w * .72, h * .16, h * .06); cloud(w * .86, h * .5, h * .085); cloud(w * .1, h * .62, h * .065);
  },
  forest(pen, w, h) {
    pen.fillStyle = fade(pen, 0, 0, w, h, [[0, '#2f6a50'], [1, '#12291e']]); pen.fillRect(0, 0, w, h);
    const glow = pen.createRadialGradient(w * .28, h * .2, 0, w * .28, h * .2, Math.max(w, h) * .6);
    glow.addColorStop(0, 'rgba(123,224,143,.35)'); glow.addColorStop(1, 'rgba(123,224,143,0)');
    pen.fillStyle = glow; pen.fillRect(0, 0, w, h);
    corners(pen, w, h, .3);
  },
};

/** Paints the scene over the whole of the pen's sheet. */
export function paintCameraScene(pen: Pen, scene: CameraScene, width: number, height: number) {
  pen.save();
  pen.globalAlpha = 1; pen.globalCompositeOperation = 'source-over'; pen.filter = 'none';
  PAINT[scene](pen, width, height);
  pen.restore();
}
