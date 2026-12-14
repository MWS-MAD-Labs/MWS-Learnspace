import { NarrativeStatus } from "#lib/constants/class-narrative.ts";
import { MonthlyPageText } from "#lib/constants/class-report.ts";
import { MONTH_NAMES, notReadyRows } from "#lib/utils/class-report.ts";
import type { ClassReport, ReportOverview } from "#lib/validation/class-report.ts";

// How many students the table of the class shows before All Students opens the rest.
export const STUDENTS_SHOWN = 8;

const dateText = (date: string) => `${Number(date.slice(8, 10))} ${MONTH_NAMES[Number(date.slice(5, 7)) - 1]!.slice(0, 3)}`;

// The line beside the status: "18 of 22 students done · Sends on 31 Dec", or "Sent 2 Dec" once sent.
export function monthMeta(overview: ReportOverview, delivery: ClassReport["delivery"]): string {
  const total = overview.students.length;
  const done = `${total - notReadyRows(overview).length} ${MonthlyPageText.OF} ${total} ${MonthlyPageText.STUDENTS_DONE}`;
  const when = delivery?.sent_at ? `${MonthlyPageText.SENT_ON} ${dateText(delivery.sent_at.slice(0, 10))}` : delivery?.send_on ? `${MonthlyPageText.SENDS_ON} ${dateText(delivery.send_on)}` : null;
  return when ? `${done} · ${when}` : done;
}

// Where the arrows of the month may go: within the school year, and never past this month.
export function monthSteps(month: string, months: readonly string[], current: string) {
  const last = [current, ...months.filter((row) => row <= current)].sort().at(-1)!;
  return { canPrevious: months.length === 0 || months[0]! < month, canNext: month < last };
}

// Where the narrative of the class stands, the same for every student: a dot and a word.
const NARRATIVE_CELL: Record<NarrativeStatus, { dot: string; label: string }> = {
  [NarrativeStatus.APPROVED]: { dot: "done", label: MonthlyPageText.NARRATIVE_APPROVED },
  [NarrativeStatus.EDITOR_REVIEW]: { dot: "started", label: MonthlyPageText.NARRATIVE_REVIEW },
  [NarrativeStatus.REVISION_REQUESTED]: { dot: "missing", label: MonthlyPageText.NARRATIVE_REVISION },
  [NarrativeStatus.DRAFT]: { dot: "started", label: MonthlyPageText.NARRATIVE_WRITING },
};
export const narrativeCell = (status: NarrativeStatus | null | undefined) => (status ? NARRATIVE_CELL[status] : { dot: "empty", label: MonthlyPageText.NARRATIVE_NOT_STARTED });

// The highlight photos of a student: none is marked, as every student needs one before the report goes.
export const photoCell = (count: number) =>
  count === 0 ? { dot: "missing", label: MonthlyPageText.NO_PHOTO } : { dot: "done", label: `${count} ${count === 1 ? MonthlyPageText.PHOTO : MonthlyPageText.PHOTOS_COUNT}` };

// Send Now for the one who may send: it waits until every student has a highlight photo, as the server does.
export function sendNowAction(canSend: boolean, overview: ReportOverview, run: () => void, loading: boolean) {
  if (!canSend) return null;
  const missing = overview.students.filter((student) => student.photos === 0).length;
  return { run, loading, disabled: missing > 0, title: missing > 0 ? MonthlyPageText.PHOTOS_FIRST : undefined };
}

