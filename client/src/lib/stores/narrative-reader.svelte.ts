import { fetchClasses } from "#lib/api/academic-api.ts";
import { fetchReportTracker } from "#lib/api/class-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import type { NarrativeKind } from "#lib/constants/class-narrative.ts";
import { reviewQueue } from "#lib/utils/narrative-reader.ts";
import type { SchoolClass } from "#lib/validation/academic.ts";
import type { ReportTrackerItem } from "#lib/validation/class-report.ts";

// What the reader of a narrative needs besides the narrative: the class for the header, and the classes still waiting for the person, for the arrows between them.
export class NarrativeReaderState {
  klass = $state<SchoolClass | null>(null);
  items = $state.raw<ReportTrackerItem[]>([]);

  constructor(
    readonly classId: string,
    readonly kind: NarrativeKind,
    readonly month: string,
  ) {}

  readonly queue = $derived.by(() => reviewQueue(this.items, this.kind, this.classId));

  async load() {
    const [classes, tracker] = await Promise.all([fetchClasses(), fetchReportTracker(this.month)]);
    if (classes.status === LoadStatus.OK) this.klass = classes.data.find((row) => row.id === this.classId) ?? null;
    if (tracker.status === LoadStatus.OK) this.items = tracker.data.items;
  }
}
