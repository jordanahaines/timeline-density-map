import type { Circle, Scene } from "../layout/scene";

export type Hit = {
  col: number;
  /** The row whose stack should highlight. */
  row: number;
  /** One circle, two linked circles (an overlap), or none. */
  circles: Circle[];
};

/** `x` and `y` are in grid coordinates. */
export function hitTest(scene: Scene, x: number, y: number): Hit | null {
  const col = Math.floor(x / scene.cellSize);
  const square = Math.floor(y / scene.cellSize);
  const column = scene.columns[col];
  if (!column || square < 0 || square >= scene.rows.length) return null;

  const inside = [...column.circles.values()]
    .filter((c) => Math.hypot(x - c.x, y - c.y) <= c.r)
    .sort((a, b) => a.row - b.row);

  // Circles are drawn top row first, so search from the last one down.
  for (let i = inside.length - 1; i > 0; i--) {
    const lower = inside[i]!;
    const upper = inside[i - 1]!;
    if (lower.row === upper.row + 1 && column.links.has(upper.row)) {
      return { col, row: upper.row, circles: [upper, lower] };
    }
  }
  const top = inside[inside.length - 1];
  if (top) return { col, row: top.row, circles: [top] };
  return { col, row: square, circles: [] };
}

/** First and last row of the linked stack containing `row`. */
export function stackAt(
  scene: Scene,
  col: number,
  row: number,
): [number, number] {
  const links = scene.columns[col]?.links;
  let first = row;
  let last = row;
  while (links?.has(first - 1)) first--;
  while (links?.has(last)) last++;
  return [first, last];
}
