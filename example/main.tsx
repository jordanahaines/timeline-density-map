import { useState } from "react";
import { createRoot } from "react-dom/client";
import { DensityTimeline, type Target, type TimelineRow } from "../src";
import "../src/styles.css";

// Made-up data: each row takes a slice of years, and neighbours share some.
let seed = 7;
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;

const events = Array.from({ length: 700 }, (_, i) => ({
  id: `e${i}`,
  time: i < 20 ? -600 + i * 60 : 1750 + random() * 200,
}));

const colors = ["#2f5f8f", "#b4482e", "#8a6a1f", "#4f7a4a", "#6b4e7a"];
const rows: TimelineRow[] = Array.from({ length: 10 }, (_, i) => ({
  id: `r${i}`,
  label: `Collection ${i + 1}`,
  color: colors[i % colors.length],
  eventIds: events
    .filter((e, n) => {
      const start = 1750 + i * 16;
      if (n < 20) return i === 0;
      // A core slice, plus events borrowed by the next row: a chain.
      return e.time >= start && e.time < start + 40 && n % 10 > 3;
    })
    .map((e) => e.id),
}));

const cover = (row: TimelineRow) => (
  <span
    style={{ display: "block", width: 18, height: 26, background: row.color }}
  />
);

function App() {
  const [last, setLast] = useState("Nothing clicked yet");
  const report = (t: Target) =>
    setLast(`${t.kind}: ${t.eventIds.length} events, ${t.bucket.label}`);
  return (
    <main style={{ fontFamily: "system-ui", padding: 16 }}>
      <p>{last}</p>
      <div style={{ height: 420, display: "flex", flexDirection: "column" }}>
        <DensityTimeline
          events={events}
          rows={rows}
          labelWidth={48}
          overlapStars
          renderRowLabel={cover}
          renderRowPopover={(row) => (
            <div style={{ padding: 12, width: 200 }}>
              <strong>{row.label}</strong>
              <div>{row.eventIds.length} events</div>
            </div>
          )}
          onCellClick={report}
          onOverlapClick={report}
        />
      </div>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
