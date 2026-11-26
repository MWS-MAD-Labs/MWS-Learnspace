import { LIMITS } from "#lib/constants/limits.ts";
import type { IepReportSnapshot } from "#lib/validation/iep-report.ts";
import { weekShortLabel } from "./iep-evidence.ts";
import type { ReportWeekNotes } from "./iep-report.ts";

// The words put into the narrative of a student go below what is written, so nothing is lost and the teacher changes the whole.
export const appendNarrative = (current: string, words: string): string => (current.trim() === "" ? words.trim() : `${current.trim()}\n\n${words.trim()}`);

// A name goes on at the end of the line being written, with one space before it when there is something before it.
export const appendInline = (current: string, words: string): string => (current === "" || /\s$/.test(current) ? `${current}${words.trim()}` : `${current} ${words.trim()}`);

// The scores the goals of a report ended on, which the words to put in are first looked for under.
export function suggestedScores(snapshot: Pick<IepReportSnapshot, "goals"> | undefined): number[] {
  return [...new Set((snapshot?.goals ?? []).map((goal) => goal.latest_score))].sort((a, b) => a - b);
}

// The points of a list as they are kept: trimmed, with the ones that say nothing left out.
export const cleanPoints = (points: readonly string[]): string[] => points.map((point) => point.trim()).filter((point) => point !== "");
export const samePoints = (a: readonly string[], b: readonly string[]): boolean => JSON.stringify(cleanPoints(a)) === JSON.stringify(cleanPoints(b));

// A first draft of what the teacher saw of the period, made from the strengths and the challenges of its weeks, the first week first: a
// paragraph a week under the name of the week, for the teacher to put in their own words.
export function draftObservation(notes: readonly ReportWeekNotes[]): string {
  return [...notes]
    .sort((a, b) => a.week_starting.localeCompare(b.week_starting))
    .flatMap((week) => {
      const said = [week.strengths, week.challenges].map((text) => text.trim()).filter((text) => text !== "");
      return said.length === 0 ? [] : [`${weekShortLabel(week.week_starting)}: ${said.join(" ")}`];
    })
    .join("\n\n")
    .slice(0, LIMITS.IEP_NARRATIVE_MAX);
}

// The points for the parents of every week of the period, the first week first, each once whatever its case, as many as a report holds.
export function draftRecommendations(notes: readonly ReportWeekNotes[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const week of [...notes].sort((a, b) => a.week_starting.localeCompare(b.week_starting))) {
    for (const point of cleanPoints(week.home_school_points)) {
      const key = point.toLowerCase();
      if (seen.has(key) || out.length >= LIMITS.IEP_RECOMMENDATIONS_MAX) continue;
      seen.add(key);
      out.push(point.slice(0, LIMITS.IEP_RECOMMENDATION_MAX));
    }
  }
  return out;
}
