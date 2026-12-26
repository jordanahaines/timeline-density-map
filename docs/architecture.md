# Architecture

`DensityTimeline` is layout, then drawing, then a thin React layer.

- `src/layout/` is pure: no DOM. `buildScene` turns events, rows and options
  into columns of circles and links.
  - `buckets.ts` time columns; `cells.ts` events per row and column.
  - `order.ts` row order: a maximum-weight path, where a pair's weight is the
    number of columns it overlaps in, then the events it shares. Exact up to 10
    rows; greedy plus segment reversal beyond.
  - `geometry.ts` circle size and stacking. Adjacent rows sharing events form a
    run, centred on the band of those rows, so it never leaves them.
- `src/render/` draws the visible part of the grid on one canvas and hit tests
  it. A renderer swap (for example WebGL) stays inside this folder.
- `src/DensityTimeline.tsx` holds headers, row labels, popover, pointer and
  keyboard handling as HTML.

The canvas is sized to the viewport and sticks inside a grid as large as the
whole timeline, so scrolling redraws rather than allocating a huge canvas.

Inputs are compared by reference: memoise `events`, `rows`, `buckets` and
`formatTime` if the parent re-renders often.

Known limit: two large circles that both link to a tiny one between them can
touch although they share nothing.
