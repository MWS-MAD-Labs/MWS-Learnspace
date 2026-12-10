import { ClassReportDeliveryState, ClassReportStatus, MidReportText, PERIOD_KIND_CONFIG, PeriodKind, ReportsOverviewText } from "#lib/constants/class-report.ts";
import { classMidReportRoute, classMidReportStudentRoute, classMonthlyReportRoute, classMonthlyReportStudentRoute } from "#lib/constants/routes.ts";
import { MONTH_NAMES, notReadyRows } from "#lib/utils/class-report.ts";
import { midNotReadyRows } from "#lib/utils/mid-report.ts";
import type { ClassReport, ReportOverview } from "#lib/validation/class-report.ts";
import type { Semester } from "#lib/validation/academic.ts";
import type { MidOverview, MidReport } from "#lib/validation/mid-report.ts";

// One report that is running for the class, as the card of the Overview tells it: its status, how many students are done, when it goes to the guardians, and who is not done
// with what is missing.
export type ReportsRow = {
  key: string;
  title: string;
  period: string;
  status: ClassReportStatus;
  done: number;
  total: number;
  // "Sends on 2026-12-05", "Sent", or nothing while it has no day.
  delivery: { label: string; date: string | null } | null;
  href: string;
  notDone: { id: string; name: string; missing: string[]; href: string }[];
  // What is still to write, by part: how many students lack it and the first one, for the way in.
  parts: { name: string; count: number; href: string }[];
};

// The parts nobody has written yet, counted, each with the first student who lacks it: one line instead of the same list under every student.
export function missingParts(notDone: ReportsRow["notDone"]): ReportsRow["parts"] {
  const found = new Map<string, { count: number; href: string }>();
  for (const student of notDone) {
    for (const name of student.missing) {
      const part = found.get(name);
      if (part) part.count += 1;
      else found.set(name, { count: 1, href: student.href });
    }
  }
  return [...found].map(([name, part]) => ({ name, ...part })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

type Delivery = { state: ClassReportDeliveryState | null; send_on: string | null; sent_at: string | null } | null;

const deliveryOf = (delivery: Delivery): ReportsRow["delivery"] => {
  if (!delivery) return null;
  if (delivery.sent_at) return { label: ReportsOverviewText.SENT, date: delivery.sent_at.slice(0, 10) };
  return delivery.send_on ? { label: ReportsOverviewText.SENDS_ON, date: delivery.send_on } : null;
};

export function monthlyRow(classId: string, report: ClassReport, overview: ReportOverview): ReportsRow {
  const rows = notReadyRows(overview);
  return {
    key: `monthly-${overview.month}`,
    title: ReportsOverviewText.MONTHLY,
    period: MONTH_NAMES[Number(overview.month.slice(5, 7)) - 1] ?? overview.month,
    status: report.status,
    done: overview.students.length - rows.length,
    total: overview.students.length,
    delivery: deliveryOf(report.delivery),
    href: classMonthlyReportRoute(classId, overview.month),
    ...withParts(rows.map((row) => ({ ...row, href: classMonthlyReportStudentRoute(classId, row.id, overview.month) }))),
  };
}

export function periodRow(kind: PeriodKind, classId: string, report: MidReport, overview: MidOverview): ReportsRow {
  const rows = midNotReadyRows(overview);
  return {
    key: `${kind}-${report.semester.id}`,
    title: kind === PeriodKind.SEMESTER ? PERIOD_KIND_CONFIG[kind].title + " Report" : MidReportText.MID + " Report",
    period: report.semester.name,
    status: report.status,
    done: overview.students.length - rows.length,
    total: overview.students.length,
    delivery: deliveryOf(report.delivery),
    href: classMidReportRoute(classId, report.semester.id, kind),
    ...withParts(rows.map((row) => ({ ...row, href: classMidReportStudentRoute(classId, row.id, report.semester.id, kind) }))),
  };
}

const withParts = (notDone: ReportsRow["notDone"]) => ({ notDone, parts: missingParts(notDone) });

// A period report in its season: from the first day of the month its period ends, and after that month for as long as it is not sent.
export type SeasonPeriod = { kind: PeriodKind; semesterId: string; endsThisMonth: boolean };

const periodEnd = (semester: Semester, kind: PeriodKind) => (kind === PeriodKind.MID_SEMESTER ? semester.half_end_date : semester.end_date);

// For each kind, the latest semester whose period has reached its last month; none before that, so a report is not read, and with it made, early.
export function periodsInSeason(semesters: readonly Semester[], today: string): SeasonPeriod[] {
  return [PeriodKind.MID_SEMESTER, PeriodKind.SEMESTER].flatMap((kind) => {
    const latest = semesters
      .map((semester) => ({ semester, end: periodEnd(semester, kind) }))
      .filter((row): row is { semester: Semester; end: string } => row.end !== null && `${row.end.slice(0, 7)}-01` <= today)
      .sort((a, b) => b.end.localeCompare(a.end))[0];
    return latest ? [{ kind, semesterId: latest.semester.id, endsThisMonth: latest.end.slice(0, 7) === today.slice(0, 7) }] : [];
  });
}

// After the month its period ends, a report leaves the card once it is sent.
export const stillInSeason = (report: Pick<MidReport, "delivery">, endsThisMonth: boolean) => endsThisMonth || !report.delivery?.sent_at;

export const REPORT_CHOICE_LABEL: Record<PeriodKind | "monthly", ReportsOverviewText> = {
  [PeriodKind.MID_SEMESTER]: ReportsOverviewText.MID_SHORT,
  [PeriodKind.SEMESTER]: ReportsOverviewText.SEMESTER_SHORT,
  monthly: ReportsOverviewText.MONTHLY_SHORT,
};
