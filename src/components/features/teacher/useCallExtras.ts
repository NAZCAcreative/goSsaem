'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { RoomCall } from './useRoomCall';

/** The whiteboard is drawn on a sheet of this size, whatever the size of the screen showing it. */
export const BOARD = { width: 1600, height: 900 };
export const BOARD_KINDS = ['pen', 'marker', 'line', 'arrow', 'rect', 'oval', 'text'] as const;
export const BOARD_COLORS = ['#1f2a24', '#d23b2f', '#2563c9', '#1f9d55', '#e8a11c', '#8b3fc4'];
export const BOARD_SIZES = [3, 6, 12];
const MAX_MARKS = 3000, MAX_PAGES = 20, MAX_POINTS = 3000, TEXT_LENGTH = 200;

export type BoardKind = typeof BOARD_KINDS[number];
/** One thing on the board. `points` are x, y, x, y… : a stroke's path, a shape's two corners, or where a text starts. */
export type BoardMark = { id: string; page: string; kind: BoardKind; color: string; size: number; points: number[]; text?: string };
export type BoardLaser = { x: number; y: number; page: string; name: string };
type Step = { added: BoardMark[]; removed: BoardMark[] };

const label = (value: unknown, length: number) => typeof value === 'string' && value.length > 0 && value.length <= length && /^[\w-]+$/.test(value) ? value : null;
/** What arrives from others is checked before it is drawn. */
function readMark(value: unknown): BoardMark | null {
  if (!value || typeof value !== 'object') return null;
  const { id, page, kind, color, size, points, text } = value as Record<string, unknown>;
  const mark = { id: label(id, 60), page: label(page, 40), kind: BOARD_KINDS.find(item => item === kind) };
  if (!mark.id || !mark.page || !mark.kind || typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) return null;
  if (!Array.isArray(points) || points.length < 2 || points.length > MAX_POINTS || points.length % 2 || !points.every(point => typeof point === 'number' && Number.isFinite(point))) return null;
  if (mark.kind === 'text' && (typeof text !== 'string' || !text.trim())) return null;
  return { id: mark.id, page: mark.page, kind: mark.kind, color, size: Math.max(1, Math.min(40, Number(size) || 3)), points: points as number[],
    text: mark.kind === 'text' ? (text as string).slice(0, TEXT_LENGTH) : undefined };
}
const readPages = (value: unknown) => {
  const pages = Array.isArray(value) ? value.map(item => label(item, 40)).filter((item): item is string => !!item) : [];
  return pages.length ? Array.from(new Set(pages)).slice(0, MAX_PAGES) : null;
};

/**
 * The whiteboard of a call. Everyone in the call draws on the same pages; each change goes to the others as it is made,
 * and whoever joins later is given what is already there. It lives only as long as someone is in the call: nothing is stored.
 */
export function useCallBoard(call: RoomCall) {
  const { phase, tell, hear, parties } = call;
  const book = useRef({ pages: ['p1'], page: 'p1', marks: new Map<string, BoardMark>(), done: [] as Step[], undone: [] as Step[], sent: new Map<string, number>() });
  const [view, setView] = useState({ pages: ['p1'], page: 'p1', marks: [] as BoardMark[], canUndo: false, canRedo: false });
  const [lasers, setLasers] = useState<Record<string, BoardLaser>>({});
  /** Counts up each time someone else opens the board, so the room can show it here too. */
  const [called, setCalled] = useState(0);
  const show = useCallback(() => {
    const { pages, page, marks, done, undone } = book.current;
    setView({ pages, page, marks: Array.from(marks.values()), canUndo: done.length > 0, canRedo: undone.length > 0 });
  }, []);
  const on = phase === 'on';

  useEffect(() => {
    if (!on) return;
    const now = book.current, fading = new Map<string, ReturnType<typeof setTimeout>>();
    const stop = hear('board', (data, from, name) => {
      const { op, mark, ids, page, pages, marks, x, y } = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
      if (op === 'put') {
        const read = readMark(mark);
        if (read && (now.marks.has(read.id) || now.marks.size < MAX_MARKS)) now.marks.set(read.id, read);
      } else if (op === 'del' && Array.isArray(ids)) {
        for (const id of ids) if (typeof id === 'string') now.marks.delete(id);
      } else if (op === 'turn' || op === 'pages') {
        const list = op === 'pages' ? readPages(pages) : now.pages, turned = label(page, 40);
        if (!list) return;
        now.pages = list;
        now.marks.forEach(item => { if (!list.includes(item.page)) now.marks.delete(item.id); });
        if (turned && list.includes(turned)) now.page = turned; else if (!list.includes(now.page)) now.page = list[0];
      } else if (op === 'ask') {
        // Whoever has something on the board gives it to the newcomer, in pieces small enough to send.
        if (!now.marks.size && now.pages.length === 1) return;
        let piece: BoardMark[] = [], weight = 0;
        const send = () => { tell('board', { op: 'all', pages: now.pages, page: now.page, marks: piece }, from); piece = []; weight = 0; };
        now.marks.forEach(item => { const size = item.points.length * 6 + 200; if (weight + size > 60000) send(); piece.push(item); weight += size; });
        send();
        return;
      } else if (op === 'all') {
        const list = readPages(pages), turned = label(page, 40);
        if (list && list.length >= now.pages.length) { now.pages = list; if (turned && list.includes(turned)) now.page = turned; }
        if (Array.isArray(marks)) for (const item of marks) { const read = readMark(item); if (read && now.marks.size < MAX_MARKS) now.marks.set(read.id, read); }
      } else if (op === 'laser') {
        const turned = label(page, 40);
        if (typeof x !== 'number' || typeof y !== 'number' || !turned) return;
        setLasers(all => ({ ...all, [from]: { x, y, page: turned, name } }));
        clearTimeout(fading.get(from));
        fading.set(from, setTimeout(() => setLasers(({ [from]: _gone, ...rest }) => rest), 1500));
        return;
      } else if (op === 'open') { setCalled(count => count + 1); return; }
      else return;
      show();
    });
    return () => {
      stop(); fading.forEach(clearTimeout);
      // The call is over: the board is wiped.
      book.current = { pages: ['p1'], page: 'p1', marks: new Map(), done: [], undone: [], sent: new Map() };
      show(); setLasers({});
    };
  }, [on, hear, tell, show]);

  // On joining, ask those already here for the board.
  const asked = useRef(false);
  useEffect(() => {
    if (!on) { asked.current = false; return; }
    if (asked.current || !parties.length) return;
    asked.current = true;
    tell('board', { op: 'ask' });
  }, [on, parties.length, tell]);

  const change = useCallback((step: Step, record = true) => {
    const now = book.current;
    for (const mark of step.removed) now.marks.delete(mark.id);
    for (const mark of step.added) now.marks.set(mark.id, mark);
    if (step.removed.length) tell('board', { op: 'del', ids: step.removed.map(mark => mark.id) });
    for (const mark of step.added) tell('board', { op: 'put', mark });
    if (record) { now.done.push(step); if (now.done.length > 100) now.done.shift(); now.undone = []; }
    show();
  }, [tell, show]);

  /** Draws or redraws one mark. While a stroke is still being drawn (`done` false) the others see it grow a few times a second. */
  const put = useCallback((mark: BoardMark, done: boolean) => {
    const now = book.current;
    if (!now.marks.has(mark.id) && now.marks.size >= MAX_MARKS) return;
    if (done) { now.sent.delete(mark.id); change({ added: [mark], removed: [] }); return; }
    now.marks.set(mark.id, mark);
    if (Date.now() - (now.sent.get(mark.id) ?? 0) > 110) { now.sent.set(mark.id, Date.now()); tell('board', { op: 'put', mark }); }
    show();
  }, [change, tell, show]);
  const erase = useCallback((ids: string[]) => {
    const removed = ids.map(id => book.current.marks.get(id)).filter((mark): mark is BoardMark => !!mark);
    if (removed.length) change({ added: [], removed });
  }, [change]);
  /** Takes back a mark that came to nothing, without leaving a step to undo. */
  const discard = useCallback((id: string) => {
    const mark = book.current.marks.get(id);
    if (mark) change({ added: [], removed: [mark] }, false);
  }, [change]);
  const clear = useCallback(() => erase(Array.from(book.current.marks.values()).filter(mark => mark.page === book.current.page).map(mark => mark.id)), [erase]);
  const undo = useCallback(() => {
    const step = book.current.done.pop();
    if (!step) return;
    book.current.undone.push(step);
    change({ added: step.removed, removed: step.added }, false);
  }, [change]);
  const redo = useCallback(() => {
    const step = book.current.undone.pop();
    if (!step) return;
    book.current.done.push(step);
    change(step, false);
  }, [change]);
  /** Everyone turns the page together. */
  const turn = useCallback((page: string) => {
    const now = book.current;
    if (!now.pages.includes(page) || page === now.page) return;
    now.page = page;
    tell('board', { op: 'turn', page });
    show();
  }, [tell, show]);
  const setPages = useCallback((pages: string[], page: string) => {
    const now = book.current;
    now.pages = pages; now.page = page;
    now.marks.forEach(mark => { if (!pages.includes(mark.page)) now.marks.delete(mark.id); });
    // What was on a removed page cannot be brought back by undoing.
    now.done = []; now.undone = [];
    tell('board', { op: 'pages', pages, page });
    show();
  }, [tell, show]);
  const addPage = useCallback(() => {
    const now = book.current;
    if (now.pages.length >= MAX_PAGES) return;
    const page = 'p' + crypto.randomUUID().slice(0, 8);
    setPages([...now.pages, page], page);
  }, [setPages]);
  const removePage = useCallback(() => {
    const now = book.current;
    if (now.pages.length < 2) return;
    const at = now.pages.indexOf(now.page), pages = now.pages.filter(page => page !== now.page);
    setPages(pages, pages[Math.min(at, pages.length - 1)]);
  }, [setPages]);
  const pointed = useRef(0);
  /** The laser pointer: a dot the others see for a moment where this teacher points. */
  const point = useCallback((x: number, y: number) => {
    if (Date.now() - pointed.current < 70) return;
    pointed.current = Date.now();
    tell('board', { op: 'laser', x: Math.round(x), y: Math.round(y), page: book.current.page });
  }, [tell]);
  /** Asks the others to look at the board. */
  const open = useCallback(() => tell('board', { op: 'open' }), [tell]);

  return { ...view, lasers, called, put, erase, discard, clear, undo, redo, turn, addPage, removePage, point, open, full: view.pages.length >= MAX_PAGES };
}
export type CallBoard = ReturnType<typeof useCallBoard>;
