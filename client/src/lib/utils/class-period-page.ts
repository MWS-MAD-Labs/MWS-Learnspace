import { NarrativeStatus } from "#lib/constants/class-narrative.ts";
import { MidPhotoSection, MonthlyPageText } from "#lib/constants/class-report.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import type { MidOverview } from "#lib/validation/mid-report.ts";
import type { NarrativeSection } from "#lib/utils/class-narrative-sections.ts";

type PeriodEvent = { id: string; title: string };

export const periodNarrativeCell = (status: NarrativeStatus | null | undefined) => {
  if (status === NarrativeStatus.APPROVED) return { dot: "done", label: MonthlyPageText.NARRATIVE_APPROVED };
  if (status === NarrativeStatus.EDITOR_REVIEW) return { dot: "started", label: MonthlyPageText.NARRATIVE_REVIEW };
  if (status === NarrativeStatus.REVISION_REQUESTED) return { dot: "missing", label: MonthlyPageText.NARRATIVE_REVISION };
  if (status === NarrativeStatus.DRAFT) return { dot: "started", label: MonthlyPageText.NARRATIVE_WRITING };
  return { dot: "empty", label: MonthlyPageText.NARRATIVE_NOT_STARTED };
};

export const periodFormalCell = (present: boolean) => ({ dot: present ? "done" : "missing", label: present ? "Done" : "Missing" });
export const periodSignatureCell = periodFormalCell;

export function periodGalleryCount(row: MidOverview["students"][number], events: readonly PeriodEvent[]) {
  void events;
  return Object.values(row.photos.gallery).reduce((sum, count) => sum + count, 0);
}

export function periodGalleryCell(row: MidOverview["students"][number], events: readonly PeriodEvent[]) {
  const count = periodGalleryCount(row, events);
  return { dot: count > 0 ? "done" : "missing", label: `${count}/${LIMITS.MID_GALLERY_PHOTOS_MAX}` };
}

export function periodStudentStatus(row: MidOverview["students"][number], narrativeStatus: NarrativeStatus | null | undefined, events: readonly PeriodEvent[]) {
  const eventsReady = events.every((event) => (row.photos.gallery[event.id] ?? 0) > 0);
  return narrativeStatus === NarrativeStatus.APPROVED && row.photos.formal && row.photos.signature && eventsReady
    ? { label: MonthlyPageText.STATUS_COMPLETED, dot: "done" }
    : { label: MonthlyPageText.STATUS_NOT_COMPLETED, dot: "missing" };
}

export function periodSendNowAction(canSend: boolean, overview: MidOverview, events: readonly PeriodEvent[], run: () => void, loading: boolean) {
  if (!canSend) return null;
  const missing = overview.students.filter((student) => !student.photos.formal || !student.photos.signature || events.some((event) => (student.photos.gallery[event.id] ?? 0) === 0)).length;
  return { run, loading, disabled: missing > 0, title: missing > 0 ? "Add all formal, signature and Excellence photos first." : undefined };
}

export function periodStudentSections(student: { pillars: readonly { activities: readonly { subject: { id: string; name: string } }[] }[]; events: readonly { id: string; title: string }[] }): NarrativeSection[] {
  return [
    { key: MidPhotoSection.FORMAL, label: "Formal Photo", own: false, done: false, started: false, writer: "" },
    { key: MidPhotoSection.SIGNATURE, label: "Signature", own: false, done: false, started: false, writer: "" },
    { key: "mid-health", label: "Health", own: false, done: false, started: false, writer: "" },
    { key: "mid-mtss", label: "MTSS", own: false, done: false, started: false, writer: "" },
    ...student.pillars.flatMap((group) => group.activities.map((activity) => ({ key: `mid-activity-${activity.subject.id}`, label: activity.subject.name, own: false, done: false, started: true, writer: "", group: "Subjects" }))),
    ...student.events.map((event) => ({ key: `mid-event-${event.id}`, label: event.title, own: false, done: false, started: true, writer: "", group: "Excellence" })),
    { key: "report-trail", label: "Trail", own: false, done: false, started: false, writer: "" },
  ];
}
