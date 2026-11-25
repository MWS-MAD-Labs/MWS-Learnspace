import type { IepReportSnapshot } from "#lib/validation/iep-report.ts";

// The words put into the narrative of a student go below what is written, so nothing is lost and the teacher changes the whole.
export const appendNarrative = (current: string, words: string): string => (current.trim() === "" ? words.trim() : `${current.trim()}\n\n${words.trim()}`);

// The scores the goals of a report ended on, which the words to put in are first looked for under.
export function suggestedScores(snapshot: Pick<IepReportSnapshot, "goals"> | undefined): number[] {
  return [...new Set((snapshot?.goals ?? []).map((goal) => goal.latest_score))].sort((a, b) => a - b);
}
