import { expect, it } from "vitest";
import { buildScene } from "../src/layout/scene";

// A fixed seed keeps runs comparable.
let seed = 1;
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;

it("orders and lays out 10,000 events and 100 rows in under 200 ms", () => {
  const events = Array.from({ length: 10_000 }, (_, i) => ({
    id: `e${i}`,
    time: -3000 + random() * 5020,
  }));
  const rows = Array.from({ length: 100 }, (_, i) => ({
    id: `r${i}`,
    label: `Row ${i}`,
    eventIds: [] as string[],
  }));
  for (const event of events) {
    const home = Math.floor(random() * 100);
    rows[home]!.eventIds.push(event.id);
    // A quarter of events are shared with a second row.
    if (random() < 0.25) rows[(home + 3) % 100]!.eventIds.push(event.id);
  }
  const times = Array.from({ length: 7 }, () => {
    const start = performance.now();
    buildScene({ events, rows, cellSize: 32 });
    return performance.now() - start;
  }).sort((a, b) => a - b);
  console.log(`median layout: ${times[3]!.toFixed(1)} ms`);
  expect(times[3]).toBeLessThan(200);
});
