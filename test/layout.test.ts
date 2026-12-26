import { describe, expect, it } from "vitest";
import { bucketIndex, buildBuckets, formatYear } from "../src/layout/buckets";
import { buildCells } from "../src/layout/cells";
import { applyOrder, orderRows } from "../src/layout/order";
import { buildScene } from "../src/layout/scene";
import { highlightFor } from "../src/render/draw";
import { hitTest } from "../src/render/hit-test";
import { events, row } from "./fixtures";

const distance = (a: { y: number }, b: { y: number }) => Math.abs(a.y - b.y);

describe("buckets", () => {
  it("uses 500, 100 and 10 year defaults with half-open boundaries", () => {
    const buckets = buildBuckets([-5000, 1712]);
    const at = (t: number) => buckets[bucketIndex(buckets, t)]!;
    expect(at(-5000)).toMatchObject({ start: -5000, end: -4500 });
    expect(at(-0.5)).toMatchObject({ start: -500, end: 0 });
    expect(at(0)).toMatchObject({ start: 0, end: 100 });
    expect(at(1699.9)).toMatchObject({ start: 1600, end: 1700 });
    expect(at(1700)).toMatchObject({ start: 1700, end: 1710 });
    expect(buckets.at(-1)).toMatchObject({ start: 1710, end: 1720 });
  });

  it("adds Earlier and Later only when needed", () => {
    const segments = [{ from: 0, to: 20, size: 10 }];
    expect(buildBuckets([5], segments).map((b) => b.label)).toEqual([
      "1",
      "10",
    ]);
    expect(buildBuckets([-1, 20], segments).map((b) => b.label)).toEqual([
      "Earlier",
      "1",
      "10",
      "Later",
    ]);
  });

  it("uses a custom formatter and writes BC years", () => {
    const labels = buildBuckets(
      [1],
      [{ from: 0, to: 10, size: 10 }],
      (t) => `y${t}`,
    ).map((b) => b.label);
    expect(labels).toEqual(["y0"]);
    expect(formatYear(-500)).toBe("500 BC");
  });

  it("accepts segments in any order", () => {
    const buckets = buildBuckets(
      [5, 15],
      [
        { from: 10, to: 20, size: 10 },
        { from: 0, to: 10, size: 10 },
      ],
    );
    expect(buckets.map((b) => b.start)).toEqual([0, 10]);
  });

  it("returns nothing for no finite times", () => {
    expect(buildBuckets([Number.NaN])).toEqual([]);
  });
});

describe("cells", () => {
  it("ignores duplicate and unknown ids", () => {
    const list = events({ a: 1801, b: 1802 });
    const cells = buildCells(
      list,
      [row("r", ["a", "a", "b", "zz"])],
      buildBuckets(list.map((e) => e.time)),
    );
    expect([...cells.rows[0]!.values()]).toEqual([["a", "b"]]);
  });
});

describe("row order", () => {
  const order = (rows: ReturnType<typeof row>[], ids: string[]) => {
    const list = events(Object.fromEntries(ids.map((id, i) => [id, 1800 + i])));
    const buckets = buildBuckets(list.map((e) => e.time));
    return orderRows(buildCells(list, rows, buckets)).map((i) => rows[i]!.id);
  };

  it("puts sharing rows next to each other", () => {
    const rows = [row("a", ["1"]), row("b", ["2"]), row("c", ["1", "2"])];
    expect(order(rows, ["1", "2"])).toEqual(["a", "c", "b"]);
  });

  it("prefers more overlapping buckets over more shared events", () => {
    const list = events({ x: 1801, y: 1811, p: 1821, q: 1821, s: 1821 });
    const rows = [
      row("a", ["x", "y", "p", "q", "s"]),
      row("b", ["p", "q", "s"]),
      row("c", ["x", "y"]),
      row("d", ["p"]),
    ];
    const cells = buildCells(list, rows, buildBuckets(list.map((e) => e.time)));
    const ids = orderRows(cells).map((i) => rows[i]!.id);
    expect(Math.abs(ids.indexOf("a") - ids.indexOf("c"))).toBe(1);
  });

  it("keeps input order when nothing is shared", () => {
    const rows = [row("a", ["1"]), row("b", ["2"]), row("c", ["3"])];
    expect(order(rows, ["1", "2", "3"])).toEqual(["a", "b", "c"]);
  });

  it("is deterministic and joins chains for many rows", () => {
    const ids = Array.from({ length: 20 }, (_, i) => `e${i}`);
    // Row i shares one event with row i + 1; input order is scrambled.
    const rows = Array.from({ length: 20 }, (_, k) => {
      const i = (k * 7) % 20;
      return row(`r${i}`, [ids[i]!, ...(i ? [ids[i - 1]!] : [])]);
    });
    const first = order(rows, ids);
    expect(order(rows, ids)).toEqual(first);
    const steps = first.slice(1).map((id, i) => {
      return Math.abs(Number(id.slice(1)) - Number(first[i]!.slice(1)));
    });
    expect(steps.every((step) => step === 1)).toBe(true);
  });

  it("applies an explicit order, then the rest", () => {
    expect(applyOrder(["a", "b", "c"], ["c", "zz"])).toEqual([2, 0, 1]);
  });
});

describe("geometry", () => {
  const cellSize = 32;
  const scene = (rows: ReturnType<typeof row>[], ids: string[]) =>
    buildScene({
      events: events(Object.fromEntries(ids.map((id) => [id, 1800]))),
      rows,
      rowOrder: rows.map((r) => r.id),
      cellSize,
    });
  const circles = (s: ReturnType<typeof scene>) => [
    ...s.columns.at(-1)!.circles.values(),
  ];
  const ids = Array.from({ length: 30 }, (_, i) => `${i}`);

  it("makes area proportional to count and fits the column", () => {
    const s = scene(
      [row("a", ids.slice(0, 16)), row("b", ids.slice(16, 20))],
      ids,
    );
    const [a, b] = circles(s);
    expect(a!.r).toBe(cellSize / 2 - 1);
    expect(b!.r).toBeGreaterThanOrEqual(6);
    expect(b!.r).toBeLessThan(a!.r);
  });

  it("centres circles that share nothing, without overlap", () => {
    const [a, b] = circles(
      scene([row("a", ids.slice(0, 9)), row("b", ids.slice(9, 18))], ids),
    );
    expect([a!.y, b!.y]).toEqual([16, 48]);
    expect(distance(a!, b!)).toBeGreaterThanOrEqual(a!.r + b!.r);
  });

  it("overlaps more the more is shared", () => {
    const little = circles(
      scene([row("a", ids.slice(0, 10)), row("b", ids.slice(9, 19))], ids),
    );
    const lots = circles(
      scene([row("a", ids.slice(0, 10)), row("b", ids.slice(1, 11))], ids),
    );
    expect(distance(little[0]!, little[1]!)).toBeLessThan(little[0]!.r * 2);
    expect(distance(lots[0]!, lots[1]!)).toBeLessThan(
      distance(little[0]!, little[1]!),
    );
  });

  it("intersects a chain of three small circles inside their rows", () => {
    const [a, b, c] = circles(
      scene([row("a", ["1"]), row("b", ["1", "2"]), row("c", ["2"])], [...ids]),
    );
    expect(distance(a!, b!)).toBeLessThan(a!.r + b!.r);
    expect(distance(b!, c!)).toBeLessThan(b!.r + c!.r);
    expect(a!.y - a!.r).toBeGreaterThanOrEqual(0);
    expect(c!.y + c!.r).toBeLessThanOrEqual(3 * cellSize);
  });
});

describe("hit testing", () => {
  const scene = buildScene({
    events: events({ s: 1700, a: 1700, b: 1700, c: 1700 }),
    rows: [row("a", ["s", "a"]), row("b", ["s", "b"]), row("c", ["c"])],
    buckets: [{ from: 1700, to: 1710, size: 10 }],
    rowOrder: ["a", "b", "c"],
    cellSize: 32,
  });
  const [a, b] = [...scene.columns[0]!.circles.values()];

  it("returns a circle, an overlap, or the bare square", () => {
    expect(hitTest(scene, a!.x, a!.y - a!.r + 1)!.circles).toEqual([a]);
    expect(hitTest(scene, a!.x, (a!.y + b!.y) / 2)!.circles).toEqual([a, b]);
    expect(hitTest(scene, 1, 70)).toEqual({ col: 0, row: 2, circles: [] });
    expect(hitTest(scene, 40, 10)).toBeNull();
    expect(hitTest(scene, 1, 100)).toBeNull();
  });

  it("highlights the whole linked stack", () => {
    const linked = highlightFor(scene, hitTest(scene, 1, 33));
    expect([...linked!.rows]).toEqual([0, 1]);
    const alone = highlightFor(scene, hitTest(scene, 1, 70));
    expect([...alone!.rows]).toEqual([2]);
  });
});
