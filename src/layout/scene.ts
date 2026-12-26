import type {
  Bucket,
  BucketSegment,
  TimelineEvent,
  TimelineRow,
} from "../types";
import { buildBuckets, formatYear } from "./buckets";
import { buildCells } from "./cells";
import { radius, stackRun } from "./geometry";
import { applyOrder, orderRows } from "./order";

export type Circle = {
  /** Position in the ordered rows. */
  row: number;
  col: number;
  x: number;
  y: number;
  r: number;
  eventIds: string[];
};

/** Shared events between `row` and `row + 1` in one column. */
export type Link = {
  row: number;
  col: number;
  eventIds: string[];
};

export type Column = {
  bucket: Bucket;
  eventIds: string[];
  circles: Map<number, Circle>;
  links: Map<number, Link>;
};

export type Scene = {
  rows: TimelineRow[];
  columns: Column[];
  cellSize: number;
  width: number;
  height: number;
};

export type SceneInput = {
  events: TimelineEvent[];
  rows: TimelineRow[];
  buckets?: BucketSegment[];
  formatTime?: (time: number) => string;
  rowOrder?: string[];
  cellSize: number;
};

export function sharedIds(a: string[], b: string[]): string[] {
  const other = new Set(b);
  return a.filter((id) => other.has(id));
}

export function buildScene({
  events,
  rows,
  buckets: segments,
  formatTime = formatYear,
  rowOrder,
  cellSize,
}: SceneInput): Scene {
  const times = events.map((event) => event.time);
  const buckets = buildBuckets(times, segments, formatTime);
  const cells = buildCells(events, rows, buckets);
  const order = rowOrder
    ? applyOrder(
        rows.map((row) => row.id),
        rowOrder,
      )
    : orderRows(cells);
  const ordered = order.map((i) => cells.rows[i]!);

  let maxCount = 1;
  for (const row of ordered) {
    for (const ids of row.values()) maxCount = Math.max(maxCount, ids.length);
  }

  const columns = buckets.map((bucket, col): Column => {
    const circles = new Map<number, Circle>();
    const links = new Map<number, Link>();
    const x = col * cellSize + cellSize / 2;
    let row = 0;
    while (row < ordered.length) {
      const first = ordered[row]!.get(col);
      if (!first) {
        row++;
        continue;
      }
      // Extend the run while the next row shares events with the last one.
      const run = [first];
      const fractions: number[] = [];
      for (;;) {
        const last = run[run.length - 1]!;
        const next = ordered[row + run.length]?.get(col);
        if (!next) break;
        const shared = sharedIds(last, next);
        if (shared.length === 0) break;
        const upper = row + run.length - 1;
        links.set(upper, { row: upper, col, eventIds: shared });
        fractions.push(shared.length / Math.min(last.length, next.length));
        run.push(next);
      }
      const radii = run.map((ids) => radius(ids.length, maxCount, cellSize));
      const centres = stackRun(radii, fractions, row, cellSize);
      run.forEach((eventIds, i) => {
        circles.set(row + i, {
          row: row + i,
          col,
          x,
          y: centres[i]!,
          r: radii[i]!,
          eventIds,
        });
      });
      row += run.length;
    }
    return { bucket, eventIds: cells.bucketEventIds[col]!, circles, links };
  });

  return {
    rows: order.map((i) => rows[i]!),
    columns,
    cellSize,
    width: columns.length * cellSize,
    height: rows.length * cellSize,
  };
}
