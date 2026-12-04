import { WORLD, walkable as plazaWalkable, type Point } from './plaza-map';

const CELL = 14;
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** One walking mesh per map: straight-line checks plus a lazily built grid route. */
export function createNavigation(world: { width: number; height: number }, walkable: (point: Point) => boolean) {
  const COLUMNS = Math.ceil(world.width / CELL);
  const ROWS = Math.ceil(world.height / CELL);
  const center = (id: number): Point => ({ x: (id % COLUMNS + 0.5) * CELL, y: (Math.floor(id / COLUMNS) + 0.5) * CELL });

  /** Used by route smoothing, diagonal edges and manual movement, including the exact last pixel. */
  function clearSegment(from: Point, to: Point) {
    const count = Math.max(1, Math.ceil(distance(from, to) / 3));
    for (let s = 1; s <= count; s++) {
      const t = s / count;
      if (!walkable({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t })) return false;
    }
    return true;
  }

  let graph: number[][] | undefined;
  function navigationGraph() {
    if (graph) return graph;
    const points = Array.from({ length: ROWS * COLUMNS }, (_, id) => center(id));
    const open = points.map(walkable);
    graph = points.map((p, id) => {
      const edges: number[] = [];
      if (!open[id]) return edges;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const next = id + dy * COLUMNS + dx;
        if ((dx || dy) && open[next] && Math.abs(next % COLUMNS - id % COLUMNS) <= 1 && clearSegment(p, points[next])) edges.push(next);
      }
      return edges;
    });
    return graph;
  }

  function connections(point: Point, edges: number[][]) {
    const ids: number[] = [];
    const col = Math.floor(point.x / CELL), row = Math.floor(point.y / CELL);
    for (let y = Math.max(0, row - 2); y <= Math.min(ROWS - 1, row + 2); y++) {
      for (let x = Math.max(0, col - 2); x <= Math.min(COLUMNS - 1, col + 2); x++) {
        const id = y * COLUMNS + x;
        if (edges[id].length && clearSegment(point, center(id))) ids.push(id);
      }
    }
    return ids;
  }

  // The graph is built once on the first obstructed walk. The two exact endpoints are virtual nodes.
  function routeTo(start: Point, goal: Point): Point[] | null {
    if (!walkable(goal)) return null;
    if (clearSegment(start, goal)) return [goal];
    const edges = navigationGraph();
    const goals = new Set(connections(goal, edges));
    const frontier = new Set(connections(start, edges));
    const cost = new Float64Array(edges.length).fill(Infinity);
    const rank = new Float64Array(edges.length);
    const parent = new Int32Array(edges.length).fill(-1);
    for (const id of frontier) {
      cost[id] = distance(start, center(id));
      rank[id] = cost[id] + distance(center(id), goal);
    }
    while (frontier.size) {
      let current = -1, best = Infinity;
      for (const id of frontier) if (rank[id] < best) { best = rank[id]; current = id; }
      if (goals.has(current)) {
        const path: Point[] = [goal];
        for (let id = current; id >= 0; id = parent[id]) path.push(center(id));
        path.push(start);
        path.reverse();
        const result: Point[] = [];
        for (let i = 0; i < path.length - 1;) {
          let next = path.length - 1;
          while (next > i + 1 && !clearSegment(path[i], path[next])) next--;
          result.push(path[next]);
          i = next;
        }
        return result;
      }
      frontier.delete(current);
      for (const next of edges[current]) {
        const tentative = cost[current] + distance(center(current), center(next));
        if (tentative >= cost[next]) continue;
        parent[next] = current;
        cost[next] = tentative;
        rank[next] = tentative + distance(center(next), goal);
        frontier.add(next);
      }
    }
    return null;
  }
  return { clearSegment, routeTo };
}
export type Navigation = ReturnType<typeof createNavigation>;

export const plazaNavigation = createNavigation(WORLD, plazaWalkable);
export const { clearSegment, routeTo } = plazaNavigation;
