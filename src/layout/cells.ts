import type { Bucket, TimelineEvent, TimelineRow } from "../types";
import { bucketIndex } from "./buckets";

export type Cells = {
  /** Every known event in each bucket. */
  bucketEventIds: string[][];
  /** Per input row: bucket index to the row's event ids in that bucket. */
  rows: Map<number, string[]>[];
};

/** Duplicate ids within a row and ids with no matching event are ignored. */
export function buildCells(
  events: TimelineEvent[],
  rows: TimelineRow[],
  buckets: Bucket[],
): Cells {
  const bucketEventIds: string[][] = buckets.map(() => []);
  const bucketOf = new Map<string, number>();
  for (const event of events) {
    if (bucketOf.has(event.id)) continue;
    const index = bucketIndex(buckets, event.time);
    if (index < 0) continue;
    bucketOf.set(event.id, index);
    bucketEventIds[index]!.push(event.id);
  }

  const rowCells = rows.map((row) => {
    const cells = new Map<number, string[]>();
    for (const id of new Set(row.eventIds)) {
      const index = bucketOf.get(id);
      if (index === undefined) continue;
      const list = cells.get(index);
      if (list) list.push(id);
      else cells.set(index, [id]);
    }
    return cells;
  });

  return { bucketEventIds, rows: rowCells };
}
