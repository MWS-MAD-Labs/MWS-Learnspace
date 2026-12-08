import { IepWeekNarrativeText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import type { TableColumn } from "#lib/constants/ui.ts";
import type { IepWeekNarrative, IepWeekNarrativeGroup } from "#lib/validation/iep.ts";

export const newNarrativeGroup = (key: string, isRest: boolean): IepWeekNarrativeGroup => ({
  key,
  is_rest: isRest,
  student_ids: [],
  response_outcome: "",
  strengths: "",
  challenges: "",
  special_note: null,
  home_school_points: [""],
  observation: "",
  recommendations: [""],
});

// The group of everyone not named is always there, first.
export const withRest = (groups: readonly IepWeekNarrativeGroup[]): IepWeekNarrativeGroup[] => (groups.some((group) => group.is_rest) ? [...groups] : [newNarrativeGroup("rest", true), ...groups]);

// Every group has a row to write a home-school point in, so the button to add another is there.
export const withPointRow = (groups: readonly IepWeekNarrativeGroup[]): IepWeekNarrativeGroup[] => groups.map((group) => (group.home_school_points.length === 0 || group.recommendations.length === 0 ? { ...group, home_school_points: group.home_school_points.length === 0 ? [""] : group.home_school_points, recommendations: group.recommendations.length === 0 ? [""] : group.recommendations } : group));

// A student named in a group leaves the group they were in.
export const withNarrativeStudents = (groups: readonly IepWeekNarrativeGroup[], key: string, ids: readonly string[]): IepWeekNarrativeGroup[] =>
  groups.map((group) => (group.key === key ? { ...group, student_ids: [...ids] } : { ...group, student_ids: group.student_ids.filter((id) => !ids.includes(id)) }));

export const canAddNarrativeGroup = (groups: readonly IepWeekNarrativeGroup[]) => groups.length < LIMITS.IEP_PLAN_BOARD_GROUPS_MAX;

// Something is written in the group, or students are chosen for it.
export const isNarrativeFilled = (group: IepWeekNarrativeGroup) =>
  group.student_ids.length > 0 ||
  [group.response_outcome, group.strengths, group.challenges, group.special_note ?? "", group.observation].some((text) => text.trim() !== "") ||
  group.home_school_points.some((point) => point.trim() !== "") ||
  group.recommendations.some((point) => point.trim() !== "");
export const hasNarrativeEntries = (groups: readonly IepWeekNarrativeGroup[]) => groups.some(isNarrativeFilled);

export const namedGroups = (groups: readonly IepWeekNarrativeGroup[]) => groups.filter((group) => !group.is_rest);
// At least one named group is shown, written in or not; a group is taken away only while another is left.
export const canRemoveNarrativeGroup = (groups: readonly IepWeekNarrativeGroup[]) => namedGroups(groups).length > 1;

// A named group that is written in needs its students.
export const narrativeProblems = (groups: readonly IepWeekNarrativeGroup[]) => (groups.some((group) => !group.is_rest && isNarrativeFilled(group) && group.student_ids.length === 0) ? [IepWeekNarrativeText.GROUP_NEEDS_STUDENTS] : []);

// What is sent: groups with nothing in them are left out (the group of everyone is always there), texts trimmed, empty points dropped, no students listed for it.
export const narrativeRequest = (groups: readonly IepWeekNarrativeGroup[]): IepWeekNarrativeGroup[] =>
  groups
    .filter((group) => group.is_rest || isNarrativeFilled(group))
    .map((group) => ({
      ...group,
      student_ids: group.is_rest ? [] : group.student_ids,
      response_outcome: group.response_outcome.trim(),
      strengths: group.strengths.trim(),
      challenges: group.challenges.trim(),
      special_note: group.special_note?.trim() ? group.special_note.trim() : null,
      home_school_points: group.home_school_points.map((point) => point.trim()).filter((point) => point !== ""),
      observation: group.observation.trim(),
      recommendations: group.recommendations.map((point) => point.trim()).filter((point) => point !== ""),
    }));

// The saved words turned sideways: a row for each thing written, a column for each group.
export type NarrativeFieldKey = "students" | "outcome" | "strengths" | "challenges" | "note" | "home" | "observation" | "recommendations";
export const NARRATIVE_FIELDS: { key: NarrativeFieldKey; label: string }[] = [
  { key: "students", label: IepWeekNarrativeText.COL_STUDENTS },
  { key: "outcome", label: IepWeekNarrativeText.COL_OUTCOME },
  { key: "strengths", label: IepWeekNarrativeText.COL_STRENGTHS },
  { key: "challenges", label: IepWeekNarrativeText.COL_CHALLENGES },
  { key: "note", label: IepWeekNarrativeText.COL_NOTE },
  { key: "home", label: IepWeekNarrativeText.COL_HOME },
];

// The observation and the recommendations of the month are rows only where something of them was written.
export const narrativeFieldsOf = (rows: readonly NarrativeSavedRow[]) => [
  ...NARRATIVE_FIELDS,
  ...(rows.some((row) => row.group.observation.trim() !== "") ? [{ key: "observation" as const, label: IepWeekNarrativeText.COL_OBSERVATION }] : []),
  ...(rows.some((row) => row.group.recommendations.length > 0) ? [{ key: "recommendations" as const, label: IepWeekNarrativeText.COL_RECOMMENDATIONS }] : []),
];

// Both are written for the month in its last week, and the month report cannot be sent without them.
export const monthNotesDone = (groups: readonly IepWeekNarrativeGroup[]) => groups.some((group) => group.observation.trim() !== "" && group.recommendations.some((point) => point.trim() !== ""));

export const narrativeColumns = (rows: readonly NarrativeSavedRow[]): TableColumn[] => [
  { key: "field", label: IepWeekNarrativeText.COL_FIELD, width: "9rem" },
  ...rows.map((row) => ({ key: row.key, label: row.title })),
];

export type NarrativeSavedRow = { key: string; title: string; students: string[]; group: IepWeekNarrativeGroup };

// What is saved for the week, a row for each group with something in it: the group of everyone has the students no named group has.
export function narrativeSavedRows(data: IepWeekNarrative | null): NarrativeSavedRow[] {
  if (!data) return [];
  const named = new Set(data.groups.filter((group) => !group.is_rest).flatMap((group) => group.student_ids));
  const names = (ids: readonly string[]) => data.students.filter((student) => ids.includes(student.id)).map((student) => student.full_name);
  let at = 0;
  return data.groups
    .filter(isNarrativeFilled)
    .map((group) => ({
      key: group.key,
      title: group.is_rest ? IepWeekNarrativeText.REST_NAME : `${IepWeekNarrativeText.GROUP_NAME} ${++at}`,
      students: group.is_rest ? data.students.filter((student) => !named.has(student.id)).map((student) => student.full_name) : names(group.student_ids),
      group,
    }));
}

// The text with the word put where the cursor is (or in place of what is selected).
export const insertAt = (text: string, start: number, end: number, token: string) => ({ text: `${text.slice(0, start)}${token}${text.slice(end)}`, caret: start + token.length });

export type NarrativeField = "response_outcome" | "strengths" | "challenges" | "special_note" | "observation";
const FIELD_OF_ID: Record<string, NarrativeField> = { outcome: "response_outcome", strengths: "strengths", challenges: "challenges", note: "special_note", observation: "observation" };
// The box a word goes into: a text of a group, or one point of its home-school points.
export type NarrativeTarget = { key: string; field: NarrativeField } | { key: string; field: "home" | "recommendations"; index: number };

// The group and the field a box is for, from its id ("week-narrative-<group>-<field>", or "...-home-<point>" for a home-school point).
export function fieldOfId(id: string): NarrativeTarget | null {
  const point = /^week-narrative-(.+)-(home|recommendations)-(\d+)$/.exec(id);
  if (point) return { key: point[1]!, field: point[2] as "home" | "recommendations", index: Number(point[3]) };
  const match = /^week-narrative-(.+)-(outcome|strengths|challenges|note|observation)$/.exec(id);
  return match ? { key: match[1]!, field: FIELD_OF_ID[match[2]!]! } : null;
}
