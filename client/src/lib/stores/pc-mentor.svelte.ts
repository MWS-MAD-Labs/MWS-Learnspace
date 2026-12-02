import { fetchPcMonthly, fetchPcPeriod, fetchPcStudents, savePcMonthly, savePcPeriod } from "#lib/api/pc-mentor-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { PeriodKind } from "#lib/constants/class-report.ts";
import { PcMentorText } from "#lib/constants/copy.ts";
import type { PcMonthly, PcPeriod, PcStudentItem, PcStudents } from "#lib/validation/pc-mentor.ts";
import { toast } from "./toast.svelte.ts";

export const PERIOD_TEXT_FIELDS = ["accomplishments", "areas_of_growth", "classroom_support", "parental_support", "closing"] as const;
export type PeriodTextField = (typeof PERIOD_TEXT_FIELDS)[number];
type PeriodTexts = Record<PeriodTextField, string>;

// The rooms of a mentor and the students placed in them.
export class PcStudentsState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  rooms = $state<PcStudents["rooms"]>([]);

  async load() {
    this.status = LoadStatus.LOADING;
    const result = await fetchPcStudents();
    if (result.status === LoadStatus.OK) this.rooms = result.data.rooms;
    this.status = result.status;
  }

  student(id: string): PcStudentItem | null {
    return this.rooms.flatMap((room) => room.students).find((student) => student.id === id) ?? null;
  }
}

// The Passion part of one report of one student, as it is read and what is being typed for each subject.
export class PcReportState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  monthly = $state<PcMonthly | null>(null);
  period = $state<PcPeriod | null>(null);
  highlights = $state<Record<string, string>>({});
  levels = $state<Record<string, Record<string, number>>>({});
  texts = $state<Record<string, PeriodTexts>>({});
  savingId = $state<string | null>(null);

  constructor(
    readonly studentId: string,
    readonly kind: "MONTHLY" | PeriodKind,
    readonly key: string,
  ) {}

  get canWrite() {
    return (this.monthly ?? this.period)?.can_write ?? false;
  }

  async load() {
    this.status = LoadStatus.LOADING;
    if (this.kind === "MONTHLY") {
      const result = await fetchPcMonthly(this.studentId, this.key);
      if (result.status === LoadStatus.OK) this.applyMonthly(result.data);
      this.status = result.status;
    } else {
      const result = await fetchPcPeriod(this.studentId, this.kind, this.key);
      if (result.status === LoadStatus.OK) this.applyPeriod(result.data);
      this.status = result.status;
    }
  }

  private applyMonthly(data: PcMonthly) {
    this.monthly = data;
    this.highlights = Object.fromEntries(data.subjects.map((item) => [item.subject.id, item.highlight]));
    this.levels = Object.fromEntries(data.subjects.map((item) => [item.subject.id, { ...item.levels }]));
  }

  private applyPeriod(data: PcPeriod) {
    this.period = data;
    this.texts = Object.fromEntries(data.activities.map((item) => [item.subject.id, Object.fromEntries(PERIOD_TEXT_FIELDS.map((field) => [field, item[field]])) as PeriodTexts]));
  }

  // Save is for what changed, and for a report that can still be written.
  changed(subjectId: string): boolean {
    if (!this.canWrite) return false;
    const saved = this.monthly?.subjects.find((item) => item.subject.id === subjectId);
    if (saved) return this.highlights[subjectId] !== saved.highlight || JSON.stringify(sorted(this.levels[subjectId] ?? {})) !== JSON.stringify(sorted(saved.levels));
    const activity = this.period?.activities.find((item) => item.subject.id === subjectId);
    return activity !== undefined && PERIOD_TEXT_FIELDS.some((field) => this.texts[subjectId]?.[field] !== activity[field]);
  }

  // A photo was added or taken away: only the photos are read from the answer, what is being typed stays.
  applyPhotos(data: PcPeriod) {
    if (!this.period) return;
    this.period = { ...this.period, status: data.status, can_write: data.can_write, activities: this.period.activities.map((item) => ({ ...item, photos: data.activities.find((row) => row.subject.id === item.subject.id)?.photos ?? item.photos })) };
  }

  setLevel(subjectId: string, objectiveId: string, level: number) {
    this.levels[subjectId] = { ...this.levels[subjectId], [objectiveId]: level };
  }

  async save(subjectId: string) {
    if (this.savingId !== null || !this.changed(subjectId)) return;
    this.savingId = subjectId;
    const result = this.monthly
      ? await savePcMonthly(this.studentId, this.monthly.month, subjectId, { expected_version: this.monthly.subjects.find((item) => item.subject.id === subjectId)!.version, highlight: this.highlights[subjectId] ?? "", levels: this.levels[subjectId] ?? {} })
      : await savePcPeriod(this.studentId, this.kind as PeriodKind, this.period!.semester.id, subjectId, { expected_version: this.period!.activities.find((item) => item.subject.id === subjectId)!.version, ...this.texts[subjectId]! });
    this.savingId = null;
    if (result.status === LoadStatus.OK) {
      // Only the part just saved is read again: what is typed for the others stays.
      const kept = { highlights: { ...this.highlights }, levels: { ...this.levels }, texts: { ...this.texts } };
      if ("month" in result.data) this.applyMonthly(result.data);
      else this.applyPeriod(result.data);
      for (const id of Object.keys(kept.highlights)) if (id !== subjectId) this.highlights[id] = kept.highlights[id]!;
      for (const id of Object.keys(kept.levels)) if (id !== subjectId) this.levels[id] = kept.levels[id]!;
      for (const id of Object.keys(kept.texts)) if (id !== subjectId) this.texts[id] = kept.texts[id]!;
      toast.success(PcMentorText.SAVED);
    } else if (result.status === LoadStatus.CONFLICT) {
      toast.error(PcMentorText.CONFLICT);
      await this.load();
    } else if (result.status === LoadStatus.INVALID) toast.error(result.message);
  }
}

const sorted = (levels: Record<string, number>) => Object.entries(levels).sort(([a], [b]) => a.localeCompare(b));
