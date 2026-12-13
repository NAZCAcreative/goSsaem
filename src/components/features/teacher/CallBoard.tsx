'use client';

import { memo, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { ChevronLeft, ChevronRight, Download, Eraser, FilePlus2, Highlighter, Minus, Move, MoveUpRight, Pencil, Plus, Redo2, Slash, Square, Circle, Trash2, Type, Undo2, Wand, X } from 'lucide-react';
import { useUiLanguage } from '@/lib/i18n/language';
import { teacherNickname } from '@/lib/i18n/teacher-format';
import { BOARD, BOARD_COLORS, BOARD_SIZES, type BoardMark, type CallBoard as Board } from './useCallExtras';
import css from './CallBoard.module.css';

type Tool = 'pen' | 'marker' | 'line' | 'arrow' | 'rect' | 'oval' | 'text' | 'eraser' | 'laser' | 'move';
const ZOOMS = [1, 1.5, 2, 3];
const letters = (size: number) => 16 + size * 4;

/** A smooth line through points given as x, y, x, y…: each point bends the line instead of cornering it. */
function curve(points: number[], close = false) {
  const count = points.length / 2, at = (index: number) => points[index * 2] + ' ' + points[index * 2 + 1];
  if (count < 3) return 'M' + at(0) + 'L' + at(count - 1) + (close ? 'Z' : '');
  let path = 'M' + at(0);
  for (let index = 1; index < count - 1; index++) path += 'Q' + at(index) + ' ' + (points[index * 2] + points[index * 2 + 2]) / 2 + ' ' + (points[index * 2 + 1] + points[index * 2 + 3]) / 2;
  return path + 'L' + at(count - 1) + (close ? 'Z' : '');
}
/**
 * A pen stroke as brush writing: thick where the hand moved slowly and thin where it flew, starting from a point and
 * trailing off at the end, with every turn rounded. Returned as the outline of the stroke, to be filled.
 */
function brush(points: number[], size: number) {
  const count = points.length / 2;
  if (count < 2) { const r = size * .8; return 'M' + (points[0] - r) + ' ' + points[1] + 'a' + r + ' ' + r + ' 0 1 0 ' + r * 2 + ' 0a' + r + ' ' + r + ' 0 1 0 ' + -r * 2 + ' 0Z'; }
  // The hand's small trembles are evened out first.
  const xs: number[] = [], ys: number[] = [];
  for (let index = 0; index < count; index++) {
    const before = Math.max(0, index - 1), after = Math.min(count - 1, index + 1);
    xs.push((points[before * 2] + points[index * 2] * 2 + points[after * 2]) / 4);
    ys.push((points[before * 2 + 1] + points[index * 2 + 1] * 2 + points[after * 2 + 1]) / 4);
  }
  // Points are taken as the pointer moves, so far apart means fast. Width follows speed gently, never jumping.
  const widths: number[] = [];
  let width = size * .5;
  for (let index = 0; index < count; index++) {
    const step = index ? Math.hypot(xs[index] - xs[index - 1], ys[index] - ys[index - 1]) : 0;
    width += (size * (1.75 - 1.35 * Math.min(1, step / 34)) - width) * .3;
    // The brush lands lightly and lifts to a tip.
    const land = Math.min(1, (index + 1) / 4), lift = Math.min(1, (count - index) / 5);
    widths.push(Math.max(size * .22, width * Math.min(land, .25 + .75 * lift)));
  }
  const left: number[] = [], right: number[] = [];
  for (let index = 0; index < count; index++) {
    const before = Math.max(0, index - 1), after = Math.min(count - 1, index + 1);
    const dx = xs[after] - xs[before], dy = ys[after] - ys[before], length = Math.hypot(dx, dy) || 1, half = widths[index] / 2;
    left.push(xs[index] - dy / length * half, ys[index] + dx / length * half);
    right.unshift(xs[index] + dy / length * half, ys[index] - dx / length * half);
  }
  return curve(left.concat(right).map(value => Math.round(value * 10) / 10), true);
}

/** Whether a point is on a mark, give or take `reach`. A box or a circle is touched on its line, not inside it. */
function touches(mark: BoardMark, x: number, y: number, reach: number) {
  const points = mark.points, [x1, y1, x2 = x1, y2 = y1] = points, far = reach + mark.size / 2;
  const toLine = (ax: number, ay: number, bx: number, by: number) => {
    const length = (bx - ax) ** 2 + (by - ay) ** 2, along = length ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / length)) : 0;
    return Math.hypot(x - ax - (bx - ax) * along, y - ay - (by - ay) * along);
  };
  if (mark.kind === 'text') {
    const high = letters(mark.size);
    return x >= x1 - reach && x <= x1 + (mark.text?.length ?? 1) * high + reach && y >= y1 - reach && y <= y1 + high * 1.2 + reach;
  }
  if (mark.kind === 'rect') return toLine(x1, y1, x2, y1) <= far || toLine(x2, y1, x2, y2) <= far || toLine(x2, y2, x1, y2) <= far || toLine(x1, y2, x1, y1) <= far;
  if (mark.kind === 'oval') {
    const rx = Math.abs(x2 - x1) / 2 || 1, ry = Math.abs(y2 - y1) / 2 || 1;
    return Math.abs(Math.hypot((x - (x1 + x2) / 2) / rx, (y - (y1 + y2) / 2) / ry) - 1) * Math.min(rx, ry) <= far;
  }
  const wide = mark.kind === 'marker' ? reach + mark.size * 1.75 : far;
  if (points.length === 2) return Math.hypot(x - x1, y - y1) <= wide;
  for (let index = 2; index < points.length; index += 2) if (toLine(points[index - 2], points[index - 1], points[index], points[index + 1]) <= wide) return true;
  return false;
}

const Mark = memo(function Mark({ mark }: { mark: BoardMark }) {
  const [x1, y1, x2 = x1, y2 = y1] = mark.points;
  const stroke = { stroke: mark.color, strokeWidth: mark.size, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'data-mark': mark.id };
  if (mark.kind === 'marker') return <path d={curve(mark.points)} {...stroke} strokeWidth={mark.size * 3.5} opacity={.35} />;
  // The pen writes like a brush: a filled shape, not a line of one width.
  if (mark.kind === 'pen') return <path d={brush(mark.points, mark.size)} fill={mark.color} stroke={mark.color} strokeWidth={.6} strokeLinejoin="round" data-mark={mark.id} />;
  if (mark.kind === 'line') return <line x1={x1} y1={y1} x2={x2} y2={y2} {...stroke} />;
  if (mark.kind === 'arrow') {
    const turn = Math.atan2(y2 - y1, x2 - x1), head = 10 + mark.size * 2.5;
    const wing = (side: number) => (x2 - head * Math.cos(turn + side)) + ' ' + (y2 - head * Math.sin(turn + side));
    return <path d={'M' + x1 + ' ' + y1 + 'L' + x2 + ' ' + y2 + 'M' + wing(.45) + 'L' + x2 + ' ' + y2 + 'L' + wing(-.45)} {...stroke} />;
  }
  if (mark.kind === 'rect') return <rect x={Math.min(x1, x2)} y={Math.min(y1, y2)} width={Math.abs(x2 - x1)} height={Math.abs(y2 - y1)} rx={4} {...stroke} />;
  if (mark.kind === 'oval') return <ellipse cx={(x1 + x2) / 2} cy={(y1 + y2) / 2} rx={Math.abs(x2 - x1) / 2} ry={Math.abs(y2 - y1) / 2} {...stroke} />;
  return <text x={x1} y={y1 + letters(mark.size) * .82} fontSize={letters(mark.size)} fontWeight={600} fill={mark.color} data-mark={mark.id} style={{ whiteSpace: 'pre' }}>{mark.text}</text>;
});

/** The shared whiteboard: pen, highlighter, shapes, text, eraser and a laser pointer, on pages everyone turns together. */
export function CallBoard({ board, onClose }: { board: Board; onClose: () => void }) {
  const { t } = useUiLanguage();
  const sheet = useRef<SVGSVGElement>(null), frame = useRef<HTMLDivElement>(null);
  const [tool, setTool] = useState<Tool>('pen'), [color, setColor] = useState(BOARD_COLORS[1]), [size, setSize] = useState(BOARD_SIZES[0]);
  const [zoom, setZoom] = useState(1), [corner, setCorner] = useState({ x: 0, y: 0 });
  const [typing, setTyping] = useState<{ x: number; y: number; left: number; top: number; scale: number } | null>(null), [words, setWords] = useState('');
  const [dot, setDot] = useState<{ x: number; y: number } | null>(null);
  const drawing = useRef<{ mark?: BoardMark; erased?: Set<string>; last?: { x: number; y: number }; grab?: { x: number; y: number; corner: { x: number; y: number } } }>();
  const wide = BOARD.width / zoom, high = BOARD.height / zoom;
  const hold = (next: { x: number; y: number }, scale = zoom) => ({ x: Math.max(0, Math.min(BOARD.width - BOARD.width / scale, next.x)), y: Math.max(0, Math.min(BOARD.height - BOARD.height / scale, next.y)) });
  const magnify = (scale: number) => { setZoom(scale); setCorner(now => hold({ x: now.x + (BOARD.width / zoom - BOARD.width / scale) / 2, y: now.y + (BOARD.height / zoom - BOARD.height / scale) / 2 }, scale)); };
  const marks = board.marks.filter(mark => mark.page === board.page);
  const number = board.pages.indexOf(board.page);

  /** Where on the sheet a press on the screen is. */
  const spot = (event: { clientX: number; clientY: number }) => {
    const matrix = sheet.current?.getScreenCTM();
    if (!matrix) return { x: 0, y: 0 };
    const place = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return { x: Math.round(Math.max(0, Math.min(BOARD.width, place.x))), y: Math.round(Math.max(0, Math.min(BOARD.height, place.y))) };
  };
  const rub = (event: { clientX: number; clientY: number }) => {
    const now = drawing.current, erased = now?.erased;
    if (!now || !erased) return;
    // Everything the rubber passed over since its last place goes, also when it was moved fast. It reaches the same
    // distance on the screen however far the sheet is zoomed.
    const to = spot(event), from = now.last ?? to, reach = 9 / (sheet.current?.getScreenCTM()?.a || 1);
    const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / reach));
    now.last = to;
    for (const mark of marks) {
      if (erased.has(mark.id)) continue;
      for (let step = 0; step <= steps; step++) {
        if (!touches(mark, from.x + (to.x - from.x) * step / steps, from.y + (to.y - from.y) * step / steps, reach)) continue;
        erased.add(mark.id);
        sheet.current?.querySelector('[data-mark="' + mark.id + '"]')?.setAttribute('opacity', '.15');
        break;
      }
    }
  };
  const write = () => {
    if (typing && words.trim()) board.put({ id: crypto.randomUUID(), page: board.page, kind: 'text', color, size, points: [typing.x, typing.y], text: words.trim() }, true);
    setTyping(null); setWords('');
  };

  function down(event: ReactPointerEvent<SVGSVGElement>) {
    if (event.button !== 0 || !event.isPrimary) return;
    const at = spot(event);
    if (tool === 'text') {
      if (typing) { write(); return; }
      const box = frame.current!.getBoundingClientRect(), scale = sheet.current!.getScreenCTM()!.a;
      event.preventDefault();
      setTyping({ ...at, left: event.clientX - box.left, top: event.clientY - box.top, scale });
      return;
    }
    if (tool === 'laser') return;
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* Without it a stroke simply ends at the edge of the sheet. */ }
    if (tool === 'move') drawing.current = { grab: { x: event.clientX, y: event.clientY, corner } };
    else if (tool === 'eraser') { drawing.current = { erased: new Set() }; rub(event); }
    else {
      const mark: BoardMark = { id: crypto.randomUUID(), page: board.page, kind: tool, color, size, points: tool === 'pen' || tool === 'marker' ? [at.x, at.y] : [at.x, at.y, at.x, at.y] };
      drawing.current = { mark };
      board.put(mark, false);
    }
  }
  function move(event: ReactPointerEvent<SVGSVGElement>) {
    const at = spot(event), now = drawing.current;
    if (tool === 'laser') { setDot(at); board.point(at.x, at.y); return; }
    if (!now) return;
    if (now.grab) {
      const scale = sheet.current?.getScreenCTM()?.a || 1;
      setCorner(hold({ x: now.grab.corner.x - (event.clientX - now.grab.x) / scale, y: now.grab.corner.y - (event.clientY - now.grab.y) / scale }));
    } else if (now.erased) rub(event);
    else if (now.mark) {
      const { points } = now.mark;
      if (now.mark.kind === 'pen' || now.mark.kind === 'marker') {
        if (points.length >= 2400 || Math.hypot(at.x - points[points.length - 2], at.y - points[points.length - 1]) < 3) return;
        now.mark = { ...now.mark, points: [...points, at.x, at.y] };
      } else now.mark = { ...now.mark, points: [points[0], points[1], at.x, at.y] };
      board.put(now.mark, false);
    }
  }
  function up() {
    const now = drawing.current;
    drawing.current = undefined;
    if (now?.erased?.size) board.erase(Array.from(now.erased));
    if (!now?.mark) return;
    const [x1, y1, x2, y2] = now.mark.points, stroke = now.mark.kind === 'pen' || now.mark.kind === 'marker';
    // A shape that was only pressed, not dragged, is nothing.
    if (!stroke && Math.hypot(x2 - x1, y2 - y1) < 4) board.discard(now.mark.id); else board.put(now.mark, true);
  }
  // Ctrl+Z and Ctrl+Y (or Ctrl+Shift+Z) undo and redo while the board is open.
  const { undo, redo } = board;
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || (event.target as Element | null)?.closest?.('input, textarea')) return;
      const letter = event.key.toLowerCase();
      if (letter === 'z' && !event.shiftKey) { event.preventDefault(); undo(); }
      else if (letter === 'y' || (letter === 'z' && event.shiftKey)) { event.preventDefault(); redo(); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [undo, redo]);

  /** Saves the page being shown as a picture file. */
  function save() {
    const source = sheet.current;
    if (!source) return;
    const copy = source.cloneNode(true) as SVGSVGElement;
    copy.querySelectorAll('[data-passing]').forEach(node => node.remove());
    copy.setAttribute('viewBox', '0 0 ' + BOARD.width + ' ' + BOARD.height);
    copy.setAttribute('width', String(BOARD.width)); copy.setAttribute('height', String(BOARD.height));
    copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    copy.setAttribute('font-family', 'system-ui, "Malgun Gothic", "Apple SD Gothic Neo", sans-serif');
    const address = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml' }));
    const picture = new Image();
    picture.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = BOARD.width; canvas.height = BOARD.height;
      canvas.getContext('2d')!.drawImage(picture, 0, 0);
      URL.revokeObjectURL(address);
      canvas.toBlob(file => {
        if (!file) return;
        const link = document.createElement('a');
        link.href = URL.createObjectURL(file); link.download = 'whiteboard-' + (number + 1) + '.png';
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 5000);
      }, 'image/png');
    };
    picture.onerror = () => URL.revokeObjectURL(address);
    picture.src = address;
  }

  const tools: { id: Tool; name: string; icon: JSX.Element }[] = [
    { id: 'pen', name: t('Pen', '펜'), icon: <Pencil size={18} /> },
    { id: 'marker', name: t('Highlighter', '형광펜'), icon: <Highlighter size={18} /> },
    { id: 'line', name: t('Line', '선'), icon: <Slash size={18} /> },
    { id: 'arrow', name: t('Arrow', '화살표'), icon: <MoveUpRight size={18} /> },
    { id: 'rect', name: t('Box', '사각형'), icon: <Square size={18} /> },
    { id: 'oval', name: t('Circle', '원'), icon: <Circle size={18} /> },
    { id: 'text', name: t('Text', '글자'), icon: <Type size={18} /> },
    { id: 'eraser', name: t('Eraser', '지우개'), icon: <Eraser size={18} /> },
    { id: 'laser', name: t('Laser pointer', '레이저 포인터'), icon: <Wand size={18} /> },
    { id: 'move', name: t('Move the sheet', '화면 이동'), icon: <Move size={18} /> },
  ];
  const lasers = Object.entries(board.lasers).filter(([, laser]) => laser.page === board.page);
  return <section className={css.board} aria-label={t('Whiteboard', '화이트보드')}>
    <div className={css.head}>
      <strong>{t('Whiteboard', '화이트보드')}</strong><span>{t('Everyone in the call sees and draws on it', '통화 중인 모두가 함께 보고 그려요')}</span>
      <button type="button" onClick={save} title={t('Save this page as a picture', '이 쪽을 그림으로 저장')}><Download size={17} aria-hidden /><span>{t('Save', '저장')}</span></button>
      <button type="button" onClick={onClose} aria-label={t('Close the whiteboard', '화이트보드 닫기')} title={t('Close the whiteboard', '화이트보드 닫기')}><X size={19} /></button>
    </div>
    <div className={css.body}>
      <div ref={frame} className={css.frame} style={{ aspectRatio: BOARD.width + ' / ' + BOARD.height }}>
        <svg ref={sheet} className={css.sheet} data-tool={tool} viewBox={corner.x + ' ' + corner.y + ' ' + wide + ' ' + high}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={() => setDot(null)}>
          <rect width={BOARD.width} height={BOARD.height} fill="#fff" />
          {marks.map(mark => <Mark key={mark.id} mark={mark} />)}
          <g data-passing="">
            {tool === 'laser' && dot && <circle cx={dot.x} cy={dot.y} r={9 / zoom} className={css.laser} />}
            {lasers.map(([id, laser]) => <g key={id} className={css.pointed}>
              <circle cx={laser.x} cy={laser.y} r={9 / zoom} className={css.laser} />
              <text x={laser.x + 14 / zoom} y={laser.y + 6 / zoom} fontSize={18 / zoom}>{teacherNickname(laser.name)}</text>
            </g>)}
          </g>
        </svg>
        {typing && <input className={css.typing} autoFocus value={words} maxLength={200} dir="auto" aria-label={t('Text to put on the board', '보드에 쓸 글자')}
          placeholder={t('Type, then Enter', '쓰고 Enter')}
          style={{ left: typing.left, top: typing.top, fontSize: letters(size) * typing.scale, color }}
          onChange={event => setWords(event.target.value)} onBlur={write}
          onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) write(); else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setWords(''); setTyping(null); } }} />}
      </div>
      <div className={css.tools} role="toolbar" aria-label={t('Drawing tools', '그리기 도구')}>
        {tools.map(item => <button key={item.id} type="button" aria-pressed={tool === item.id} aria-label={item.name} title={item.name} onClick={() => setTool(item.id)}>{item.icon}</button>)}
        <hr />
        {BOARD_COLORS.map(item => <button key={item} type="button" className={css.color} aria-pressed={color === item} aria-label={t('Colour ', '색 ') + item} onClick={() => setColor(item)}><i style={{ background: item }} /></button>)}
        <hr />
        {BOARD_SIZES.map((item, index) => <button key={item} type="button" className={css.color} aria-pressed={size === item} aria-label={[t('Thin', '가늘게'), t('Medium', '보통'), t('Thick', '굵게')][index]}
          title={[t('Thin', '가늘게'), t('Medium', '보통'), t('Thick', '굵게')][index]} onClick={() => setSize(item)}><i style={{ background: '#1f2a24', width: 5 + index * 5, height: 5 + index * 5 }} /></button>)}
      </div>
      <div className={css.strip} data-at="left">
        <button type="button" onClick={board.undo} disabled={!board.canUndo} aria-label={t('Undo', '되돌리기')} title={t('Undo (Ctrl+Z)', '되돌리기 (Ctrl+Z)')}><Undo2 size={17} /></button>
        <button type="button" onClick={board.redo} disabled={!board.canRedo} aria-label={t('Redo', '다시 하기')} title={t('Redo (Ctrl+Y)', '다시 하기 (Ctrl+Y)')}><Redo2 size={17} /></button>
        <i />
        <button type="button" onClick={() => magnify(ZOOMS[Math.max(0, ZOOMS.indexOf(zoom) - 1)])} disabled={zoom === ZOOMS[0]} aria-label={t('Zoom out', '축소')}><Minus size={17} /></button>
        <button type="button" className={css.figure} onClick={() => magnify(1)} title={t('Back to full size', '원래 크기로')}>{Math.round(zoom * 100)}%</button>
        <button type="button" onClick={() => magnify(ZOOMS[Math.min(ZOOMS.length - 1, ZOOMS.indexOf(zoom) + 1)])} disabled={zoom === ZOOMS[ZOOMS.length - 1]} aria-label={t('Zoom in', '확대')}><Plus size={17} /></button>
      </div>
      <div className={css.strip} data-at="right">
        <button type="button" onClick={() => board.turn(board.pages[number - 1])} disabled={number <= 0} aria-label={t('Previous page', '앞쪽')}><ChevronLeft size={17} /></button>
        <span className={css.figure} aria-label={t('Page ' + (number + 1) + ' of ' + board.pages.length, board.pages.length + '쪽 중 ' + (number + 1) + '쪽')}>{number + 1}/{board.pages.length}</span>
        <button type="button" onClick={() => board.turn(board.pages[number + 1])} disabled={number >= board.pages.length - 1} aria-label={t('Next page', '뒤쪽')}><ChevronRight size={17} /></button>
        <button type="button" onClick={board.addPage} disabled={board.full} aria-label={t('Add a page', '쪽 추가')} title={t('Add a page', '쪽 추가')}><FilePlus2 size={17} /></button>
        <button type="button" onClick={() => { if (!marks.length || window.confirm(t('Erase everything on this page for everyone?', '이 쪽에 그린 것을 모두 지울까요? 다른 선생님 화면에서도 지워져요.'))) { if (board.pages.length > 1 && !marks.length) board.removePage(); else board.clear(); } }}
          disabled={!marks.length && board.pages.length < 2} aria-label={marks.length ? t('Erase this page', '이 쪽 모두 지우기') : t('Remove this page', '이 쪽 없애기')}
          title={marks.length ? t('Erase this page', '이 쪽 모두 지우기') : t('Remove this empty page', '빈 쪽 없애기')}><Trash2 size={17} /></button>
      </div>
    </div>
  </section>;
}
