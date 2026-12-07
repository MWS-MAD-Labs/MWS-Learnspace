import { IepWeekNarrativeText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import type { IepWeekNarrativeGroup } from "#lib/validation/iep.ts";

export const newNarrativeGroup = (key: string, isRest: boolean): IepWeekNarrativeGroup => ({
  key,
  is_rest: isRest,
  student_ids: [],
  response_outcome: "",
  strengths: "",
  challenges: "",
  special_note: null,
  home_school_points: [""],
});

// The group of everyone not named is always there, first.
export const withRest = (groups: readonly IepWeekNarrativeGroup[]): IepWeekNarrativeGroup[] => (groups.some((group) => group.is_rest) ? [...groups] : [newNarrativeGroup("rest", true), ...groups]);

// Every group has a row to write a home-school point in, so the button to add another is there.
export const withPointRow = (groups: readonly IepWeekNarrativeGroup[]): IepWeekNarrativeGroup[] => groups.map((group) => (group.home_school_points.length === 0 ? { ...group, home_school_points: [""] } : group));

// A student named in a group leaves the group they were in.
export const withNarrativeStudents = (groups: readonly IepWeekNarrativeGroup[], key: string, ids: readonly string[]): IepWeekNarrativeGroup[] =>
  groups.map((group) => (group.key === key ? { ...group, student_ids: [...ids] } : { ...group, student_ids: group.student_ids.filter((id) => !ids.includes(id)) }));

export const canAddNarrativeGroup = (groups: readonly IepWeekNarrativeGroup[]) => groups.length < LIMITS.IEP_PLAN_BOARD_GROUPS_MAX;

// Something is written in the group, or students are chosen for it.
export const isNarrativeFilled = (group: IepWeekNarrativeGroup) =>
  group.student_ids.length > 0 ||
  [group.response_outcome, group.strengths, group.challenges, group.special_note ?? ""].some((text) => text.trim() !== "") ||
  group.home_school_points.some((point) => point.trim() !== "");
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
    }));
