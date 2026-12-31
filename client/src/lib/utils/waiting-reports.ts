import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
import { isPeriodKind, NARRATIVE_KIND_LABEL } from "#lib/constants/class-narrative.ts";
import { WaitingAct, WaitingReportsText } from "#lib/constants/class-report.ts";
import { classNarrativeReaderRoute, classNarrativeRoute } from "#lib/constants/routes.ts";
import { BadgeTone, ButtonVariant } from "#lib/constants/ui.ts";
import { monthLabel } from "#lib/utils/class-report.ts";
import { shortDateLabel } from "#lib/utils/school-date.ts";
import { todayIn } from "#lib/utils/school-date.ts";
import type { WaitingReport } from "#lib/validation/class-report.ts";

const SINCE_WORD: Record<WaitingAct, string> = {
  [WaitingAct.REVIEW]: WaitingReportsText.SENT,
  [WaitingAct.SIGN_OFF]: WaitingReportsText.REVIEWED,
  [WaitingAct.REVISE]: WaitingReportsText.SENT_BACK,
};

const TONE: Record<WaitingAct, BadgeTone> = { [WaitingAct.REVIEW]: BadgeTone.INFO, [WaitingAct.SIGN_OFF]: BadgeTone.ACCENT, [WaitingAct.REVISE]: BadgeTone.DANGER };

const sinceText = (report: WaitingReport) => (report.since ? `${SINCE_WORD[report.act]} ${shortDateLabel(todayIn(SCHOOL_TIME_ZONE, new Date(report.since)))}` : null);
const pointsText = (points: number) => `${points} ${points === 1 ? WaitingReportsText.POINT_ONE : WaitingReportsText.POINT_MANY}`;

// Where it is worked on: a reviewer reads it, a teacher writes it in the tab of the class.
function hrefOf(report: WaitingReport): string {
  const period = report.semester ? { semester: report.semester.id } : {};
  if (report.act !== WaitingAct.REVISE) return classNarrativeReaderRoute(report.class.id, { kind: report.kind, ...period, month: report.month });
  return classNarrativeRoute(report.class.id, { kind: report.kind, ...(report.semester ? period : { month: report.month }) });
}

export type WaitingRow = { key: string; title: string; detail: string; badge: string; tone: BadgeTone; action: string; variant: ButtonVariant; href: string };

// One row of the list: which report, since when, what it asks, and the button that opens it.
export function waitingRow(report: WaitingReport): WaitingRow {
  const when = isPeriodKind(report.kind) ? (report.semester?.name ?? monthLabel(report.month)) : monthLabel(report.month);
  const last = report.act === WaitingAct.REVISE && report.points > 0 ? pointsText(report.points) : sinceText(report);
  const signs = report.act === WaitingAct.SIGN_OFF;
  return {
    key: `${report.class.id}:${report.kind}:${report.semester?.id ?? report.month}`,
    title: report.class.name,
    detail: [`${NARRATIVE_KIND_LABEL[report.kind]} ${WaitingReportsText.REPORT}`, when, last].filter((part) => part !== null).join(" · "),
    badge: report.act === WaitingAct.REVISE ? WaitingReportsText.REVISION : (report.phase_name ?? (signs ? WaitingReportsText.SIGN_OFF : WaitingReportsText.EDITOR)),
    tone: TONE[report.act],
    action: report.act === WaitingAct.REVIEW ? WaitingReportsText.REVIEW : WaitingReportsText.OPEN,
    // Those to sign off can be ticked and signed together below, so opening one is not the first thing to do.
    variant: signs ? ButtonVariant.OUTLINE : ButtonVariant.DEFAULT,
    href: hrefOf(report),
  };
}
