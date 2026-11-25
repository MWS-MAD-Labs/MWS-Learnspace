import { IepGoalStatus } from "#lib/constants/iep.ts";
import { goalScores, reportGoalSections, type GoalScore, type ReportEntry } from "./iep-report.ts";
import type { IepReportSnapshot } from "#lib/validation/iep-report.ts";

// A goal of the monthly report as the document of the month reads it: where it began, what was done and where it stands.
export type MonthGoalRow = {
  id: string;
  number: number;
  text: string;
  achieved: boolean;
  // The first week of the month it was written, and the latest.
  first: ReportEntry;
  latest: ReportEntry;
  scores: GoalScore[];
};

export function monthGoalRows(snapshot: IepReportSnapshot): MonthGoalRow[] {
  return reportGoalSections(snapshot).map((section) => ({
    id: section.goal.goal_id,
    number: section.number,
    text: section.goal.goal_text,
    achieved: section.goal.status === IepGoalStatus.ACHIEVED,
    first: section.earlier.at(-1) ?? section.latest,
    latest: section.latest,
    scores: goalScores(snapshot, section.goal.goal_id),
  }));
}
