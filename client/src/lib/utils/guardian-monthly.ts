import { NARRATIVE_PART_LABEL, NarrativePart } from "#lib/constants/class-narrative.ts";
import { ClassReportText } from "#lib/constants/class-report.ts";
import { GuardianReadingText } from "#lib/constants/copy.ts";
import { GuardianReadingSection } from "#lib/constants/guardian.ts";
import { orderedPhotos } from "#lib/utils/class-report-photos.ts";
import { sheetTables } from "#lib/utils/class-report-sheet.ts";
import { composeLearningFocus, flowingParagraphs, readsAsOneText } from "#lib/utils/learning-focus.ts";
import type { ReportPhoto, ReportSheet } from "#lib/validation/class-report.ts";

// The monthly report as a family reads it on a screen: each part of the narrative a heading and its paragraphs, the objectives of each subject
// a numbered list with the level the child reached. The sheet and the PDF stay as they are, for paper.

export enum LevelTone {
  FIRST = "first",
  SECOND = "second",
  THIRD = "third",
}

const TONES = [LevelTone.FIRST, LevelTone.SECOND, LevelTone.THIRD] as const;

export type ReadingLevel = { label: string; tone: LevelTone };
export type ReadingObjective = { id: string; number: number; text: string; level: ReadingLevel | null };
export type ReadingSubject = { name: string; objectives: ReadingObjective[] };
export type ReadingScale = { levels: ReadingLevel[]; subjects: ReadingSubject[] };
export type ReadingPoint = { id: GuardianReadingSection; title: string; paragraphs: string[] };
export type MonthlyReading = { points: ReadingPoint[]; scales: ReadingScale[]; photos: ReportPhoto[] };
export type ReadingLink = { id: GuardianReadingSection; label: string };

// "1 Exploring": the number of the level and its name, as the teachers say it.
const levelOf = (names: readonly string[], index: number): ReadingLevel => ({ label: `${index + 1} ${names[index]}`, tone: TONES[index] ?? LevelTone.FIRST });
const joined = (text: string) => flowingParagraphs(text).join(" ");

function focusParagraphs(sheet: ReportSheet): string[] {
  // A month without a general focus (the months before it) reads each subject's focus as its own paragraph, named.
  const blocks = composeLearningFocus(sheet.focus_general ?? "", sheet.subjects.map((entry) => ({ name: entry.subject.name, focus: entry.focus })));
  if (readsAsOneText(sheet.focus_general)) return blocks.flatMap((block) => flowingParagraphs(block.text));
  return blocks.map((block) => (block.label ? `${block.label}: ${joined(block.text)}` : joined(block.text)));
}

// The highlights of the student, one text across the subjects, then what a subject wrote on its own (the copies kept before, and Passion).
function highlightParagraphs(sheet: ReportSheet): string[] {
  const own = sheet.subjects.filter((entry) => entry.highlight.trim() !== "").map((entry) => `${entry.subject.name}: ${joined(entry.highlight)}`);
  return [...flowingParagraphs(sheet.highlights ?? ""), ...own];
}

export function monthlyReading(sheet: ReportSheet): MonthlyReading {
  const points: ReadingPoint[] = [
    { id: GuardianReadingSection.FOCUS, title: ClassReportText.LEARNING_FOCUS, paragraphs: focusParagraphs(sheet) },
    { id: GuardianReadingSection.HIGHLIGHTS, title: NARRATIVE_PART_LABEL[NarrativePart.HIGHLIGHTS], paragraphs: highlightParagraphs(sheet) },
    { id: GuardianReadingSection.AREAS_OF_GROWTH, title: NARRATIVE_PART_LABEL[NarrativePart.AREAS_OF_GROWTH], paragraphs: flowingParagraphs(sheet.areas_of_growth) },
    { id: GuardianReadingSection.GOALS_NEXT_MONTH, title: NARRATIVE_PART_LABEL[NarrativePart.GOALS_NEXT_MONTH], paragraphs: flowingParagraphs(sheet.goals_next_month) },
    { id: GuardianReadingSection.CLASSROOM_SUPPORT, title: NARRATIVE_PART_LABEL[NarrativePart.CLASSROOM_SUPPORT], paragraphs: flowingParagraphs(sheet.classroom_support) },
    { id: GuardianReadingSection.PARENTAL_SUPPORT, title: NARRATIVE_PART_LABEL[NarrativePart.PARENTAL_SUPPORT], paragraphs: flowingParagraphs(sheet.parental_support) },
    { id: GuardianReadingSection.CLOSING, title: NARRATIVE_PART_LABEL[NarrativePart.CLOSING], paragraphs: flowingParagraphs(sheet.closing) },
  ].filter((point) => point.paragraphs.length > 0);
  const scales = sheetTables(sheet).map((table) => ({
    levels: table.levels.map((_, index) => levelOf(table.levels, index)),
    subjects: table.subjects.map((subject) => ({
      name: subject.name,
      objectives: subject.objectives.map((objective, index) => ({ id: objective.id, number: index + 1, text: joined(objective.text), level: objective.level ? levelOf(table.levels, objective.level - 1) : null })),
    })),
  }));
  return { points, scales, photos: orderedPhotos(sheet.photos) };
}

// A tab for each part the page has, in order: a part with nothing in it has none.
export function readingSections(reading: MonthlyReading, withPhotos: boolean): ReadingLink[] {
  const links: ReadingLink[] = reading.points.map((point) => ({ id: point.id, label: point.title }));
  if (reading.scales.length > 0) links.push({ id: GuardianReadingSection.OBJECTIVES, label: GuardianReadingText.OBJECTIVES });
  if (withPhotos && reading.photos.length > 0) links.push({ id: GuardianReadingSection.PHOTOS, label: GuardianReadingText.PHOTOS });
  return links;
}

// The part being read: the last whose top has passed the line under the top of the window, else the first. At the end of the page, the last.
export function activeSection(tops: readonly { id: GuardianReadingSection; top: number }[], line: number, atEnd: boolean): GuardianReadingSection | null {
  if (tops.length === 0) return null;
  if (atEnd) return tops[tops.length - 1]!.id;
  let active = tops[0]!.id;
  for (const entry of tops) if (entry.top <= line) active = entry.id;
  return active;
}

// The part a link to the page names ("#learning-objectives"), if the page has it.
export function sectionOfHash(hash: string, links: readonly ReadingLink[]): GuardianReadingSection | null {
  const id = decodeURIComponent(hash.replace(/^#/, ""));
  return links.find((link) => link.id === id)?.id ?? null;
}
