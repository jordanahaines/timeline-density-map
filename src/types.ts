export type TimelineEvent = { id: string; time: number };

export type TimelineRow = {
  id: string;
  label: string;
  eventIds: string[];
  /** Any CSS colour a canvas understands. `var()` is not supported. */
  color?: string;
};

/** No `to` means the segment runs to the latest event. */
export type BucketSegment = { from: number; to?: number; size: number };

export type Bucket = { start: number; end: number; label: string };

export type CellTarget = {
  kind: "cell";
  rowId: string;
  bucket: Bucket;
  eventIds: string[];
  bucketEventIds: string[];
};

export type OverlapTarget = {
  kind: "overlap";
  rowIds: [string, string];
  bucket: Bucket;
  eventIds: string[];
  bucketEventIds: string[];
};

export type Target = CellTarget | OverlapTarget;

export type Selection = { rowIds: string[]; bucketStart: number };
