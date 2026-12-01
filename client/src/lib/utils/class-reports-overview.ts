import { ClassReportDeliveryState, ClassReportStatus, MidReportText, PERIOD_KIND_CONFIG, PeriodKind, ReportsOverviewText } from "#lib/constants/class-report.ts";
import { classMidReportRoute, classMidReportStudentRoute, classMonthlyReportRoute, classMonthlyReportStudentRoute } from "#lib/constants/routes.ts";
import { monthLabel, notReadyRows } from "#lib/utils/class-report.ts";
import { midNotReadyRows } from "#lib/utils/mid-report.ts";
import type { ClassReport, ReportOverview } from "#lib/validation/class-report.ts";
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
};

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
    period: monthLabel(overview.month),
    status: report.status,
    done: overview.students.length - rows.length,
    total: overview.students.length,
    delivery: deliveryOf(report.delivery),
    href: classMonthlyReportRoute(classId, overview.month),
    notDone: rows.map((row) => ({ ...row, href: classMonthlyReportStudentRoute(classId, row.id, overview.month) })),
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
    notDone: rows.map((row) => ({ ...row, href: classMidReportStudentRoute(classId, row.id, report.semester.id, kind) })),
  };
}

// The first few who are not done are named; the others are counted.
export const NOT_DONE_SHOWN = 5;
