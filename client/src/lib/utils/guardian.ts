import { PeriodKind } from "#lib/constants/class-report.ts";
import { guardianMidReportRoute, guardianMonthlyReportRoute, guardianReportRoute } from "#lib/constants/routes.ts";
import { monthLabel } from "./class-report.ts";
import { reportPeriodLabel, reportPeriodShort, reportTitle } from "./iep-report.ts";
import type { GuardianMidItem, GuardianMonthlyItem, GuardianReportItem } from "#lib/validation/guardian.ts";
import { GuardianRoute } from "#lib/constants/routes.ts";
import { GUARDIAN_LINK_PARAM, GUARDIAN_RECENT_MONTHS, GuardianReportKind, GuardianSessionStatus } from "#lib/constants/guardian.ts";
import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
import { addCalendarMonthsClamped, todayIn } from "./school-date.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { GuardianText } from "#lib/constants/copy.ts";
import type { SelectOption } from "./select.ts";
import type { GuardianMe, GuardianReport } from "#lib/validation/guardian.ts";

// Where a guardian belongs, given the session and the page. null: stay.
export function guardianRedirect(status: GuardianSessionStatus, pathname: string): string | null {
  const onSignIn = pathname === GuardianRoute.SIGN_IN;
  if (status === GuardianSessionStatus.SIGNED_OUT && !onSignIn) return GuardianRoute.SIGN_IN;
  if (status === GuardianSessionStatus.SIGNED_IN && onSignIn) return GuardianRoute.HOME;
  return null;
}

// One entry per child, and none when there is only one child: nothing to choose.
export function childOptions(children: GuardianMe["children"]): SelectOption[] {
  const seen = new Map(children.map((child) => [child.student_id, child.student_name]));
  if (seen.size < 2) return [];
  return [{ value: "", label: GuardianText.ALL_CHILDREN }, ...[...seen].map(([value, label]) => ({ value, label }))];
}

// "m***@parents.example.com": enough to recognise the address, not enough for someone looking over a shoulder.
export function maskEmail(email: string): string {
  const [local = "", domain = ""] = email.trim().split("@");
  return domain === "" ? email.trim() : `${local.slice(0, 1)}***@${domain}`;
}

// "IS" for Indra Santoso: the first letters of the first two words of a name.
export const initialsOf = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.slice(0, 1).toUpperCase())
    .join("");

// The children a guardian can choose between, one entry for each, in the order of the session.
export const childChoices = (children: GuardianMe["children"]) => [...new Map(children.map((child) => [child.student_id, child.student_name])).entries()].map(([id, name]) => ({ id, name }));

// How many reports of each child are not read yet, by the id of the child, and "" for all of them.
export function freshByChild(items: readonly { student: { id: string }; acknowledged_at: string | null }[]): Record<string, number> {
  const counts: Record<string, number> = { "": 0 };
  for (const item of items) {
    if (item.acknowledged_at !== null) continue;
    counts[""] = (counts[""] ?? 0) + 1;
    counts[item.student.id] = (counts[item.student.id] ?? 0) + 1;
  }
  return counts;
}

// New reports first, and the ones already read after them. Each keeps the order the server gave, newest first.
// The reports shared in the last months on top, and the ones shared before under Earlier Reports, each side in its order. `today` is the day at the school.
export function splitByAge<T extends { published_at: string }>(items: readonly T[], today: string): { latest: T[]; earlier: T[] } {
  const since = addCalendarMonthsClamped(today, -GUARDIAN_RECENT_MONTHS);
  const recent = (item: T) => todayIn(SCHOOL_TIME_ZONE, new Date(item.published_at)) >= since;
  return { latest: items.filter(recent), earlier: items.filter((item) => !recent(item)) };
}

// The reports of a semester stand out in the list.
export const isSemesterKind = (kind: GuardianReportKind) => kind === GuardianReportKind.MID_SEMESTER || kind === GuardianReportKind.SEMESTER;

// "Based on 3 of 4 weeks of notes" when the report was made before every week was written, nothing otherwise.
// The copy made for the guardians, shaped as the report a guardian opens, for the staff to look at before it goes.
export function guardianCopyOf(id: string, copy: GuardianReport["report"]): GuardianReport {
  return { id, student: copy.student, report_type: copy.report_type, period_start: copy.period_start, period_end: copy.period_end, published_at: copy.published_at, acknowledged_at: null, is_current: true, report: copy };
}

export function incompleteNote(report: { weeks_expected: number | null; weeks_written: number | null }): string | null {
  const { weeks_expected: expected, weeks_written: written } = report;
  return expected !== null && written !== null && written < expected ? `${GuardianText.BASED_ON} ${written} ${GuardianText.BASED_OF} ${expected} ${GuardianText.WEEK_NOTES_MANY}` : null;
}

// A report in the list of a guardian, whatever it is: a report of the IEP, or the monthly report of the class of the child. The list reads them alike.
export type GuardianListItem = { key: string; kind: GuardianReportKind; href: string; title: string; period: string; periodTitle: string; student: { id: string; full_name: string }; published_at: string; acknowledged_at: string | null };

export function guardianListItems(iep: readonly GuardianReportItem[], monthly: readonly GuardianMonthlyItem[], mid: readonly GuardianMidItem[] = [], semester: readonly GuardianMidItem[] = []): GuardianListItem[] {
  const items: GuardianListItem[] = [
    ...iep.map((item) => ({ key: `iep-${item.id}`, kind: GuardianReportKind.IEP, href: guardianReportRoute(item.id), title: reportTitle(item.report_type), period: reportPeriodShort(item.period_start, item.period_end), periodTitle: reportPeriodLabel(item.period_start, item.period_end), student: item.student, published_at: item.published_at, acknowledged_at: item.acknowledged_at })),
    ...monthly.map((item) => ({ key: `monthly-${item.id}`, kind: GuardianReportKind.MONTHLY, href: guardianMonthlyReportRoute(item.id), title: GuardianText.MONTHLY_TITLE, period: monthLabel(item.month), periodTitle: `${item.class_name}, ${monthLabel(item.month)}`, student: item.student, published_at: item.published_at, acknowledged_at: item.acknowledged_at })),
    ...mid.map((item) => ({ key: `mid-${item.id}`, kind: GuardianReportKind.MID_SEMESTER, href: guardianMidReportRoute(item.id), title: GuardianText.MID_TITLE, period: item.semester_name ?? monthLabel(item.month), periodTitle: `${item.class_name}, ${item.semester_name ?? monthLabel(item.month)}`, student: item.student, published_at: item.published_at, acknowledged_at: item.acknowledged_at })),
    ...semester.map((item) => ({ key: `semester-${item.id}`, kind: GuardianReportKind.SEMESTER, href: guardianMidReportRoute(item.id, PeriodKind.SEMESTER), title: GuardianText.SEMESTER_TITLE, period: item.semester_name ?? monthLabel(item.month), periodTitle: `${item.class_name}, ${item.semester_name ?? monthLabel(item.month)}`, student: item.student, published_at: item.published_at, acknowledged_at: item.acknowledged_at })),
  ];
  // Newest first, as each list comes from the server.
  return items.sort((a, b) => b.published_at.localeCompare(a.published_at));
}

// The token of a sign-in link in the address, if it has the shape the server makes; anything else is left to the code form.
export function linkTokenOf(href: string): string | null {
  const token = new URL(href).searchParams.get(GUARDIAN_LINK_PARAM);
  return token !== null && new RegExp(`^[A-Za-z0-9_-]{${LIMITS.GUARDIAN_LINK_TOKEN_LENGTH}}$`).test(token) ? token : null;
}

// The address without the token, so it does not stay in the history or get copied on; null when it has none.
export function withoutLinkToken(href: string): URL | null {
  const clean = new URL(href);
  if (!clean.searchParams.has(GUARDIAN_LINK_PARAM)) return null;
  clean.searchParams.delete(GUARDIAN_LINK_PARAM);
  return clean;
}
