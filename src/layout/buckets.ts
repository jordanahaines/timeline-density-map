import type { Bucket, BucketSegment } from "../types";

export const DEFAULT_SEGMENTS: BucketSegment[] = [
  { from: -5000, to: 0, size: 500 },
  { from: 0, to: 1700, size: 100 },
  { from: 1700, size: 10 },
];

/** Guards against a runaway loop when a segment is tiny compared with its span. */
const MAX_BUCKETS = 10_000;

/** A year, with negative values as BC and year 0 written as 1. */
export function formatYear(time: number): string {
  const year = Math.floor(time);
  if (year < 0) return `${-year} BC`;
  return year === 0 ? "1" : `${year}`;
}

export function buildBuckets(
  times: number[],
  segments: BucketSegment[] = DEFAULT_SEGMENTS,
  format: (time: number) => string = formatYear,
): Bucket[] {
  let min = Infinity;
  let max = -Infinity;
  for (const time of times) {
    if (!Number.isFinite(time)) continue;
    if (time < min) min = time;
    if (time > max) max = time;
  }
  if (min === Infinity) return [];

  const buckets: Bucket[] = [];
  const ascending = [...segments].sort((a, b) => a.from - b.from);
  for (const { from, to, size } of ascending) {
    if (!(size > 0)) continue;
    for (let i = 0; buckets.length < MAX_BUCKETS; i++) {
      // Multiplying, not accumulating, keeps fractional sizes from drifting.
      const start = from + i * size;
      if (to === undefined ? start > max : start >= to) break;
      const end = Math.min(from + (i + 1) * size, to ?? Infinity);
      buckets.push({ start, end, label: format(start) });
    }
  }

  const first = buckets[0];
  const last = buckets[buckets.length - 1];
  if (!first || !last) return [];
  if (min < first.start) {
    buckets.unshift({ start: -Infinity, end: first.start, label: "Earlier" });
  }
  if (max >= last.end) {
    buckets.push({ start: last.end, end: Infinity, label: "Later" });
  }
  return buckets;
}

/** Index of the bucket holding `time` (start included, end excluded), or -1. */
export function bucketIndex(buckets: Bucket[], time: number): number {
  let low = 0;
  let high = buckets.length - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    const bucket = buckets[mid]!;
    if (time < bucket.start) high = mid - 1;
    else if (time >= bucket.end) low = mid + 1;
    else return mid;
  }
  return -1;
}
