import type { CSSProperties } from 'react';
import type { GateLeaf } from '@/lib/campus/gate-map';
import styles from './Gate.module.css';

const polygon = (outline: [number, number][]) => 'polygon(' + outline.map(([x, y]) => x + 'px ' + y + 'px').join(',') + ')';
const MOTES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

/**
 * The gate's two door leaves, cut out of the painted map so they can swing inward.
 * Closed, they show the very pixels under them; open, the campus light comes through the doorway.
 * Everything is placed in map coordinates, as a child of the stage's world.
 */
export function GateDoors({ image, leaves, open }: { image: string; leaves: [GateLeaf, GateLeaf]; open: boolean }) {
  const points = leaves.flatMap(leaf => leaf.outline);
  const xs = points.map(point => point[0]), ys = points.map(point => point[1]);
  const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
  const middle = (top + bottom) / 2;
  const local = (outline: [number, number][]) => polygon(outline.map(([x, y]) => [x - left, y - top]));
  return <div className={styles.doors} data-gate-doors="" data-open={open || undefined} aria-hidden="true">
    <div className={styles.doorway} style={{ left, top, width: right - left, height: bottom - top }}>
      {leaves.map((leaf, index) => <span key={index} className={styles.inside}
        style={{ clipPath: local(leaf.outline) }} />)}
      {MOTES.map(index => <i key={index} className={styles.mote} style={{ '--mote': index } as CSSProperties} />)}
    </div>
    {leaves.map((leaf, index) => <div key={index} className={styles.leaf} data-side={index ? 'right' : 'left'}
      style={{ backgroundImage: 'url(' + image + ')', clipPath: polygon(leaf.outline), transformOrigin: leaf.hinge + 'px ' + middle + 'px' }} />)}
    <span className={styles.spill} style={{ left: (left + right) / 2, top: bottom }} />
  </div>;
}
