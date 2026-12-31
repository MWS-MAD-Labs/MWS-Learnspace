import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
import { isPeriodKind, NARRATIVE_KIND_LABEL, REVIEW_KIND_LABEL } from "#lib/constants/class-narrative.ts";
import { WaitingAct, WaitingReportsText } from "#lib/constants/class-report.ts";
import { classNarrativeReaderRoute, classNarrativeRoute, iepNarrativeRoute } from "#lib/constants/routes.ts";
import { BadgeTone, ButtonVariant } from "#lib/constants/ui.ts";
import { monthLabel, MONTH_NAMES } from "#lib/utils/class-report.ts";
import { shortDateLabel } from "#lib/utils/school-date.ts";
import { todayIn } from "#lib/utils/school-date.ts";
import type { WaitingReport } from "#lib/validation/class-report.ts";
import type { WaitingIepReport } from "#lib/validation/iep-report-tracker.ts";
import { documentHref, isNarrativeKind } from "./iep-report-tracker.ts";

const SINCE_WORD: Record<WaitingAct, string> = {
  [WaitingAct.REVIEW]: WaitingReportsText.SENT,
  [WaitingAct.SIGN_OFF]: WaitingReportsText.REVIEWED,
  [WaitingAct.REVISE]: WaitingReportsText.SENT_BACK,
};

const TONE: Record<WaitingAct, BadgeTone> = { [WaitingAct.REVIEW]: BadgeTone.INFO, [WaitingAct.SIGN_OFF]: BadgeTone.ACCENT, [WaitingAct.REVISE]: BadgeTone.DANGER };

const sinceText = (report: Pick<WaitingReport, "act" | "since">) => (report.since ? `${SINCE_WORD[report.act]} ${shortDateLabel(todayIn(SCHOOL_TIME_ZONE, new Date(report.since)))}` : null);
const pointsText = (points: number) => `${points} ${points === 1 ? WaitingReportsText.POINT_ONE : WaitingReportsText.POINT_MANY}`;

// Where it is worked on: a reviewer reads it, a teacher writes it in the tab of the class.
function hrefOf(report: WaitingReport): string {
  const period = report.semester ? { semester: report.semester.id } : {};
  if (report.act !== WaitingAct.REVISE) return classNarrativeReaderRoute(report.class.id, { kind: report.kind, ...period, month: report.month });
  return classNarrativeRoute(report.class.id, { kind: report.kind, ...(report.semester ? period : { month: report.month }) });
}

export type WaitingRow = { key: string; since: string; title: string; detail: string; badge: string; tone: BadgeTone; action: string; variant: ButtonVariant; href: string };

type Asked = Pick<WaitingReport, "act" | "phase_name" | "points" | "since">;
// What a row says of any report: which one, since when, what it asks, and the button that opens it. `unnamed` is the review of a report without phases.
function rowOf(report: Asked, { what, unnamed, ...place }: { key: string; title: string; what: string[]; unnamed: string; href: string }): WaitingRow {
  const last = report.act === WaitingAct.REVISE && report.points > 0 ? pointsText(report.points) : sinceText(report);
  const signs = report.act === WaitingAct.SIGN_OFF;
  return {
    ...place,
    since: report.since ?? "",
    detail: [...what, last].filter((part) => part !== null).join(" · "),
    badge: report.act === WaitingAct.REVISE ? WaitingReportsText.REVISION : (report.phase_name ?? (signs ? WaitingReportsText.SIGN_OFF : unnamed)),
    tone: TONE[report.act],
    action: report.act === WaitingAct.REVIEW ? WaitingReportsText.REVIEW : WaitingReportsText.OPEN,
    // Those of the classes can be ticked and signed together on Reports, so opening one is not the first thing to do; the IEP looks the same.
    variant: signs ? ButtonVariant.OUTLINE : ButtonVariant.DEFAULT,
  };
}

export function waitingRow(report: WaitingReport): WaitingRow {
  const when = isPeriodKind(report.kind) ? (report.semester?.name ?? monthLabel(report.month)) : monthLabel(report.month);
  return rowOf(report, {
    key: `${report.class.id}:${report.kind}:${report.semester?.id ?? report.month}`,
    title: report.class.name,
    what: [`${NARRATIVE_KIND_LABEL[report.kind]} ${WaitingReportsText.REPORT}`, when],
    unnamed: WaitingReportsText.EDITOR,
    href: hrefOf(report),
  });
}

// The same for a document of the IEP of a student. A reviewer decides on a narrative in its cards; everything else is on the page it is written on.
export function waitingIepRow(report: WaitingIepReport): WaitingRow {
  const month = MONTH_NAMES[Number(report.month.slice(5, 7)) - 1] ?? monthLabel(report.month);
  const when = report.week ? `${WaitingReportsText.WEEK} ${report.week.week_number} ${month}` : (report.semester?.name ?? monthLabel(report.month));
  const decides = report.act !== WaitingAct.REVISE && isNarrativeKind(report.kind);
  return rowOf(report, {
    key: report.id,
    title: report.student.full_name,
    what: [REVIEW_KIND_LABEL[report.kind], when],
    unnamed: WaitingReportsText.REVIEW,
    href: decides ? iepNarrativeRoute(report.id) : documentHref(report.student.id, report.kind, { id: report.id, start: report.period_start }),
  });
}
