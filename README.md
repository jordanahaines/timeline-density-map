# timeline-density-map

A React timeline that shows where events cluster across long spans of time, and
which groups share them.

Each row is a group (a book, a person, a project) and each column is a span of
time. A square with events gets one circle, bigger the more events it holds.
Where neighbouring rows share events, their circles move together and overlap.

- Draws on a canvas and renders only what is visible, so thousands of events stay
  quick.
- Orders rows automatically to show as many overlaps as it can.
- Row labels and popovers are yours to render.
- Works with a keyboard and announces circles to screen readers.
- No runtime dependencies beyond React 18 or 19.

> Not yet published to npm, and the API may still change.

## Use

```tsx
import { DensityTimeline } from "timeline-density-map";
import "timeline-density-map/styles.css";

const events = [
  { id: "sarajevo", time: 1914 },
  { id: "versailles", time: 1919 },
];
const rows = [
  { id: "a", label: "The Guns of August", eventIds: ["sarajevo"] },
  { id: "b", label: "Paris 1919", eventIds: ["sarajevo", "versailles"] },
];

export function Example() {
  return <DensityTimeline events={events} rows={rows} overlapStars />;
}
```

An event has one `time`, a number read as a year. Negative values are BC and
fractions are allowed. A row lists the ids of its events; an event can belong to
several rows.

Keep `events`, `rows`, `buckets` and `formatTime` stable between renders
(`useMemo`, or constants outside the component), so layout is not recomputed
every time.

## Props

| Prop               | Default      | What it does                                         |
| ------------------ | ------------ | ---------------------------------------------------- |
| `events`           | required     | `{ id, time }[]`                                     |
| `rows`             | required     | `{ id, label, eventIds, color? }[]`                  |
| `buckets`          | see below    | Time columns, as `{ from, to?, size }[]` segments    |
| `formatTime`       | years, BC    | Turns a time into a column label                     |
| `rowOrder`         | automatic    | Row ids, top to bottom                               |
| `overlapStars`     | `false`      | Draws a star on each overlap between rows            |
| `selection`        | none         | `{ rowIds, bucketStart }` to mark as selected        |
| `renderRowLabel`   | row label    | Content of each row's label                          |
| `renderRowPopover` | none         | Popover shown when a row label is hovered or focused |
| `renderEmpty`      | a message    | Shown when there is nothing to draw                  |
| `cellSize`         | `32`         | Row height and column width in pixels                |
| `labelWidth`       | `160`        | Width of the row label column in pixels              |
| `className`        | none         | Added to the root element                            |
| `aria-label`       | `"Timeline"` | Accessible name                                      |

### Events

| Callback           | Receives                                                 |
| ------------------ | -------------------------------------------------------- |
| `onCellClick`      | A circle: row, bucket and event ids                      |
| `onOverlapClick`   | An overlap: both rows and the ids they share             |
| `onHover`          | The target and a screen position to anchor to, or `null` |
| `onRowClick`       | The row id                                               |
| `onBucketClick`    | The bucket and its event ids                             |
| `onRowOrderChange` | Row ids, whenever the automatic order changes            |

### Buckets

By default columns are 500 years wide from 5000 BC, 100 years from year 0, and
10 years from 1700 up to the latest event. Events outside the segments at either
end are collected in "Earlier" and "Later" columns. To use your own:

```tsx
const buckets = [
  { from: 1900, to: 1950, size: 10 },
  { from: 1950, size: 1 }, // no `to`: runs to the latest event
];
```

Each bucket includes its start and excludes its end. Events that fall in a gap
between two segments are not shown.

## Styling

Import the stylesheet, then override any of these with a selector that
includes `.tdm`, such as the root's own `className`:

```css
.my-timeline.tdm {
  --tdm-background: #fbf8f2;
  --tdm-grid: #e2dacb;
  --tdm-ink: #2a2620;
  --tdm-muted: #6b6358;
  --tdm-hover: rgba(42, 38, 32, 0.2);
  --tdm-circle: #6b6358; /* rows without their own color */
  --tdm-star: #000;
  --tdm-font: system-ui, sans-serif;
  --tdm-font-size: 10px;
}
```

The component grows to fit its rows. Put it in a flex column with a set height
to have it scroll inside that space.

## Keyboard

Tab to the grid, move between circles with the arrow keys, press Enter to
activate one and Escape to leave. Row labels and column headers are buttons.

## Development

```sh
pnpm install
pnpm example   # demo page with made-up data
pnpm test
pnpm perf      # layout timing for 10,000 events and 100 rows
pnpm build
```

How it is put together: [docs/architecture.md](docs/architecture.md).

## License

MIT
