import type { Cells } from "./cells";

/** Above this many rows the exact search is too slow. */
const EXACT_LIMIT = 10;
const MAX_PASSES = 20;

/**
 * Weight of placing two rows next to each other: the number of buckets where
 * they overlap, then the number of events they share.
 */
function pairWeights(cells: Cells): Float64Array {
  const n = cells.rows.length;
  const overlaps = new Float64Array(n * n);
  const shared = new Float64Array(n * n);
  const lastBucket = new Int32Array(n * n).fill(-1);

  const rowsOfEvent = new Map<string, number[]>();
  cells.rows.forEach((row, r) => {
    for (const ids of row.values()) {
      for (const id of ids) {
        const list = rowsOfEvent.get(id);
        if (list) list.push(r);
        else rowsOfEvent.set(id, [r]);
      }
    }
  });

  let total = 0;
  cells.bucketEventIds.forEach((ids, bucket) => {
    for (const id of ids) {
      const members = rowsOfEvent.get(id);
      if (!members) continue;
      for (let i = 0; i < members.length; i++) {
        for (let j = i + 1; j < members.length; j++) {
          const key = members[i]! * n + members[j]!;
          shared[key]! += 1;
          total += 1;
          if (lastBucket[key] !== bucket) {
            lastBucket[key] = bucket;
            overlaps[key]! += 1;
          }
        }
      }
    }
  });

  const weights = new Float64Array(n * n);
  for (let a = 0; a < n; a++) {
    for (let b = a + 1; b < n; b++) {
      const key = a * n + b;
      const weight = overlaps[key]! * (total + 1) + shared[key]!;
      weights[key] = weight;
      weights[b * n + a] = weight;
    }
  }
  return weights;
}

/** Best path through all rows. Ties go to the order closest to the input. */
function exactPath(n: number, weights: Float64Array): number[] {
  const full = (1 << n) - 1;
  // best[mask * n + last]: most weight still to gain from `last`, `mask` used.
  const best = new Float64Array((full + 1) * n);
  const next = new Int8Array((full + 1) * n).fill(-1);
  for (let mask = full - 1; mask > 0; mask--) {
    for (let last = 0; last < n; last++) {
      if (!(mask & (1 << last))) continue;
      let value = -1;
      for (let row = 0; row < n; row++) {
        if (mask & (1 << row)) continue;
        const gain =
          weights[last * n + row]! + best[(mask | (1 << row)) * n + row]!;
        if (gain > value) {
          value = gain;
          next[mask * n + last] = row;
        }
      }
      best[mask * n + last] = value;
    }
  }

  let start = 0;
  for (let row = 1; row < n; row++) {
    if (best[(1 << row) * n + row]! > best[(1 << start) * n + start]!) {
      start = row;
    }
  }
  const path = [start];
  let mask = 1 << start;
  while (path.length < n) {
    const row = next[mask * n + path[path.length - 1]!]!;
    path.push(row);
    mask |= 1 << row;
  }
  return path;
}

/** Joins the heaviest pairs first, then reverses segments while that helps. */
function greedyPath(n: number, weights: Float64Array): number[] {
  const edges: [number, number, number][] = [];
  for (let a = 0; a < n; a++) {
    for (let b = a + 1; b < n; b++) {
      const weight = weights[a * n + b]!;
      if (weight > 0) edges.push([weight, a, b]);
    }
  }
  edges.sort((x, y) => y[0] - x[0] || x[1] - y[1] || x[2] - y[2]);

  const links: number[][] = Array.from({ length: n }, () => []);
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!;
    return i;
  };
  for (const [, a, b] of edges) {
    if (links[a]!.length > 1 || links[b]!.length > 1) continue;
    if (find(a) === find(b)) continue;
    links[a]!.push(b);
    links[b]!.push(a);
    parent[find(a)] = find(b);
  }

  const path: number[] = [];
  const seen = new Array<boolean>(n).fill(false);
  for (let start = 0; start < n; start++) {
    if (seen[start] || links[start]!.length > 1) continue;
    let row: number | undefined = start;
    while (row !== undefined) {
      seen[row] = true;
      path.push(row);
      row = links[row]!.find((other) => !seen[other]);
    }
  }

  const weight = (a: number | undefined, b: number | undefined) =>
    a === undefined || b === undefined ? 0 : weights[a * n + b]!;
  for (let pass = 0; pass < MAX_PASSES; pass++) {
    let improved = false;
    for (let i = 0; i < n - 1; i++) {
      for (let j = i + 1; j < n; j++) {
        const before =
          weight(path[i - 1], path[i]) + weight(path[j], path[j + 1]);
        const after =
          weight(path[i - 1], path[j]) + weight(path[i], path[j + 1]);
        if (after <= before) continue;
        for (let l = i, r = j; l < r; l++, r--) {
          [path[l], path[r]] = [path[r]!, path[l]!];
        }
        improved = true;
      }
    }
    if (!improved) break;
  }
  return path;
}

/** Row indices, top to bottom. */
export function orderRows(cells: Cells): number[] {
  const n = cells.rows.length;
  if (n < 3) return cells.rows.map((_, i) => i);
  const weights = pairWeights(cells);
  return n <= EXACT_LIMIT ? exactPath(n, weights) : greedyPath(n, weights);
}

/** Listed ids first, in that order; the rest follow in input order. */
export function applyOrder(rowIds: string[], order: string[]): number[] {
  const index = new Map(rowIds.map((id, i) => [id, i]));
  const picked = new Set<number>();
  for (const id of order) {
    const i = index.get(id);
    if (i !== undefined) picked.add(i);
  }
  rowIds.forEach((_, i) => picked.add(i));
  return [...picked];
}
