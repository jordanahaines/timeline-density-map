// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { DensityTimeline } from "../src";
import { events, row } from "./fixtures";

const list = events({ s: 1700, a: 1700, b: 1700, c: 1710 });
const rows = [row("a", ["s", "a"]), row("b", ["s", "b"]), row("c", ["c"])];
const buckets = [{ from: 1700, to: 1720, size: 10 }];

beforeAll(() => {
  // jsdom has no canvas; drawing is skipped without a context.
  HTMLCanvasElement.prototype.getContext = () => null;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const grid = () => screen.getByRole("application");

describe("DensityTimeline", () => {
  it("renders row labels with the render function and reports clicks", () => {
    const onRowClick = vi.fn();
    const onBucketClick = vi.fn();
    render(
      <DensityTimeline
        events={list}
        rows={rows}
        buckets={buckets}
        renderRowLabel={(r) => <i>cover {r.id}</i>}
        onRowClick={onRowClick}
        onBucketClick={onBucketClick}
      />,
    );
    fireEvent.click(screen.getByText("cover b"));
    expect(onRowClick).toHaveBeenCalledWith("b");
    fireEvent.click(screen.getByText("1700"));
    expect(onBucketClick).toHaveBeenCalledWith(
      expect.objectContaining({ start: 1700 }),
      ["s", "a", "b"],
    );
  });

  it("reports cell and overlap clicks and hover", () => {
    const onCellClick = vi.fn();
    const onOverlapClick = vi.fn();
    const onHover = vi.fn();
    render(
      <DensityTimeline
        events={list}
        rows={rows}
        buckets={buckets}
        onCellClick={onCellClick}
        onOverlapClick={onOverlapClick}
        onHover={onHover}
      />,
    );
    // jsdom puts the grid at 0,0, so client coordinates are grid coordinates.
    fireEvent.click(grid(), { clientX: 16, clientY: 8 });
    expect(onCellClick).toHaveBeenCalledWith(
      expect.objectContaining({ rowId: "a", eventIds: ["s", "a"] }),
    );
    fireEvent.click(grid(), { clientX: 16, clientY: 32 });
    expect(onOverlapClick).toHaveBeenCalledWith(
      expect.objectContaining({ rowIds: ["a", "b"], eventIds: ["s"] }),
    );
    fireEvent.mouseMove(grid(), { clientX: 16, clientY: 8 });
    expect(onHover).toHaveBeenLastCalledWith(
      expect.objectContaining({ kind: "cell" }),
      expect.objectContaining({ x: 16 }),
    );
    fireEvent.mouseLeave(grid());
    expect(onHover).toHaveBeenLastCalledWith(null, null);
  });

  it("moves with arrow keys, announces, and activates with Enter", () => {
    const onCellClick = vi.fn();
    render(
      <DensityTimeline
        events={list}
        rows={rows}
        buckets={buckets}
        onCellClick={onCellClick}
      />,
    );
    fireEvent.keyDown(grid(), { key: "ArrowRight" });
    screen.getByText("Row a, 1700 to 1710, 2 events");
    fireEvent.keyDown(grid(), { key: "ArrowDown" });
    fireEvent.keyDown(grid(), { key: "ArrowDown" });
    screen.getByText("Row c, 1710 to 1720, 1 event");
    fireEvent.keyDown(grid(), { key: "Enter" });
    expect(onCellClick).toHaveBeenCalledWith(
      expect.objectContaining({ rowId: "c" }),
    );
  });

  it("opens and closes the row popover", () => {
    vi.useFakeTimers();
    render(
      <DensityTimeline
        events={list}
        rows={rows}
        buckets={buckets}
        renderRowPopover={(r) => <p>About {r.id}</p>}
      />,
    );
    const label = screen.getByRole("button", { name: "Row a" });
    fireEvent.mouseEnter(label);
    screen.getByText("About a");
    fireEvent.mouseLeave(label);
    act(() => vi.runAllTimers());
    expect(screen.queryByText("About a")).toBeNull();
  });

  it("reports the automatic order once, and not for an explicit one", () => {
    const onRowOrderChange = vi.fn();
    const view = render(
      <DensityTimeline
        events={list}
        rows={rows}
        buckets={buckets}
        onRowOrderChange={onRowOrderChange}
      />,
    );
    view.rerender(
      <DensityTimeline
        events={[...list]}
        rows={[...rows]}
        buckets={buckets}
        onRowOrderChange={onRowOrderChange}
      />,
    );
    expect(onRowOrderChange.mock.calls).toEqual([[["a", "b", "c"]]]);
    view.rerender(
      <DensityTimeline
        events={list}
        rows={rows}
        buckets={buckets}
        rowOrder={["c"]}
        onRowOrderChange={onRowOrderChange}
      />,
    );
    expect(onRowOrderChange).toHaveBeenCalledTimes(1);
    expect(screen.getAllByRole("button", { name: /Row/ })[0]!.ariaLabel).toBe(
      "Row c",
    );
  });

  it("draws with a controlled selection", () => {
    const calls: number[] = [];
    const context = new Proxy(
      {},
      {
        get: (target: Record<string, unknown>, key: string) =>
          key in target ? target[key] : () => {},
        set: (target, key: string, value) => {
          if (key === "lineWidth") calls.push(value as number);
          target[key] = value;
          return true;
        },
      },
    );
    HTMLCanvasElement.prototype.getContext = (() => context) as never;
    render(
      <DensityTimeline
        events={list}
        rows={rows}
        buckets={buckets}
        selection={{ rowIds: ["a", "b"], bucketStart: 1700 }}
      />,
    );
    expect(calls.filter((width) => width === 2.5).length).toBeGreaterThan(1);
    HTMLCanvasElement.prototype.getContext = () => null;
  });

  it("shows a replaceable empty state", () => {
    const view = render(<DensityTimeline events={[]} rows={rows} />);
    screen.getByText("No events to show");
    view.rerender(
      <DensityTimeline
        events={list}
        rows={[]}
        renderEmpty={() => "Nothing yet"}
      />,
    );
    screen.getByText("Nothing yet");
  });
});
