const MIN_RADIUS = 6;

/**
 * A single event gets a clearly visible circle and the busiest square fills its
 * column. Between them the radius grows with the square root of the extra
 * events.
 */
export function radius(
  count: number,
  maxCount: number,
  cellSize: number,
): number {
  const largest = cellSize / 2 - 1;
  if (maxCount <= 1) return largest;
  const smallest = Math.min(MIN_RADIUS, largest);
  return (
    smallest + (largest - smallest) * Math.sqrt((count - 1) / (maxCount - 1))
  );
}

/**
 * Distance between the centres of two circles that share events. Always less
 * than the sum of the radii, and shorter the larger the shared fraction.
 */
export function linkedDistance(
  r1: number,
  r2: number,
  sharedFraction: number,
): number {
  return r1 + r2 - (0.3 + 0.9 * sharedFraction) * Math.min(r1, r2);
}

/**
 * Vertical centres for a run of linked circles, centred on the band of rows
 * starting at `firstRow`. The run is never taller than its band.
 */
export function stackRun(
  radii: number[],
  sharedFractions: number[],
  firstRow: number,
  cellSize: number,
): number[] {
  const offsets = [0];
  for (let i = 1; i < radii.length; i++) {
    offsets.push(
      offsets[i - 1]! +
        linkedDistance(radii[i - 1]!, radii[i]!, sharedFractions[i - 1]!),
    );
  }
  const top = Math.min(...offsets.map((y, i) => y - radii[i]!));
  const bottom = Math.max(...offsets.map((y, i) => y + radii[i]!));
  const bandCentre = (firstRow + radii.length / 2) * cellSize;
  return offsets.map((y) => y + bandCentre - (top + bottom) / 2);
}
