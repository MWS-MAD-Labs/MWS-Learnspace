import { GuardianRoute } from "#lib/constants/routes.ts";
import { GuardianSessionStatus } from "#lib/constants/guardian.ts";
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

// New reports first, and the ones already read after them. Each keeps the order the server gave, newest first.
export function splitReports<T extends { acknowledged_at: string | null }>(items: readonly T[]): { fresh: T[]; earlier: T[] } {
  return { fresh: items.filter((item) => item.acknowledged_at === null), earlier: items.filter((item) => item.acknowledged_at !== null) };
}

// "Based on 3 of 4 weeks of notes" when the report was made before every week was written, nothing otherwise.
// The copy made for the guardians, shaped as the report a guardian opens, for the staff to look at before it goes.
export function guardianCopyOf(id: string, copy: GuardianReport["report"] & Pick<GuardianReport, "report_type" | "period_start" | "period_end" | "published_at">): GuardianReport {
  return { id, student: copy.student, report_type: copy.report_type, period_start: copy.period_start, period_end: copy.period_end, published_at: copy.published_at, acknowledged_at: null, is_current: true, report: copy };
}

export function incompleteNote(report: { weeks_expected: number | null; weeks_written: number | null }): string | null {
  const { weeks_expected: expected, weeks_written: written } = report;
  return expected !== null && written !== null && written < expected ? `${GuardianText.BASED_ON} ${written} ${GuardianText.BASED_OF} ${expected} ${GuardianText.WEEK_NOTES_MANY}` : null;
}
