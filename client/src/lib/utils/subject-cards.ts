import { ClassReportText, MidReportText, PeriodKind, ReportPillar, SCALE_LABEL, SCALE_LEVEL_NAMES } from "#lib/constants/class-report.ts";
import { classMidReportStudentRoute, classMonthlyReportStudentRoute, classNarrativeRoute } from "#lib/constants/routes.ts";
import { midActivityItems, midActivityProgress, midSectionId } from "#lib/utils/mid-report.ts";
import { reportSectionId, reportSubjectProgress, sectionReady } from "#lib/utils/class-report.ts";
import type { ReportOverview, ReportSection } from "#lib/validation/class-report.ts";
import type { MidOverview, MidReport } from "#lib/validation/mid-report.ts";

// What a card of a subject (or an activity) of a class report shows, the same for every kind of report: the report builds it, the card only draws it.
export type SubjectCardData = {
  id: string;
  name: string;
  pillar: ReportPillar | null;
  // The person writes it.
  can_write: boolean;
  homeroom_held: boolean;
  // What the card says is written, and whether it is.
  ready: { label: string; ok: boolean };
  // The scale the subject is marked on, for the kinds of report that mark on one.
  scale: { label: string; levels: readonly string[] } | null;
  writers: { person_id: string; name: string }[];
  progress: { done: number; partial: number; total: number; openStudentId: string | null; openStudentName: string };
  // Where each student's part is written: the report of a student at the part of this subject.
  hrefOf: (studentId: string) => string;
  linkLabels: { write: string; open: string };
  // Where the subject is written when the narrative writes it: a card with one goes there, not to a student.
  narrativeHref: string | null;
};

const LINKS = { write: ClassReportText.WRITE_FOR, open: ClassReportText.OPEN_FOR };
// Every subject but a Passion one is written by the narrative.
const writtenByNarrative = (pillar: ReportPillar | null) => pillar !== ReportPillar.PASSION;
const LEVEL_LINKS = { write: ClassReportText.MARK_LEVELS_FOR, open: ClassReportText.OPEN_FOR };

export const monthlyCards = (sections: readonly ReportSection[], overview: ReportOverview, classId: string): SubjectCardData[] =>
  sections.map((section) => ({
    id: section.subject.id,
    name: section.subject.name,
    pillar: section.subject.pillar,
    can_write: section.can_write,
    homeroom_held: section.homeroom_held,
    ready: { label: ClassReportText.FOCUS_SAVED, ok: sectionReady(section) },
    scale: { label: SCALE_LABEL[section.scale], levels: SCALE_LEVEL_NAMES[section.scale] },
    writers: section.writers,
    progress: reportSubjectProgress(overview, section.subject.id),
    hrefOf: (studentId) => `${classMonthlyReportStudentRoute(classId, studentId, overview.month)}#${reportSectionId(section.subject.id)}`,
    // The narrative writes the subject until it is approved; then only the levels of the students are left for the report.
    linkLabels: writtenByNarrative(section.subject.pillar) ? LEVEL_LINKS : LINKS,
    narrativeHref: writtenByNarrative(section.subject.pillar) && !overview.narrative_approved ? classNarrativeRoute(classId, { month: overview.month }) : null,
  }));

export const midCards = (pillars: MidReport["pillars"], overview: MidOverview, classId: string, semesterId: string, kind: PeriodKind = PeriodKind.MID_SEMESTER): SubjectCardData[] =>
  midActivityItems(pillars).map((activity) => ({
    id: activity.subject.id,
    name: activity.subject.name,
    pillar: activity.pillar,
    can_write: activity.can_write,
    homeroom_held: activity.homeroom_held,
    ready: { label: MidReportText.FOCUS_BADGE, ok: activity.learning_focus.trim() !== "" },
    scale: null,
    writers: activity.writers,
    progress: midActivityProgress(overview, activity.subject.id),
    hrefOf: (studentId) => `${classMidReportStudentRoute(classId, studentId, semesterId, kind)}#${midSectionId(activity.subject.id)}`,
    linkLabels: LINKS,
    narrativeHref: writtenByNarrative(activity.pillar) ? classNarrativeRoute(classId, { kind, semester: semesterId }) : null,
  }));
