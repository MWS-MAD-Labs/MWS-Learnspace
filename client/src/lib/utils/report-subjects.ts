import { DEFAULT_SCALE, NarrativeKind, REVIEW_GROUP_KINDS, REVIEW_KIND_LABEL, ReportScaleText, ReviewBlock, ReviewChainText, ReviewKind, type ReviewGroup } from "#lib/constants/class-narrative.ts";
import { ReportScale, ReportSetupConfirmText, ReportSubjectsText, SCALE_LABEL, SCALE_LEVEL_NAMES, SubjectScaleText } from "#lib/constants/class-report.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { REPORT_LEVELS_ROUTE, REPORT_REVIEW_PHASES_ROUTE, Route } from "#lib/constants/routes.ts";
import { PageSize, TableAlignment, type TableColumn } from "#lib/constants/ui.ts";
import { monthLabel } from "#lib/utils/class-report.ts";
import { versionInForce } from "#lib/utils/review-periods.ts";
import type { GradeSetup, ReportScaleSet, SetupGrade, SubjectScaleSet } from "#lib/validation/class-report.ts";

export enum SubjectColumn {
  SUBJECT = "subject",
  IN_REPORT = "in_report",
  SCALE = "scale",
  ACTIONS = "actions",
}

// The tick is left out where Central lists the subjects of the grade.
export const subjectColumns = (fromCentral: boolean): readonly TableColumn[] => [
  { key: SubjectColumn.SUBJECT, label: ReportSubjectsText.SUBJECT },
  ...(fromCentral ? [] : [{ key: SubjectColumn.IN_REPORT, label: ReportSubjectsText.IN_REPORT, align: TableAlignment.CENTER, width: "6rem" }]),
  { key: SubjectColumn.SCALE, label: ReportSubjectsText.SCALE },
  { key: SubjectColumn.ACTIONS, label: "", accessibleLabel: ReportSubjectsText.ACTIONS, width: "3rem" },
];

export enum UnitSubjectColumn {
  SUBJECT = "subject",
  GRADES = "grades",
  SCALE = "scale",
}

export const unitSubjectColumns: readonly TableColumn[] = [
  { key: UnitSubjectColumn.SUBJECT, label: ReportSubjectsText.SUBJECT },
  { key: UnitSubjectColumn.GRADES, label: ReportSubjectsText.UNIT_GRADES, align: TableAlignment.CENTER, width: "6rem" },
  { key: UnitSubjectColumn.SCALE, label: ReportSubjectsText.SCALE },
];

// The item of the list that is a whole unit, All Grades, and the unit it stands for.
const UNIT_ITEM = "unit:";
export const unitItem = (unitId: string) => `${UNIT_ITEM}${unitId}`;
export const unitOfItem = (value: string): string | null => (value.startsWith(UNIT_ITEM) ? value.slice(UNIT_ITEM.length) : null);

type GradeRow = Pick<SetupGrade, "id" | "name" | "unit" | "subjects">;

// A subject of a unit: the grades that have it, and its scale when every one of them has the same, else null.
export type UnitSubjectRow = { id: string; name: string; grades: string[]; scale: ReportScale | null };

export function unitRows(grades: readonly GradeRow[], unitId: string): UnitSubjectRow[] {
  const rows = new Map<string, { name: string; grades: string[]; scales: Set<ReportScale> }>();
  for (const grade of grades.filter((row) => row.unit?.id === unitId)) {
    for (const subject of grade.subjects) {
      const row = rows.get(subject.id) ?? { name: subject.name, grades: [], scales: new Set<ReportScale>() };
      row.grades.push(grade.name);
      row.scales.add(subject.scale);
      rows.set(subject.id, row);
    }
  }
  return [...rows].map(([id, row]) => ({ id, name: row.name, grades: row.grades, scale: row.scales.size === 1 ? [...row.scales][0]! : null })).sort((a, b) => a.name.localeCompare(b.name));
}

// The subjects whose scale is changed for the whole unit, to be sent.
export const changedScales = (rows: readonly UnitSubjectRow[], chosen: Readonly<Record<string, ReportScale | null>>) =>
  rows.filter((row) => chosen[row.id] && chosen[row.id] !== row.scale).map((row) => ({ subject_id: row.id, scale: chosen[row.id]! }));

// The grades by unit, in the order they come, each with how many subjects are in its report; a unit starts with All Grades, which sets the scales of
// every grade of it at once.
export function gradeGroups(grades: readonly GradeRow[]) {
  const groups: { label?: string; unitId?: string; items: { value: string; label: string; count: number }[] }[] = [];
  for (const grade of grades) {
    const label = grade.unit?.name;
    let group = groups.find((row) => row.label === label);
    if (!group) {
      groups.push((group = { label, unitId: grade.unit?.id, items: [] }));
      if (grade.unit) group.items.push({ value: unitItem(grade.unit.id), label: ReportSubjectsText.ALL_GRADES, count: 0 });
    }
    group.items.push({ value: grade.id, label: grade.name, count: grade.subjects.length });
  }
  for (const group of groups) if (group.unitId) group.items[0]!.count = unitRows(grades, group.unitId).length;
  return groups.map(({ label, items }) => ({ label, items }));
}

// The names of the levels of a unit for a kind of report: the saved ones, else the default three.
export const savedScale = (scales: readonly ReportScaleSet[], kind: NarrativeKind): string[] => [...(scales.find((row) => row.kind === kind)?.levels ?? DEFAULT_SCALE)];

// What is wrong with the name of one level: empty, or the same as another (case ignored).
export function scaleNameError(levels: readonly string[], index: number): string | undefined {
  const name = levels[index]?.trim().toLowerCase() ?? "";
  if (name === "") return ReportScaleText.EMPTY_NAME;
  return levels.some((other, at) => at !== index && other.trim().toLowerCase() === name) ? ReportScaleText.REPEATED : undefined;
}

// Three to six levels, each named and each its own: what the server takes.
export const scaleValid = (levels: readonly string[]) =>
  levels.length >= LIMITS.SCALE_LEVELS_MIN && levels.length <= LIMITS.SCALE_LEVELS_MAX && levels.every((_, index) => scaleNameError(levels, index) === undefined);

// The names of the levels of a subject scale of a unit: the saved ones, else the default three.
export const savedSubjectScale = (scales: readonly SubjectScaleSet[], scale: ReportScale): string[] => [...(scales.find((row) => row.scale === scale)?.levels ?? SCALE_LEVEL_NAMES[scale])];

// The scales a subject can be marked on; the list shows how many levels each has under its name.
export const scaleOptionsOf = (scales: readonly SubjectScaleSet[]) =>
  Object.values(ReportScale).map((value) => ({ value, label: SCALE_LABEL[value], detail: `${savedSubjectScale(scales, value).length} ${SubjectScaleText.LEVELS}` }));

// What a change of the names of a scale does, one line for each level: renamed, added or removed.
export function levelChanges(before: readonly string[], after: readonly string[]): string[] {
  const lines: string[] = [];
  for (let index = 0; index < Math.max(before.length, after.length); index++) {
    const was = before[index]?.trim();
    const now = after[index]?.trim();
    if (was !== undefined && now !== undefined && was !== now) lines.push(`${ReportSetupConfirmText.RENAMED} ${was} ${ReportSetupConfirmText.RENAMED_TO} ${now}.`);
    else if (was === undefined && now !== undefined) lines.push(`${ReportSetupConfirmText.ADDED} ${now}.`);
    else if (was !== undefined && now === undefined) lines.push(`${ReportSetupConfirmText.REMOVED} ${was}.`);
  }
  return lines;
}

// The question before the names of a scale are saved: what changes, then what it does to the reports.
export const levelsMessage = (before: readonly string[], after: readonly string[], effect: string) => [...levelChanges(before, after), effect].join(" ");

// How many subjects of a grade change: taken in, left out, or put on another scale.
export function changedSubjectCount(saved: Readonly<Record<string, ReportScale>>, chosen: Readonly<Record<string, ReportScale>>) {
  const ids = new Set([...Object.keys(saved), ...Object.keys(chosen)]);
  return [...ids].filter((id) => saved[id] !== chosen[id]).length;
}

export const subjectsMessage = (count: number, where: string, effect: string) =>
  `${count} ${count === 1 ? ReportSetupConfirmText.SUBJECT_CHANGED : ReportSetupConfirmText.SUBJECTS_CHANGED} ${where}. ${effect}`;

// Said before a chain is saved; a chain that starts from a period says so, and that earlier periods keep theirs.
export const chainMessage = (phases: number, kind: string, unit: string, from: string | null = null) =>
  `${from ? `${ReportSetupConfirmText.CHAIN_FROM} ${from}, ` : ""}${kind} ${ReportSetupConfirmText.CHAIN_OF} ${unit} ${ReportSetupConfirmText.CHAIN_REVIEWED} ${phases} ${phases === 1 ? ReportSetupConfirmText.CHAIN_PHASE : ReportSetupConfirmText.CHAIN_PHASES} ${from ? ReportSetupConfirmText.CHAIN_PERIOD_EFFECT : ReportSetupConfirmText.CHAIN_EFFECT}`;

export const programChainMessage = (phases: number, unit: string) => `${REVIEW_KIND_LABEL[ReviewKind.IEP_PROGRAM]} ${ReportSetupConfirmText.PROGRAM_OF} ${unit} ${ReportSetupConfirmText.CHAIN_REVIEWED} ${phases} ${ReportSetupConfirmText.CHAIN_PHASES} ${ReportSetupConfirmText.PROGRAM_EFFECT}`;
export const weeklyChainMessage = (unit: string) => `${REVIEW_KIND_LABEL[ReviewKind.IEP_WEEKLY]} ${ReportSetupConfirmText.WEEKLY_OF} ${unit} ${ReportSetupConfirmText.WEEKLY_REVIEWED}`;

// The parts of the report setup: the subjects of each grade, then what each unit sets for itself.
export const reportSetupTabs = (permissions: readonly string[]) =>
  permissions.includes(Permission.REPORT_MANAGE)
    ? [
        { label: ReportSubjectsText.TAB_SUBJECTS, href: Route.REPORT_SUBJECTS as string },
        { label: ReportSubjectsText.TAB_REVIEW_PHASES, href: REPORT_REVIEW_PHASES_ROUTE },
        { label: ReportSubjectsText.TAB_LEVELS, href: REPORT_LEVELS_ROUTE },
      ]
    : [];

// The units for the list of the unit parts, each with the number of its grades.
export const unitGroups = (setup: Pick<GradeSetup, "units" | "grades">) => [
  { items: setup.units.map((unit) => ({ value: unit.id, label: unit.name, count: setup.grades.filter((grade) => grade.unit?.id === unit.id).length })) },
];

type SetupUnit = GradeSetup["units"][number];
const isIncomplete = (chain: SetupUnit["chains"][number]) => chain.missing !== null || chain.waiting.length > 0 || chain.classes.length > 0;
const chainsOf = (unit: SetupUnit, group: ReviewGroup) => unit.chains.filter((chain) => REVIEW_GROUP_KINDS[group].includes(chain.kind));

// The units for the list of the review phases, each marked while a report of the group shown still needs its phases or sign-off.
export const reviewUnitGroups = (units: readonly SetupUnit[], group: ReviewGroup) => [
  { items: units.map((unit) => ({ value: unit.id, label: unit.name, ...(chainsOf(unit, group).some(isIncomplete) ? { badge: ReviewChainText.NOT_COMPLETE as string } : {}) })) },
];

// What the page warns about for the report shown: the reports that wait with their months, the classes with unfinished phases of their own, and the reports
// of the group still to set.
export function chainWarnings(unit: SetupUnit, group: ReviewGroup, kind: ReviewKind): string[] {
  const chain = unit.chains.find((row) => row.kind === kind);
  const warnings: string[] = [];
  if (chain) {
    if (chain.missing === ReviewBlock.NO_REVIEWER_LEFT) warnings.push(ReviewChainText.WEEKLY_NOBODY);
    const covered = (month: string) => versionInForce(chain.versions, month) !== null;
    for (const [rows, reason] of [[chain.waiting.filter((row) => covered(row.month)), ReviewChainText.WAITS_SIGN_OFF], [chain.waiting.filter((row) => !covered(row.month)), ReviewChainText.WAITS_PHASES]] as const) {
      if (rows.length === 0) continue;
      const count = rows.reduce((sum, row) => sum + row.count, 0);
      warnings.push(`${count} ${count === 1 ? ReviewChainText.REPORT : ReviewChainText.REPORTS} ${reason} (${rows.map((row) => monthLabel(row.month)).join(", ")}). ${ReviewChainText.WAITS_EFFECT}`);
    }
    if (chain.classes.length > 0) warnings.push(`${ReviewChainText.CLASSES_WITHOUT} ${chain.classes.join(", ")}.`);
  }
  const unset = chainsOf(unit, group).filter((row) => isIncomplete(row) && (row.kind !== kind || row.missing === ReviewBlock.NO_PHASES));
  if (unset.length > 0) warnings.push(`${ReviewChainText.STILL_TO_SET} ${unset.map((row) => REVIEW_KIND_LABEL[row.kind]).join(", ")}.`);
  return warnings;
}

// Search and paging only matter when the rows do not fit one page.
export const paged = (view: { total: number }) => view.total > Number(PageSize.SMALL);
