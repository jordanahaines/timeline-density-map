import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import { formatYear } from "./layout/buckets";
import { buildScene, sharedIds, type Circle, type Scene } from "./layout/scene";
import { draw, highlightFor, type Marked, type Theme } from "./render/draw";
import { hitTest, type Hit } from "./render/hit-test";
import type {
  Bucket,
  BucketSegment,
  CellTarget,
  OverlapTarget,
  Selection,
  Target,
  TimelineEvent,
  TimelineRow,
} from "./types";

export type DensityTimelineProps = {
  events: TimelineEvent[];
  rows: TimelineRow[];
  buckets?: BucketSegment[];
  formatTime?: (time: number) => string;
  rowOrder?: string[];
  selection?: Selection | null;
  renderRowLabel?: (row: TimelineRow) => ReactNode;
  renderRowPopover?: (row: TimelineRow) => ReactNode;
  renderEmpty?: () => ReactNode;
  /** Mark where two rows' circles share events with a star. Off by default. */
  overlapStars?: boolean;
  /** Row height and column width in pixels. */
  cellSize?: number;
  /** Width of the row label column in pixels. */
  labelWidth?: number;
  className?: string;
  "aria-label"?: string;
  onCellClick?: (target: CellTarget) => void;
  onOverlapClick?: (target: OverlapTarget) => void;
  onHover?: (
    target: Target | null,
    anchor: { x: number; y: number } | null,
  ) => void;
  onRowClick?: (rowId: string) => void;
  onBucketClick?: (bucket: Bucket, eventIds: string[]) => void;
  onRowOrderChange?: (rowIds: string[]) => void;
};

const POPOVER_CLOSE_MS = 120;
/** Rough glyph width, used to decide whether header labels need slanting. */
const CHAR_WIDTH = 5.6;
const SLANT = (22.5 * Math.PI) / 180;

function targetFor(scene: Scene, hit: Hit | null): Target | null {
  const [first, second] = hit?.circles ?? [];
  if (!hit || !first) return null;
  const column = scene.columns[hit.col]!;
  const base = { bucket: column.bucket, bucketEventIds: column.eventIds };
  if (!second) {
    return {
      ...base,
      kind: "cell",
      rowId: scene.rows[first.row]!.id,
      eventIds: first.eventIds,
    };
  }
  return {
    ...base,
    kind: "overlap",
    rowIds: [scene.rows[first.row]!.id, scene.rows[second.row]!.id],
    eventIds: sharedIds(first.eventIds, second.eventIds),
  };
}

function hitKey(hit: Hit | null): string {
  if (!hit) return "";
  return `${hit.col}:${hit.row}:${hit.circles.map((c) => c.row).join()}`;
}

/** The closest circle from `from` in the direction of an arrow key. */
function neighbour(scene: Scene, from: Circle, key: string): Circle {
  const step = key === "ArrowLeft" || key === "ArrowUp" ? -1 : 1;
  if (key === "ArrowLeft" || key === "ArrowRight") {
    for (let c = from.col + step; scene.columns[c]; c += step) {
      const found = scene.columns[c]!.circles.get(from.row);
      if (found) return found;
    }
    return from;
  }
  for (let r = from.row + step; r >= 0 && r < scene.rows.length; r += step) {
    for (let d = 0; d < scene.columns.length; d++) {
      const found =
        scene.columns[from.col - d]?.circles.get(r) ??
        scene.columns[from.col + d]?.circles.get(r);
      if (found) return found;
    }
  }
  return from;
}

function firstCircle(scene: Scene): Circle | undefined {
  for (let row = 0; row < scene.rows.length; row++) {
    for (const column of scene.columns) {
      const circle = column.circles.get(row);
      if (circle) return circle;
    }
  }
  return undefined;
}

function readTheme(element: Element): Theme {
  const style = getComputedStyle(element);
  const read = (name: string, fallback: string) =>
    style.getPropertyValue(name).trim() || fallback;
  return {
    grid: read("--tdm-grid", "#e2dacb"),
    ink: read("--tdm-ink", "#2a2620"),
    hover: read("--tdm-hover", "rgba(42, 38, 32, 0.2)"),
    circle: read("--tdm-circle", "#6b6358"),
    star: read("--tdm-star", "#000"),
  };
}

export function DensityTimeline({
  events,
  rows,
  buckets,
  formatTime = formatYear,
  rowOrder,
  selection,
  renderRowLabel,
  renderRowPopover,
  renderEmpty,
  overlapStars = false,
  cellSize = 32,
  labelWidth = 160,
  className,
  "aria-label": ariaLabel = "Timeline",
  onCellClick,
  onOverlapClick,
  onHover,
  onRowClick,
  onBucketClick,
  onRowOrderChange,
}: DensityTimelineProps) {
  const scene = useMemo(
    () =>
      buildScene({
        events,
        rows,
        buckets,
        formatTime,
        rowOrder,
        cellSize,
      }),
    [events, rows, buckets, formatTime, rowOrder, cellSize],
  );
  const empty = !scene.columns.some((column) => column.circles.size > 0);

  const longestLabel = Math.max(
    0,
    ...scene.columns.map((column) => column.bucket.label.length),
  );
  const rotated = longestLabel * CHAR_WIDTH > cellSize - 2;
  const labelLength = longestLabel * CHAR_WIDTH;
  const headerHeight = rotated
    ? Math.ceil(labelLength * Math.sin(SLANT)) + 18
    : 24;
  // Room for the last slanted label, which runs past its column.
  const overhang = rotated
    ? Math.max(0, Math.ceil(labelLength * Math.cos(SLANT) - cellSize / 2))
    : 0;

  const root = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const popoverBox = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hoverKey = useRef("");

  const [hit, setHit] = useState<Hit | null>(null);
  const [focused, setFocused] = useState<Circle | null>(null);
  const [popover, setPopover] = useState<{
    id: string;
    label: HTMLElement;
    top: number;
  } | null>(null);

  // Positions stay valid across re-renders until the rows or buckets change.
  const orderKey = JSON.stringify(scene.rows.map((row) => row.id));
  const layoutKey = `${orderKey}|${cellSize}|${scene.columns
    .map((column) => column.bucket.start)
    .join()}`;
  const [lastLayout, setLastLayout] = useState(layoutKey);
  if (lastLayout !== layoutKey) {
    setLastLayout(layoutKey);
    setHit(null);
    setFocused(null);
    setPopover(null);
  }
  useEffect(() => {
    hoverKey.current = "";
  }, [layoutKey]);

  const highlight = useMemo(() => {
    if (!hit) return null;
    const circles = hit.circles.flatMap(
      (c) => scene.columns[c.col]?.circles.get(c.row) ?? [],
    );
    return highlightFor(scene, { ...hit, circles });
  }, [scene, hit]);
  const focusedCircle = focused
    ? scene.columns[focused.col]?.circles.get(focused.row)
    : undefined;

  const selected = useMemo((): Marked | null => {
    if (!selection) return null;
    const col = scene.columns.findIndex(
      (column) => column.bucket.start === selection.bucketStart,
    );
    if (col < 0) return null;
    const marked = scene.rows.flatMap((row, i) =>
      selection.rowIds.includes(row.id) ? [i] : [],
    );
    return { col, rows: marked };
  }, [scene, selection]);

  const paint = useCallback(() => {
    const element = canvas.current;
    const scroll = scroller.current;
    if (!element || !scroll) return;
    // Size the canvas to the viewport, not to the whole grid.
    const width = Math.min(
      scene.width + 1,
      scroll.clientWidth ? scroll.clientWidth - labelWidth : scene.width + 1,
    );
    const height = Math.min(
      scene.height,
      scroll.clientHeight ? scroll.clientHeight - headerHeight : scene.height,
    );
    if (width <= 0 || height <= 0) return;
    const ratio = window.devicePixelRatio || 1;
    const pixelWidth = Math.round(width * ratio);
    const pixelHeight = Math.round(height * ratio);
    if (element.width !== pixelWidth) element.width = pixelWidth;
    if (element.height !== pixelHeight) element.height = pixelHeight;
    element.style.width = `${width}px`;
    element.style.height = `${height}px`;
    const ctx = element.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    draw(ctx, scene, {
      theme: readTheme(element),
      left: scroll.scrollLeft,
      top: scroll.scrollTop,
      width,
      height,
      highlight,
      selected,
      overlapStars,
    });
  }, [scene, highlight, selected, overlapStars, labelWidth, headerHeight]);

  useLayoutEffect(paint);

  useEffect(() => {
    const scroll = scroller.current;
    if (!scroll || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(paint);
    observer.observe(scroll);
    return () => observer.disconnect();
  }, [paint, empty]);

  // Open at the first column that has something in it.
  const scrolled = useRef(false);
  useLayoutEffect(() => {
    if (empty) scrolled.current = false;
    if (scrolled.current || empty || !scroller.current) return;
    scrolled.current = true;
    const first = scene.columns.findIndex((column) => column.circles.size > 0);
    scroller.current.scrollLeft = first * cellSize;
    paint();
  }, [scene, empty, cellSize, paint]);

  // Lift a popover that would run off the bottom of the window.
  useLayoutEffect(() => {
    const box = popoverBox.current;
    if (!box || !popover) return;
    box.style.top = `${popover.top}px`;
    const { top, bottom } = box.getBoundingClientRect();
    const over = Math.min(bottom + 8 - window.innerHeight, top - 8);
    if (over > 0) box.style.top = `${popover.top - over}px`;
  });

  const reportOrder = useRef(onRowOrderChange);
  useEffect(() => {
    reportOrder.current = onRowOrderChange;
  });
  const manualOrder = rowOrder !== undefined;
  useEffect(() => {
    if (!manualOrder) reportOrder.current?.(JSON.parse(orderKey));
  }, [orderKey, manualOrder]);

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  function anchorFor(circle: Circle) {
    const rect = body.current!.getBoundingClientRect();
    return { x: rect.left + circle.x, y: rect.top + circle.y - circle.r };
  }

  function hover(next: Hit | null) {
    const key = hitKey(next);
    if (key === hoverKey.current) return;
    hoverKey.current = key;
    setHit(next);
    const circle = next?.circles[0];
    onHover?.(targetFor(scene, next), circle ? anchorFor(circle) : null);
  }

  function hitFrom(event: MouseEvent) {
    const rect = body.current!.getBoundingClientRect();
    return hitTest(scene, event.clientX - rect.left, event.clientY - rect.top);
  }

  function activate(target: Target | null) {
    if (target?.kind === "cell") onCellClick?.(target);
    if (target?.kind === "overlap") onOverlapClick?.(target);
  }

  function focusCircle(circle: Circle) {
    setFocused(circle);
    const scroll = scroller.current!;
    const left = circle.col * cellSize;
    const top = circle.row * cellSize;
    const visibleWidth = scroll.clientWidth - labelWidth;
    const visibleHeight = scroll.clientHeight - headerHeight;
    if (left < scroll.scrollLeft) scroll.scrollLeft = left;
    else if (left + cellSize > scroll.scrollLeft + visibleWidth) {
      scroll.scrollLeft = left + cellSize - visibleWidth;
    }
    if (top < scroll.scrollTop) scroll.scrollTop = top;
    else if (top + cellSize > scroll.scrollTop + visibleHeight) {
      scroll.scrollTop = top + cellSize - visibleHeight;
    }
    hover({ col: circle.col, row: circle.row, circles: [circle] });
  }

  function handleKey(event: KeyboardEvent) {
    if (event.key.startsWith("Arrow")) {
      event.preventDefault();
      const next = focusedCircle
        ? neighbour(scene, focusedCircle, event.key)
        : firstCircle(scene);
      if (next) focusCircle(next);
    } else if ((event.key === "Enter" || event.key === " ") && focusedCircle) {
      event.preventDefault();
      activate(
        targetFor(scene, {
          col: focusedCircle.col,
          row: focusedCircle.row,
          circles: [focusedCircle],
        }),
      );
    } else if (event.key === "Escape") {
      setFocused(null);
      hover(null);
    }
  }

  function offsetInRoot(label: HTMLElement) {
    return (
      label.getBoundingClientRect().top -
      root.current!.getBoundingClientRect().top
    );
  }

  function openPopover(id: string, label: HTMLElement) {
    if (!renderRowPopover) return;
    clearTimeout(closeTimer.current);
    setPopover({ id, label, top: offsetInRoot(label) });
  }

  function handleScroll() {
    // The popover follows its label: keyboard focus itself can scroll.
    if (popover) {
      setPopover({ ...popover, top: offsetInRoot(popover.label) });
    }
    // The pointer is now over a different square than the highlighted one.
    if (!focused) hover(null);
    paint();
  }

  function closePopover() {
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setPopover(null), POPOVER_CLOSE_MS);
  }

  if (empty) {
    return (
      <div className={className ? `tdm ${className}` : "tdm"}>
        {renderEmpty ? (
          renderEmpty()
        ) : (
          <div className="tdm-empty">No events to show</div>
        )}
      </div>
    );
  }

  const popoverRow = scene.rows.find((row) => row.id === popover?.id);
  let announcement = "";
  if (focusedCircle) {
    const { bucket } = scene.columns[focusedCircle.col]!;
    const count = focusedCircle.eventIds.length;
    let range = `${formatTime(bucket.start)} to ${formatTime(bucket.end)}`;
    if (bucket.start === -Infinity) range = `before ${formatTime(bucket.end)}`;
    if (bucket.end === Infinity)
      range = `${formatTime(bucket.start)} and later`;
    announcement = `${scene.rows[focusedCircle.row]!.label}, ${range}, ${count} ${
      count === 1 ? "event" : "events"
    }`;
  }
  const columnsStyle: CSSProperties = {
    gridTemplateColumns: `${labelWidth}px ${scene.width + 1 + overhang}px`,
    gridTemplateRows: `${headerHeight}px ${scene.height}px`,
  };

  return (
    <div
      ref={root}
      className={className ? `tdm ${className}` : "tdm"}
      role="group"
      aria-label={ariaLabel}
    >
      <div ref={scroller} className="tdm-scroll" onScroll={handleScroll}>
        <div className="tdm-content" style={columnsStyle}>
          <div className="tdm-corner" />
          <div className="tdm-header" data-rotated={rotated || undefined}>
            {scene.columns.map(({ bucket, eventIds }) => (
              <button
                key={bucket.start}
                type="button"
                style={{ width: cellSize }}
                title={bucket.label}
                onClick={() => onBucketClick?.(bucket, eventIds)}
              >
                <span>{bucket.label}</span>
              </button>
            ))}
          </div>
          <div className="tdm-labels">
            {scene.rows.map((row, i) => (
              <button
                key={row.id}
                type="button"
                className="tdm-label"
                style={{ height: cellSize }}
                aria-label={row.label}
                aria-describedby={
                  popover?.id === row.id ? "tdm-popover" : undefined
                }
                data-active={highlight?.rows.has(i) || undefined}
                onClick={() => onRowClick?.(row.id)}
                onMouseEnter={(e) => openPopover(row.id, e.currentTarget)}
                onMouseLeave={closePopover}
                onFocus={(e) => openPopover(row.id, e.currentTarget)}
                onBlur={closePopover}
                onKeyDown={(e) => e.key === "Escape" && setPopover(null)}
              >
                {renderRowLabel ? renderRowLabel(row) : row.label}
              </button>
            ))}
          </div>
          <div
            ref={body}
            className="tdm-body"
            tabIndex={0}
            role="application"
            aria-label={`${ariaLabel}: use arrow keys to move between circles`}
            onKeyDown={handleKey}
            onBlur={() => {
              setFocused(null);
              hover(null);
            }}
            onMouseMove={(e) => hover(hitFrom(e))}
            onMouseLeave={() => hover(null)}
            onClick={(e) => activate(targetFor(scene, hitFrom(e)))}
          >
            <canvas
              ref={canvas}
              className="tdm-canvas"
              style={{ top: headerHeight, left: labelWidth }}
              aria-hidden="true"
            />
          </div>
        </div>
      </div>
      {popoverRow && popover && renderRowPopover && (
        <div
          ref={popoverBox}
          id="tdm-popover"
          role="tooltip"
          className="tdm-popover"
          style={{ top: popover.top, left: labelWidth }}
          onMouseEnter={() => clearTimeout(closeTimer.current)}
          onMouseLeave={closePopover}
        >
          {renderRowPopover(popoverRow)}
        </div>
      )}
      <div className="tdm-sr" aria-live="polite">
        {announcement}
      </div>
    </div>
  );
}
