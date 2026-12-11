import { MonthlyPageText, PROGRESS_LABEL, ReportProgress } from "#lib/constants/class-report.ts";
import { classMonthlyReportStudentRoute } from "#lib/constants/routes.ts";
import { BadgeTone } from "#lib/constants/ui.ts";
import { MONTH_NAMES, notReadyRows } from "#lib/utils/class-report.ts";
import type { PhotoTodo } from "#lib/utils/photos-todo.ts";
import type { SubjectCardData } from "#lib/utils/subject-cards.ts";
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

// One cell of the table of the class: a dot and a word, the dot telling how far it is.
export const PROGRESS_DOT: Record<ReportProgress, string> = { [ReportProgress.DONE]: "done", [ReportProgress.PARTIAL]: "started", [ReportProgress.EMPTY]: "empty" };
export const progressCell = (state: ReportProgress | undefined) => ({ dot: PROGRESS_DOT[state ?? ReportProgress.EMPTY], label: PROGRESS_LABEL[state ?? ReportProgress.EMPTY] });

// A row of the subjects table: the way in, who writes it, how many students are done, and one status.
export type SubjectRow = { id: string; name: string; href: string; teachers: string[]; done: string; status: { label: MonthlyPageText; tone: BadgeTone } };

export function subjectRows(cards: readonly SubjectCardData[], homeroomLabel: string): SubjectRow[] {
  return cards.map((card) => {
    const { done, partial, total, openStudentId } = card.progress;
    const status =
      total > 0 && done === total
        ? { label: MonthlyPageText.STATUS_DONE, tone: BadgeTone.SUCCESS }
        : done + partial > 0
          ? { label: MonthlyPageText.STATUS_WRITING, tone: BadgeTone.WARNING }
          : { label: MonthlyPageText.STATUS_NOT_STARTED, tone: BadgeTone.NEUTRAL };
    return {
      id: card.id,
      name: card.name,
      href: card.narrativeHref ?? (openStudentId ? card.hrefOf(openStudentId) : "#"),
      teachers: card.homeroom_held ? [homeroomLabel] : card.writers.map((writer) => writer.name),
      done: `${done} ${MonthlyPageText.OF} ${total}`,
      status,
    };
  });
}

// The students still without a photo, each with what is missing, and how many have every photo.
export function photoStudents(rows: readonly PhotoTodo[], classId: string, month: string) {
  const missing = new Map<string, { id: string; name: string; kinds: string[]; href: string }>();
  for (const row of rows) {
    for (const student of row.missing) {
      const entry = missing.get(student.id) ?? { id: student.id, name: student.name, kinds: [], href: classMonthlyReportStudentRoute(classId, student.id, month) };
      entry.kinds.push(row.label);
      missing.set(student.id, entry);
    }
  }
  const total = rows[0]?.total ?? 0;
  return { students: [...missing.values()], have: total - missing.size, total };
}
