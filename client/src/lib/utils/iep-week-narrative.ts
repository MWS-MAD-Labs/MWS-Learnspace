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
  home_school_points: [],
});

// The group of everyone not named is always there, first.
export const withRest = (groups: readonly IepWeekNarrativeGroup[]): IepWeekNarrativeGroup[] => (groups.some((group) => group.is_rest) ? [...groups] : [newNarrativeGroup("rest", true), ...groups]);

// A student named in a group leaves the group they were in.
export const withNarrativeStudents = (groups: readonly IepWeekNarrativeGroup[], key: string, ids: readonly string[]): IepWeekNarrativeGroup[] =>
  groups.map((group) => (group.key === key ? { ...group, student_ids: [...ids] } : { ...group, student_ids: group.student_ids.filter((id) => !ids.includes(id)) }));

export const canAddNarrativeGroup = (groups: readonly IepWeekNarrativeGroup[]) => groups.length < LIMITS.IEP_PLAN_BOARD_GROUPS_MAX;

export const narrativeProblems = (groups: readonly IepWeekNarrativeGroup[]) => (groups.some((group) => !group.is_rest && group.student_ids.length === 0) ? [IepWeekNarrativeText.GROUP_NEEDS_STUDENTS] : []);

// What is sent: texts trimmed, empty points dropped, no students listed for the group of everyone not named.
export const narrativeRequest = (groups: readonly IepWeekNarrativeGroup[]): IepWeekNarrativeGroup[] =>
  groups.map((group) => ({
    ...group,
    student_ids: group.is_rest ? [] : group.student_ids,
    response_outcome: group.response_outcome.trim(),
    strengths: group.strengths.trim(),
    challenges: group.challenges.trim(),
    special_note: group.special_note?.trim() ? group.special_note.trim() : null,
    home_school_points: group.home_school_points.map((point) => point.trim()).filter((point) => point !== ""),
  }));
