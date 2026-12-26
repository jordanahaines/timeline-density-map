# timeline-density-map

A React timeline that shows where events cluster and which rows share them.
Each row and time bucket gets one circle sized by its event count. Neighbouring
rows that share events overlap.

```tsx
import { DensityTimeline } from "timeline-density-map";
import "timeline-density-map/styles.css";

<DensityTimeline
  events={[{ id: "1", time: 1914 }]}
  rows={[{ id: "a", label: "Row A", eventIds: ["1"] }]}
/>;
```

## Development

`pnpm install`, then `pnpm example`, `pnpm test`, `pnpm perf`, `pnpm build`.

Not yet published to npm. See [docs/architecture.md](docs/architecture.md).

## License

MIT
