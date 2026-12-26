import type { TimelineEvent, TimelineRow } from "../src/types";

export const events = (times: Record<string, number>): TimelineEvent[] =>
  Object.entries(times).map(([id, time]) => ({ id, time }));

export const row = (id: string, eventIds: string[]): TimelineRow => ({
  id,
  label: `Row ${id}`,
  eventIds,
});
