import { IepEvidenceVersionText } from "#lib/constants/copy.ts";
import { IepEvidenceVersionAction } from "#lib/constants/iep.ts";
import type { EvidenceVersion, EvidenceVersionSnapshot } from "#lib/validation/iep-evidence.ts";

export enum VersionChange {
  SAME = "SAME",
  CHANGED = "CHANGED",
  ADDED = "ADDED",
  REMOVED = "REMOVED",
}

// One thing of the week set side by side in two versions: what it is called, and what it said in each.
export type VersionDifference = { id: string; group: string | null; label: string; change: VersionChange; before: string; after: string };

const lines = (points: readonly string[]) => points.join("\n");

function compare(id: string, group: string | null, label: string, before: string | null, after: string | null): VersionDifference {
  const change = before === null ? VersionChange.ADDED : after === null ? VersionChange.REMOVED : before === after ? VersionChange.SAME : VersionChange.CHANGED;
  return { id, group, label, change, before: before ?? "", after: after ?? "" };
}

// Every note of the week and every field of each goal's entry in an older and a newer version, in the order of the page. A goal that has an
// entry in only one of them is added or removed as a whole.
export function diffVersions(older: EvidenceVersionSnapshot, newer: EvidenceVersionSnapshot): VersionDifference[] {
  const notes: [string, string, string | null, string | null][] = [
    ["strengths", IepEvidenceVersionText.STRENGTHS, older.strengths, newer.strengths],
    ["challenges", IepEvidenceVersionText.CHALLENGES, older.challenges, newer.challenges],
    ["special_note", IepEvidenceVersionText.SPECIAL_NOTE, older.special_note ?? "", newer.special_note ?? ""],
    ["home", IepEvidenceVersionText.HOME_SCHOOL, lines(older.home_school_points), lines(newer.home_school_points)],
  ];
  const result = notes.map(([id, label, before, after]) => compare(id, null, label, before, after));
  const ids = [...new Set([...older.entries.map((entry) => entry.goal_id), ...newer.entries.map((entry) => entry.goal_id)])];
  for (const goalId of ids) {
    const before = older.entries.find((entry) => entry.goal_id === goalId) ?? null;
    const after = newer.entries.find((entry) => entry.goal_id === goalId) ?? null;
    const group = (after ?? before)!.goal_text.split(/\r?\n/)[0] ?? "";
    result.push(
      compare(`${goalId}:score`, group, IepEvidenceVersionText.SCORE, before ? String(before.score) : null, after ? String(after.score) : null),
      compare(`${goalId}:strategy`, group, IepEvidenceVersionText.STRATEGY, before?.strategy_support ?? null, after?.strategy_support ?? null),
      compare(`${goalId}:outcome`, group, IepEvidenceVersionText.OUTCOME, before?.response_outcome ?? null, after?.response_outcome ?? null),
    );
  }
  return result;
}

export const changedOnly = (differences: readonly VersionDifference[]) => differences.filter((item) => item.change !== VersionChange.SAME);

// How the versions are named: the first is V1, each save after it a small step (V1.1, V1.2), and a submit a big one (V2), after which the
// small steps start again (V2.1). A version written again is a small step too. Worked out from the list, whichever way it is ordered.
export function versionNames(items: readonly Pick<EvidenceVersion, "version_number" | "action">[]): Map<number, string> {
  const names = new Map<number, string>();
  let major = 1;
  let minor = 0;
  [...items]
    .sort((a, b) => a.version_number - b.version_number)
    .forEach((item, index) => {
      if (index > 0 && item.action === IepEvidenceVersionAction.SUBMITTED) {
        major += 1;
        minor = 0;
      } else if (index > 0) minor += 1;
      names.set(item.version_number, minor === 0 ? `V${major}` : `V${major}.${minor}`);
    });
  return names;
}
