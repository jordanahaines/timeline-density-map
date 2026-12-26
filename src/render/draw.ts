import type { Scene } from "../layout/scene";
import { sharedIds } from "../layout/scene";
import { stackAt, type Hit } from "./hit-test";

export type Theme = {
  grid: string;
  ink: string;
  hover: string;
  circle: string;
  star: string;
};

export type Highlight = {
  col: number;
  /** Rows whose squares and circles highlight. */
  rows: Set<number>;
  /** Rows elsewhere in the column that share events with a hovered circle. */
  related: Set<number>;
};

export type Marked = { col: number; rows: number[] };

export function highlightFor(scene: Scene, hit: Hit | null): Highlight | null {
  if (!hit) return null;
  const [first, last] = stackAt(scene, hit.col, hit.row);
  const rows = new Set<number>();
  for (let row = first; row <= last; row++) rows.add(row);

  const related = new Set<number>();
  const column = scene.columns[hit.col]!;
  for (const circle of hit.circles) {
    for (const other of column.circles.values()) {
      if (rows.has(other.row)) continue;
      if (sharedIds(circle.eventIds, other.eventIds).length > 0) {
        related.add(other.row);
      }
    }
  }
  return { col: hit.col, rows, related };
}

/** A solid five-pointed star centred on (x, y). */
function drawStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
) {
  ctx.beginPath();
  for (let point = 0; point < 10; point++) {
    const angle = (point * Math.PI) / 5 - Math.PI / 2;
    const reach = point % 2 === 0 ? radius : radius * 0.45;
    ctx.lineTo(x + reach * Math.cos(angle), y + reach * Math.sin(angle));
  }
  ctx.closePath();
  ctx.fill();
}

export type DrawOptions = {
  theme: Theme;
  /** Scroll position: the grid point at the canvas's top left. */
  left: number;
  top: number;
  width: number;
  height: number;
  highlight: Highlight | null;
  selected: Marked | null;
  overlapStars: boolean;
};

/** Draws the visible part of the grid: rules, hover, circles, then stars. */
export function draw(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  options: DrawOptions,
) {
  const { theme, left, top, width, height, highlight, selected } = options;
  const { overlapStars } = options;
  const size = scene.cellSize;
  const firstCol = Math.max(0, Math.floor(left / size) - 1);
  const lastCol = Math.min(
    scene.columns.length - 1,
    Math.ceil((left + width) / size),
  );
  const firstRow = Math.max(0, Math.floor(top / size));
  const lastRow = Math.min(
    scene.rows.length - 1,
    Math.ceil((top + height) / size),
  );

  ctx.clearRect(0, 0, width, height);
  ctx.save();
  ctx.translate(-left, -top);

  ctx.fillStyle = theme.grid;
  for (let col = firstCol; col <= lastCol + 1; col++) {
    ctx.fillRect(col * size, top, 1, height);
  }
  for (let row = firstRow; row <= lastRow + 1; row++) {
    ctx.fillRect(left, row * size - 1, width, 1);
  }

  if (highlight) {
    ctx.fillStyle = theme.hover;
    for (const row of highlight.rows) {
      ctx.fillRect(highlight.col * size, row * size, size, size);
    }
  }

  // A stack can reach past the visible rows, so loop over whole columns.
  for (let col = firstCol; col <= lastCol; col++) {
    const column = scene.columns[col]!;
    for (const circle of column.circles.values()) {
      const color = scene.rows[circle.row]!.color ?? theme.circle;
      const hot =
        highlight?.col === col &&
        (highlight.rows.has(circle.row) || highlight.related.has(circle.row));
      const picked =
        selected?.col === col && selected.rows.includes(circle.row);
      ctx.beginPath();
      ctx.arc(circle.x, circle.y, circle.r, 0, Math.PI * 2);
      ctx.globalAlpha = 0.6;
      ctx.fillStyle = color;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.lineWidth = picked ? 2.5 : hot ? 1.5 : 1;
      ctx.strokeStyle = picked || hot ? theme.ink : color;
      ctx.stroke();
    }

    if (!overlapStars) continue;
    // On top, in the middle of where each linked pair overlaps.
    for (const link of column.links.values()) {
      const upper = column.circles.get(link.row);
      const lower = column.circles.get(link.row + 1);
      if (!upper || !lower) continue;
      const hot =
        highlight?.col === col &&
        highlight.rows.has(link.row) &&
        highlight.rows.has(link.row + 1);
      const picked =
        selected?.col === col &&
        selected.rows.includes(link.row) &&
        selected.rows.includes(link.row + 1);
      ctx.globalAlpha = 1;
      ctx.fillStyle = theme.star;
      drawStar(
        ctx,
        upper.x,
        (upper.y + upper.r + lower.y - lower.r) / 2,
        size * (hot || picked ? 0.2 : 0.16),
      );
    }
  }
  ctx.restore();
}
