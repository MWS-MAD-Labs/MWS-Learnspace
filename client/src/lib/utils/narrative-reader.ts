import { ClassNarrativeText, NarrativeKind, NarrativeReaderText } from "#lib/constants/class-narrative.ts";
import { SCALE_LABEL } from "#lib/constants/class-report.ts";
import { LevelTone } from "#lib/constants/ui.ts";
import type { DistributionLevel } from "#lib/utils/level-distribution.ts";
import { levelNamesOf } from "#lib/utils/scale-levels.ts";
import type { NarrativeSubject } from "#lib/validation/class-narrative.ts";
import type { ReportTrackerItem } from "#lib/validation/class-report.ts";
import { religionTabs, type StudentRow } from "#lib/utils/class-narrative.ts";

// The tone of a level of a scale of `count` levels: the lowest, the ones between, and the top.
const toneOf = (index: number, count: number) => (index === count - 1 ? LevelTone.HIGH : index === 0 ? LevelTone.LOW : LevelTone.MID);

// The code of an objective in the order it is written: O1, O2, ...
export const objectiveCode = (index: number) => `O${index + 1}`;

// The students of the class at each level of an objective, for one bar.
export function objectiveLevels(subject: NarrativeSubject, objectiveId: string, students: readonly { id: string; full_name: string }[]): DistributionLevel[] {
  const own = levelNamesOf(subject);
  const names = own.length > 0 ? own : ["1", "2", "3"];
  const levels = subject.objective_levels[objectiveId] ?? {};
  const at = (level: number) => students.filter((student) => levels[student.id] === level).map((student) => ({ label: student.full_name }));
  return names.map((name, index) => ({ key: String(index + 1), label: name, tone: toneOf(index, names.length), students: at(index + 1) }));
}

// The line beside the name of a subject: who writes it, how many students, and its scale.
export function subjectMeta(subject: NarrativeSubject, students: number): string {
  const writers = subject.writers.map((writer) => writer.name).join(", ") || NarrativeReaderText.NONE_WRITTEN;
  return [`${NarrativeReaderText.WRITTEN_BY} ${writers}`, `${students} ${NarrativeReaderText.STUDENTS}`, ...(subject.scale ? [SCALE_LABEL[subject.scale]] : [])].join(" · ");
}

// The classes whose narrative of this kind waits for the person, in the order of the tracker, and where this class stands among them.
export function reviewQueue(items: readonly ReportTrackerItem[], kind: NarrativeKind, classId: string) {
  const waiting = items.filter((item) => item.kind === kind && item.report.review?.waiting_for_me);
  const index = waiting.findIndex((item) => item.class.id === classId);
  const previous = index > 0 ? waiting[index - 1]! : null;
  const next = index >= 0 ? (waiting[index + 1] ?? null) : (waiting[0] ?? null);
  const text = index >= 0 ? `${index + 1} ${NarrativeReaderText.OF} ${waiting.length} ${NarrativeReaderText.TO_REVIEW}` : `${waiting.length} ${NarrativeReaderText.TO_REVIEW}`;
  return { total: waiting.length, text, previous, next };
}

// The objectives of a subject as the reader reads them: one block, or for a subject written per religion All Religions then a block per religion with its name.
// Codes run on through the blocks.
export function readerBlocks(subject: NarrativeSubject, students: readonly StudentRow[]) {
  const numbered = subject.objectives.map((objective, index) => ({ objective, index }));
  if (!subject.by_religion) return [{ key: "all", label: null, rows: numbered }];
  const generic = { key: "all", label: ClassNarrativeText.RELIGION_TAB_ALL as string, rows: numbered.filter((row) => !row.objective.religion) };
  const perReligion = religionTabs(students, subject.objectives.map((objective) => ({ ...objective, levels: {} }))).map((tab) => ({
    key: tab.religion as string,
    label: tab.label,
    rows: numbered.filter((row) => row.objective.religion === tab.religion),
  }));
  return [generic, ...perReligion].filter((block) => block.rows.length > 0);
}
