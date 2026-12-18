import { NO_PILLAR_LABEL, PILLAR_LABEL, ReportPillar, ReportScale, ReportSectionsText } from "#lib/constants/class-report.ts";
import { TableAlignment, type TableColumn } from "#lib/constants/ui.ts";
import type { GradeSection, SaveGradeSection, SetupGrade } from "#lib/validation/class-report.ts";

export enum SectionColumn {
  SECTION = "section",
  COVERS = "covers",
  SCALE = "scale",
  BY_RELIGION = "by-religion",
  ACTIONS = "actions",
}

export const sectionColumns: readonly TableColumn[] = [
  { key: SectionColumn.SECTION, label: ReportSectionsText.SECTION },
  { key: SectionColumn.COVERS, label: ReportSectionsText.COVERS, align: TableAlignment.CENTER, width: "7rem" },
  { key: SectionColumn.SCALE, label: ReportSectionsText.SCALE },
  { key: SectionColumn.BY_RELIGION, label: ReportSectionsText.BY_RELIGION, align: TableAlignment.CENTER, width: "8rem" },
  { key: SectionColumn.ACTIONS, label: "", accessibleLabel: ReportSectionsText.ACTIONS, width: "10rem" },
];

type PillarSubject = { id: string; name: string; pillar: ReportPillar | null };

// Subjects in the order of the pillars, those with none last, each pillar by name.
export function byPillar<T extends PillarSubject>(subjects: readonly T[]): { pillar: ReportPillar | null; title: string; subjects: T[] }[] {
  const order: (ReportPillar | null)[] = [...Object.values(ReportPillar), null];
  return order.flatMap((pillar) => {
    const inPillar = subjects.filter((subject) => subject.pillar === pillar).sort((a, b) => a.name.localeCompare(b.name));
    return inPillar.length === 0 ? [] : [{ pillar, title: pillar === null ? NO_PILLAR_LABEL : PILLAR_LABEL[pillar], subjects: inPillar }];
  });
}

// What the count of Covers opens: the subjects under their pillars.
export const coversGroups = (section: GradeSection) => byPillar(section.subjects).map((group) => ({ title: group.title, items: group.subjects.map((subject) => ({ label: subject.name })) }));

// A section with no subject is written by the homeroom teachers.
export const coversLabel = (section: GradeSection) => (section.subjects.length === 0 ? ReportSectionsText.HOMEROOM : String(section.subjects.length));

export const emptySectionForm = (): SaveGradeSection => ({ name: "", scale: ReportScale.BEGINNER, by_religion: false, subject_ids: [] });

export const sectionFormOf = (section: GradeSection): SaveGradeSection => ({ name: section.name, scale: section.scale, by_religion: section.by_religion, subject_ids: section.subjects.map((subject) => subject.id) });

const sameIds = (left: readonly string[], right: readonly string[]) => left.length === right.length && left.every((id) => right.includes(id));

export const sectionFormChanged = (form: SaveGradeSection, from: SaveGradeSection) =>
  form.name.trim() !== from.name.trim() || form.scale !== from.scale || form.by_religion !== from.by_religion || !sameIds(form.subject_ids, from.subject_ids);

// The name is taken by another section of the grade, whatever its case and spaces.
const keyOf = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();
export const sectionNameTaken = (name: string, sections: readonly GradeSection[], exceptId: string | null) => sections.some((row) => row.id !== exceptId && keyOf(row.name) === keyOf(name));

// The ids of the sections with one moved a step up (-1) or down (1); the same list when it cannot move.
export function movedIds(sections: readonly GradeSection[], id: string, step: -1 | 1): string[] {
  const ids = sections.map((row) => row.id);
  const from = ids.indexOf(id);
  const to = from + step;
  if (from < 0 || to < 0 || to >= ids.length) return ids;
  [ids[from], ids[to]] = [ids[to]!, ids[from]!];
  return ids;
}

// The subjects a section can cover: those of the grade from Central.
export const coverableSubjects = (grade: SetupGrade | null): PillarSubject[] => (grade?.subjects ?? []).map((subject) => ({ id: subject.id, name: subject.name, pillar: subject.pillar }));

export enum CoverColumn {
  COVERED = "covered",
  SUBJECT = "subject",
  PILLAR = "pillar",
}

export const coverColumns: readonly TableColumn[] = [
  { key: CoverColumn.COVERED, label: "", accessibleLabel: ReportSectionsText.COVERED, align: TableAlignment.CENTER, width: "3rem" },
  { key: CoverColumn.SUBJECT, label: ReportSectionsText.SUBJECT },
  { key: CoverColumn.PILLAR, label: ReportSectionsText.PILLAR },
];

// A subject of the grade a section can cover, in the order of the pillars, with the name of its pillar.
export type CoverRow = PillarSubject & { pillarLabel: string };

export const coverRows = (grade: SetupGrade | null): CoverRow[] =>
  byPillar(coverableSubjects(grade)).flatMap((group) => group.subjects.map((subject) => ({ ...subject, pillarLabel: group.title })));

export const coverSearchTexts = (row: CoverRow) => [row.name, row.pillarLabel];
