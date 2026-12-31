import { ReviewBlock } from "#lib/constants/class-narrative.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { waitingFor } from "#lib/utils/class-narrative.ts";
import type { z } from "zod";
import {
  IepAdaptationLabel,
  IepAmountWord,
  IepConsentLabel,
  IepNeedBasisLabel,
  IepProgramSectionShort,
  IepDaysWord,
  IepProgramFieldText,
  IepProgramSectionTitle,
  IepPointStatusLabel,
  IepPointText,
  IepProgramText,
  IepWeekdayLabel,
  IepProgramStatusLabel,
  IepTeamRoleLabel,
} from "#lib/constants/copy.ts";
import {
  IepAdaptation,
  IepByTimetable,
  IepConsentDecision,
  IepDurationUnit,
  IepFrequencyPeriod,
  IepNeedBasis,
  IepProgramCommand,
  IepProgramNoteStatus,
  IepProgramSection,
  IepProgramStatus,
  IepTeamRole,
  IepWeekday,
  IEP_PROGRAM_SECTIONS,
} from "#lib/constants/iep-program.ts";
import { BadgeTone, type TableColumn } from "#lib/constants/ui.ts";
import { shortDateLabel } from "#lib/utils/school-date.ts";
import type { SelectOption } from "#lib/utils/select.ts";
import {
  consentPayloadSchema,
  goalsPayloadSchema,
  homePayloadSchema,
  identitySchema,
  measuresSchema,
  performancePayloadSchema,
  schedulePayloadSchema,
  servicesSchema,
  teamSchema,
  type IepAmount,
  type IepCatalogItem,
  type IepProgram,
  type IepProgramList,
  type IepRate,
  type IepProgramContent,
} from "#lib/validation/iep-program.ts";

export const SECTION_TITLE: Record<IepProgramSection, IepProgramSectionTitle> =
  {
    [IepProgramSection.IDENTITY]: IepProgramSectionTitle.IDENTITY,
    [IepProgramSection.TEAM]: IepProgramSectionTitle.TEAM,
    [IepProgramSection.PERFORMANCE]: IepProgramSectionTitle.PERFORMANCE,
    [IepProgramSection.SERVICES]: IepProgramSectionTitle.SERVICES,
    [IepProgramSection.GOALS]: IepProgramSectionTitle.GOALS,
    [IepProgramSection.SCHEDULE]: IepProgramSectionTitle.SCHEDULE,
    [IepProgramSection.MEASURES]: IepProgramSectionTitle.MEASURES,
    [IepProgramSection.HOME]: IepProgramSectionTitle.HOME,
    [IepProgramSection.CONSENT]: IepProgramSectionTitle.CONSENT,
  };

// The number of a section is counted from the order, so the document never skips one.
export const sectionNumber = (section: IepProgramSection) =>
  IEP_PROGRAM_SECTIONS.indexOf(section) + 1;

export const SECTION_SHORT: Record<IepProgramSection, IepProgramSectionShort> =
  {
    [IepProgramSection.IDENTITY]: IepProgramSectionShort.IDENTITY,
    [IepProgramSection.TEAM]: IepProgramSectionShort.TEAM,
    [IepProgramSection.PERFORMANCE]: IepProgramSectionShort.PERFORMANCE,
    [IepProgramSection.SERVICES]: IepProgramSectionShort.SERVICES,
    [IepProgramSection.GOALS]: IepProgramSectionShort.GOALS,
    [IepProgramSection.SCHEDULE]: IepProgramSectionShort.SCHEDULE,
    [IepProgramSection.MEASURES]: IepProgramSectionShort.MEASURES,
    [IepProgramSection.HOME]: IepProgramSectionShort.HOME,
    [IepProgramSection.CONSENT]: IepProgramSectionShort.CONSENT,
  };

// Whether a section holds something, for the index: a section left empty has a plain mark.
export function sectionFilled(
  section: IepProgramSection,
  program: IepProgram,
): boolean {
  const content = program.content;
  switch (section) {
    case IepProgramSection.IDENTITY:
      return content.IDENTITY.need_basis !== null;
    // Read from Central: filled when every role has someone.
    case IepProgramSection.TEAM:
      return program.profile.team.every((member) => member.name !== null);
    case IepProgramSection.PERFORMANCE:
      return (
        content.PERFORMANCE.strengths.length > 0 ||
        content.PERFORMANCE.needs.length > 0 ||
        content.PERFORMANCE.impacts.length > 0 ||
        content.PERFORMANCE.assessments !== ""
      );
    case IepProgramSection.SERVICES:
      return (
        content.SERVICES.subjects.length > 0 ||
        content.SERVICES.non_academic.items.length > 0 ||
        Object.values(content.SERVICES.accommodations).some(
          (list) => list.length > 0,
        )
      );
    case IepProgramSection.GOALS:
      return content.GOALS.goals.length > 0;
    case IepProgramSection.SCHEDULE:
      return content.SCHEDULE.services.length > 0;
    case IepProgramSection.MEASURES:
      return (
        content.MEASURES.methods.length > 0 ||
        content.MEASURES.communication.length > 0 ||
        content.MEASURES.other !== ""
      );
    case IepProgramSection.HOME:
      return content.HOME.items.length > 0;
    case IepProgramSection.CONSENT:
      return content.CONSENT.decision !== null;
  }
}

// "14 years 8 months".
export const ageLabel = (age: { years: number; months: number }) =>
  `${age.years} ${IepProgramText.YEARS} ${age.months} ${IepProgramText.MONTHS}`;

export const NEED_BASIS_LABEL: Record<IepNeedBasis, IepNeedBasisLabel> = {
  [IepNeedBasis.IDENTIFIED]: IepNeedBasisLabel.IDENTIFIED,
  [IepNeedBasis.NOT_FORMAL]: IepNeedBasisLabel.NOT_FORMAL,
};
export const TEAM_ROLE_LABEL: Record<IepTeamRole, IepTeamRoleLabel> = {
  [IepTeamRole.PRINCIPAL]: IepTeamRoleLabel.PRINCIPAL,
  [IepTeamRole.CLASS_TEACHER]: IepTeamRoleLabel.CLASS_TEACHER,
  [IepTeamRole.SE_TEACHER]: IepTeamRoleLabel.SE_TEACHER,
  [IepTeamRole.SE_HEAD]: IepTeamRoleLabel.SE_HEAD,
  [IepTeamRole.PARENT]: IepTeamRoleLabel.PARENT,
};
export const ADAPTATION_LABEL: Record<IepAdaptation, IepAdaptationLabel> = {
  [IepAdaptation.MODIFICATION]: IepAdaptationLabel.MODIFICATION,
  [IepAdaptation.ACCOMMODATION]: IepAdaptationLabel.ACCOMMODATION,
  [IepAdaptation.OPTION]: IepAdaptationLabel.OPTION,
};
export const CONSENT_LABEL: Record<IepConsentDecision, IepConsentLabel> = {
  [IepConsentDecision.AGREE]: IepConsentLabel.AGREE,
  [IepConsentDecision.DISAGREE]: IepConsentLabel.DISAGREE,
};
export const PROGRAM_STATUS_LABEL: Record<
  IepProgramStatus,
  IepProgramStatusLabel
> = {
  [IepProgramStatus.DRAFT]: IepProgramStatusLabel.DRAFT,
  [IepProgramStatus.IN_REVIEW]: IepProgramStatusLabel.IN_REVIEW,
  [IepProgramStatus.APPROVED]: IepProgramStatusLabel.APPROVED,
};
export const PROGRAM_STATUS_TONE: Record<IepProgramStatus, BadgeTone> = {
  [IepProgramStatus.DRAFT]: BadgeTone.NEUTRAL,
  [IepProgramStatus.IN_REVIEW]: BadgeTone.INFO,
  [IepProgramStatus.APPROVED]: BadgeTone.SUCCESS,
};

export type SemesterChoice = IepProgramList["startable"][number] & { program: IepProgramList["items"][number] | null };

// The semesters the Plan IEP can be opened for, oldest first: those that have one, and those it can be started for.
export const semesterChoices = (list: IepProgramList): SemesterChoice[] =>
  [...list.items.map((item) => ({ ...item.semester, program: item })), ...list.startable.map((semester) => ({ ...semester, program: null }))].sort((a, b) => a.start_date.localeCompare(b.start_date));

// The semester opened first: the one that holds today, else the last that has a Plan IEP, else the first it can be started for.
export const defaultSemester = (choices: readonly SemesterChoice[], today: string): SemesterChoice | null =>
  choices.find((choice) => choice.start_date <= today && today <= choice.end_date) ?? choices.findLast((choice) => choice.program !== null) ?? choices[0] ?? null;

// The state of an IEP, where a draft that came back for a revision is told apart.
export const programStatus = (program: Pick<IepProgram, "status" | "revision_requested">): { label: IepProgramStatusLabel; tone: BadgeTone } =>
  program.revision_requested ? { label: IepProgramStatusLabel.REVISION_REQUESTED, tone: BadgeTone.DANGER } : { label: PROGRAM_STATUS_LABEL[program.status], tone: PROGRAM_STATUS_TONE[program.status] };

export const semesterStatus = (choice: SemesterChoice): { label: IepProgramStatusLabel; tone: BadgeTone } =>
  choice.program ? programStatus(choice.program) : { label: IepProgramStatusLabel.NOT_STARTED, tone: BadgeTone.NEUTRAL };

export const semesterDates = (semester: { start_date: string; end_date: string }) => `${semester.start_date} ${IepProgramText.DATE_TO} ${semester.end_date}`;

// The state and the dates are in the list, since two school years both have a Semester 1.
export const semesterOptions = (choices: readonly SemesterChoice[]): SelectOption[] =>
  choices.map((choice) => ({ value: choice.id, label: choice.name, detail: `${semesterStatus(choice).label} · ${semesterDates(choice)}` }));

export const startLabel = (choice: SemesterChoice) => `${IepProgramText.START} ${choice.name}`;
export const emptyTitle = (choice: SemesterChoice) => `${IepProgramText.EMPTY_BEFORE} ${choice.name} ${IepProgramText.EMPTY_AFTER}`;

// What the SE teacher must have written before the coordinator can read it: why the IEP, and a long term goal with a short term goal.
// What a coordinator needs filled before the IEP is sent: every section but the team (read from Central) and the consent (recorded once it is
// sent), and a short term goal under every long term goal. The same rule as the server.
export function missingSections(program: IepProgram): IepProgramSection[] {
  return IEP_PROGRAM_SECTIONS.filter((section) => {
    if (
      section === IepProgramSection.TEAM ||
      section === IepProgramSection.CONSENT
    )
      return false;
    if (section === IepProgramSection.GOALS)
      return !(
        program.content.GOALS.goals.length > 0 &&
        program.content.GOALS.goals.every((goal) => goal.short_goals.length > 0)
      );
    return !sectionFilled(section, program);
  });
}

// A section the writer still has to fill before the IEP can be sent: marked on its card while the IEP is a draft they may write.
export const needsFilling = (program: IepProgram, section: IepProgramSection) =>
  program.can_write &&
  program.status === IepProgramStatus.DRAFT &&
  missingSections(program).includes(section);

// `waits` says why a command cannot be used yet.
export type ProgramCommandOffer = {
  command: IepProgramCommand;
  needsReason: boolean;
  waits?: IepProgramText;
};

// ---- The points the coordinator asks to revise

export type ProgramNote = IepProgram["notes"][number];

// A reviewer of the phase that holds the IEP (the coordinator, where the unit has no phases set) writes the points while it is with them, and sends
// them together when the revision is requested.
export const isReviewing = (program: IepProgram) =>
  program.can_review && program.status === IepProgramStatus.IN_REVIEW;

// Who a Plan IEP in review waits for, by its phase.
export const programWaitsFor = (program: IepProgram) =>
  program.status === IepProgramStatus.IN_REVIEW ? waitingFor(program.review) : null;

const REVIEW_BLOCK_NOTE: Record<ReviewBlock, IepProgramText> = {
  [ReviewBlock.NO_PHASES]: IepProgramText.NO_SIGN_OFF,
  [ReviewBlock.NO_SIGN_OFF]: IepProgramText.NO_SIGN_OFF,
  [ReviewBlock.NO_REVIEWER_LEFT]: IepProgramText.NO_REVIEWER_LEFT,
};
// Why nobody can decide on it, if so.
export const programBlockNote = (program: IepProgram) =>
  program.review.blocked ? REVIEW_BLOCK_NOTE[program.review.blocked] : null;

export const unsentNotes = (program: IepProgram) => program.notes.filter((note) => note.sent_at === null);
const unclearNotes = (program: IepProgram) => program.notes.filter((note) => note.status === IepProgramNoteStatus.UNCLEAR);
// What waits for whoever has the IEP: for the SE teacher the points to answer, for the coordinator those to send and those to reply to.
export const openNotes = (program: IepProgram, section?: IepProgramSection) =>
  program.notes.filter(
    (note) =>
      (section === undefined || note.section === section) &&
      (note.status === IepProgramNoteStatus.OPEN
        ? isReviewing(program) || note.sent_at !== null
        : note.status === IepProgramNoteStatus.UNCLEAR && isReviewing(program)),
  );
export const openNotesLabel = (count: number) =>
  `${count} ${count === 1 ? IepProgramText.REVISION_ONE : IepProgramText.REVISION_MANY}`;
export const sectionNotes = (program: IepProgram, section: IepProgramSection) =>
  program.notes.filter((note) => note.section === section);

// The points waiting to be sent, by section, as the request shows them.
export const pointsToSend = (program: IepProgram) =>
  IEP_PROGRAM_SECTIONS.map((section) => ({ section, points: unsentNotes(program).filter((note) => note.section === section) })).filter((group) => group.points.length > 0);

// Which answers a person may give to a point now.
export const pointActions = (program: IepProgram, note: ProgramNote, email: string | undefined) => {
  const reviewing = isReviewing(program);
  const unsent = note.sent_at === null;
  const answering = program.can_write && !unsent;
  return {
    edit: reviewing && unsent && note.author === email,
    remove: reviewing && unsent,
    address: answering && (note.status === IepProgramNoteStatus.OPEN || note.status === IepProgramNoteStatus.UNCLEAR),
    ask: answering && note.status === IepProgramNoteStatus.OPEN,
    reply: reviewing && note.status === IepProgramNoteStatus.UNCLEAR,
  };
};

const POINT_BADGE: Record<IepProgramNoteStatus, { label: IepPointStatusLabel; tone: BadgeTone }> = {
  [IepProgramNoteStatus.OPEN]: { label: IepPointStatusLabel.OPEN, tone: BadgeTone.DANGER },
  [IepProgramNoteStatus.RESOLVED]: { label: IepPointStatusLabel.RESOLVED, tone: BadgeTone.SUCCESS },
  [IepProgramNoteStatus.UNCLEAR]: { label: IepPointStatusLabel.UNCLEAR, tone: BadgeTone.WARNING },
  [IepProgramNoteStatus.REPLIED]: { label: IepPointStatusLabel.REPLIED, tone: BadgeTone.INFO },
  [IepProgramNoteStatus.CLOSED]: { label: IepPointStatusLabel.CLOSED, tone: BadgeTone.NEUTRAL },
};
export const pointBadge = (note: ProgramNote) => (note.sent_at === null ? { label: IepPointStatusLabel.NOT_SENT, tone: BadgeTone.NEUTRAL } : POINT_BADGE[note.status]);
export const pointMeta = (note: ProgramNote, email: string | undefined) =>
  `${note.author === email ? IepPointText.YOU : note.author} · ${note.round === null ? shortDateLabel(note.created_at.slice(0, 10)) : `${IepPointText.ROUND} ${note.round}`}`;

// The sections of the round being revised: the only ones open to the SE teacher.
export function revisedSections(program: IepProgram): IepProgramSection[] {
  const round = Math.max(0, ...program.notes.map((note) => note.round ?? 0));
  return IEP_PROGRAM_SECTIONS.filter((section) => program.notes.some((note) => note.section === section && note.round === round));
}

// What the SE teacher reads over an IEP that came back.
export function revisionNotice(program: IepProgram): string | null {
  if (!program.revision_requested || !program.can_write) return null;
  const open = openNotes(program);
  if (open.length === 0) return IepPointText.ALL_ANSWERED;
  const names = IEP_PROGRAM_SECTIONS.filter((section) => open.some((note) => note.section === section)).map((section) => SECTION_TITLE[section]);
  return `${open.length} ${open.length === 1 ? IepPointText.TO_REVISE_ONE : IepPointText.TO_REVISE_MANY} ${names.join(", ")}. ${IepPointText.RESEND}`;
}

// The buttons of the bar over an IEP that waits for the coordinator.
export function reviewCommands(program: IepProgram): ProgramCommandOffer[] {
  if (!isReviewing(program)) return [];
  const unsent = unsentNotes(program).length > 0;
  const unclear = unclearNotes(program).length > 0 ? IepProgramText.UNCLEAR_WAITS : undefined;
  return [
    { command: IepProgramCommand.APPROVE, needsReason: false, waits: unclear ?? (unsent ? IepProgramText.APPROVE_WAITS : undefined) },
    { command: IepProgramCommand.REQUEST_REVISION, needsReason: false, waits: unclear ?? (unsent ? undefined : IepProgramText.REQUEST_WAITS) },
  ];
}
// The buttons of the header. The SE teacher sends by marking the last section Done and pulls back what is not approved yet; pulled
// back with every section still Done, it is sent from here. The coordinator reopens what was approved.
export function headerCommands(program: IepProgram): ProgramCommandOffer[] {
  if (program.can_pull_back)
    return [{ command: IepProgramCommand.PULL_BACK, needsReason: false }];
  if (
    drafting(program) &&
    program.required_sections.every((section) => isSectionDone(program, section))
  )
    return [
      {
        command: IepProgramCommand.SUBMIT,
        needsReason: false,
        waits:
          openNotes(program).length > 0
            ? IepProgramText.RESEND_WAITS
            : undefined,
      },
    ];
  if (program.can_manage && program.status === IepProgramStatus.APPROVED)
    return [{ command: IepProgramCommand.REOPEN, needsReason: true }];
  return [];
}
export const programCommands = (program: IepProgram): ProgramCommandOffer[] => [
  ...reviewCommands(program),
  ...headerCommands(program),
];

// Whether the person may edit a section now: the draft by the SE teacher, the consent once the IEP has left the draft.
export const canEditSection = (
  program: IepProgram,
  section: IepProgramSection,
) =>
  section === IepProgramSection.TEAM
    ? false
    : section === IepProgramSection.CONSENT
      ? program.can_record_consent
      : program.can_write && !isSectionDone(program, section);

// ---- Done per section: the SE teacher marks each required section Done; the last one sends the IEP to the coordinator.

export const isRequired = (program: IepProgram, section: IepProgramSection) =>
  program.required_sections.includes(section);
export const isSectionDone = (
  program: IepProgram,
  section: IepProgramSection,
) => program.done_sections.includes(section);
const drafting = (program: IepProgram) =>
  program.can_write && program.status === IepProgramStatus.DRAFT;

// Done is offered on a required section still open; it is on only once the section holds what the coordinator needs.
export const offersDone = (program: IepProgram, section: IepProgramSection) =>
  drafting(program) &&
  isRequired(program, section) &&
  !isSectionDone(program, section);
// Why Done cannot be used yet: the section is not filled, or a point is not answered, on it or, for the Done that sends, on any section.
export function doneWaits(
  program: IepProgram,
  section: IepProgramSection,
): IepProgramText | undefined {
  if (missingSections(program).includes(section))
    return IepProgramText.INCOMPLETE_HINT;
  if (openNotes(program, section).length > 0) return IepProgramText.DONE_WAITS;
  return isLastRequired(program, section) && openNotes(program).length > 0
    ? IepProgramText.SEND_WAITS
    : undefined;
}
export const canMarkDone = (program: IepProgram, section: IepProgramSection) =>
  offersDone(program, section) && doneWaits(program, section) === undefined;
export const canReopenSection = (
  program: IepProgram,
  section: IepProgramSection,
) => drafting(program) && isSectionDone(program, section) && (!program.revision_requested || revisedSections(program).includes(section));
// The section is the only required one still open, so marking it Done sends the IEP.
export const isLastRequired = (
  program: IepProgram,
  section: IepProgramSection,
) => {
  const open = program.required_sections.filter(
    (item) => !program.done_sections.includes(item),
  );
  return open.length === 1 && open[0] === section;
};
export const doneCount = (program: IepProgram) =>
  program.required_sections.filter((item) =>
    program.done_sections.includes(item),
  ).length;
export const progressLabel = (program: IepProgram) =>
  `${doneCount(program)} ${IepProgramText.OF} ${program.required_sections.length} ${IepProgramText.REQUIRED_DONE}`;
export const positionLabel = (section: IepProgramSection) =>
  `${sectionNumber(section)} ${IepProgramText.OF} ${IEP_PROGRAM_SECTIONS.length} · ${SECTION_TITLE[section]}`;

// What the list of sections says of one: a point that waits first, else Done.
function sectionMark(program: IepProgram, section: IepProgramSection) {
  const open = openNotes(program, section).length;
  if (open > 0)
    return { label: openNotesLabel(open), tone: BadgeTone.DANGER as const };
  return isSectionDone(program, section)
    ? { label: IepProgramText.DONE_BADGE, tone: BadgeTone.SUCCESS as const }
    : undefined;
}

// The list of sections behind the position in the footer: each with its number, the one looked at, and its mark.
export const sectionChoices = (
  program: IepProgram,
  active: IepProgramSection,
) =>
  IEP_PROGRAM_SECTIONS.map((section) => ({
    section,
    label: `${sectionNumber(section)}. ${SECTION_TITLE[section]}`,
    current: section === active,
    mark: sectionMark(program, section),
  }));

// The choices of a list: the items that are on, and any label the IEP already holds that was taken off, so it stays a choice.
export function catalogOptions(
  items: readonly IepCatalogItem[],
  held: readonly string[] = [],
): { value: string; label: string; retired: boolean }[] {
  const active = items
    .filter((item) => item.is_active)
    .map((item) => ({ value: item.label, label: item.label, retired: false }));
  const known = new Set(active.map((item) => item.value.toLowerCase()));
  const retired = held
    .filter((label) => !known.has(label.toLowerCase()))
    .map((label) => ({ value: label, label, retired: true }));
  return [...active, ...retired];
}

type SectionData<S extends IepProgramSection> = IepProgramContent[S];

const oneLine = (value: string) => value.replace(/\s*[\r\n]+\s*/g, " ").trim();
// The words for a line that is longer than it may be, as one written before the limit was lowered; else nothing.
export const lengthError = (value: string, max: number): string | undefined =>
  value.trim().length > max ? IepProgramFieldText.LENGTH_ERROR : undefined;

// The three kinds of accommodation, in the order of the school's form.
export const ACCOMMODATION_KINDS = [
  { key: "instructional", label: IepProgramFieldText.INSTRUCTIONAL },
  { key: "environment", label: IepProgramFieldText.ENVIRONMENT },
  { key: "assessment", label: IepProgramFieldText.ASSESSMENT },
] as const;
export type AccommodationKind = (typeof ACCOMMODATION_KINDS)[number]["key"];

const sameWords = (one: string, other: string) => one.trim().toLowerCase() === other.trim().toLowerCase();
export const isListed = (items: readonly string[], value: string) => items.some((item) => sameWords(item, value));
// The words for a row that says what a row above it says; else nothing.
export const duplicateError = (items: readonly string[], index: number): string | undefined =>
  items[index]!.trim() !== "" && isListed(items.slice(0, index), items[index]!) ? IepProgramFieldText.DUPLICATE_ERROR : undefined;
// The subjects of the class that are not in the plan yet.
export const subjectsLeft = (classSubjects: readonly { id: string; name: string }[], chosen: readonly { subject_id: string | null; subject: string }[]) =>
  chosen.length >= LIMITS.IEP_PROGRAM_SUBJECTS_MAX ? [] : classSubjects.filter((row) => !chosen.some((entry) => entry.subject_id === row.id || sameWords(entry.subject, row.name)));

// The copy a person edits, so Cancel throws away what was typed and the saved section stays as it was.
export const draftOf = <S extends IepProgramSection>(
  content: IepProgramContent,
  section: S,
): SectionData<S> => {
  const draft = JSON.parse(JSON.stringify(content[section])) as SectionData<S>;
  // The assessments were once a longer text of many lines; they are now written on one.
  if (section === IepProgramSection.PERFORMANCE) {
    const performance = draft as IepProgramContent["PERFORMANCE"];
    performance.assessments = oneLine(performance.assessments);
  }
  // The learning expectations are one form, there to be written; left blank it is not sent.
  if (section === IepProgramSection.GOALS) {
    const goals = draft as IepProgramContent["GOALS"];
    if (goals.learning.length === 0) goals.learning.push(emptyExpectation());
  }
  return draft;
};

type GoalDraft = IepProgramContent["GOALS"]["goals"][number];
type LearningDraft = IepProgramContent["GOALS"]["learning"][number];
type ShortGoalDraft = GoalDraft["short_goals"][number];

const shortGoalPayload = ({ id, statement, strategies }: ShortGoalDraft) => ({ id, statement, strategies });
const goalPayload = ({ id, statement, short_goals }: GoalDraft) => ({ id, statement, short_goals: short_goals.map(shortGoalPayload) });
const isBlank = (item: LearningDraft) => item.expectation.trim() === "" && item.strategies.length === 0 && item.assessments.length === 0;

const goalShape = goalsPayloadSchema.shape.goals.element;
const shortGoalShape = goalShape.shape.short_goals.element;
const strategyShape = shortGoalShape.shape.strategies.element;
// What holds Save back, level by level, so the form can point at it.
export const isGoalFinished = (goal: GoalDraft) => goalShape.safeParse(goalPayload(goal)).success;
export const isShortGoalFinished = (short: ShortGoalDraft) => shortGoalShape.safeParse(shortGoalPayload(short)).success;
export const isStrategyFinished = (strategy: ShortGoalDraft["strategies"][number]) => strategyShape.safeParse(strategy).success;
export const isLearningFinished = (learning: readonly LearningDraft[]) => goalsPayloadSchema.shape.learning.safeParse(learning.filter((item) => !isBlank(item))).success;
// "Still to finish before Save: Goal 2, Learning Expectations", or nothing when Save has all it needs.
export function goalsToFinish(draft: IepProgramContent["GOALS"]): string | undefined {
  const names: string[] = draft.goals.flatMap((goal, index) => (isGoalFinished(goal) ? [] : [goalTabLabel(index)]));
  if (!isLearningFinished(draft.learning)) names.push(IepProgramFieldText.LEARNING);
  return names.length > 0 ? `${IepProgramText.TO_FINISH} ${names.join(", ")}` : undefined;
}

type ServiceDraft = IepProgramContent["SCHEDULE"]["services"][number];

export const isServiceFinished = (service: ServiceDraft) => schedulePayloadSchema.shape.services.element.safeParse(service).success;
export const isHomeItemFinished = (item: IepProgramContent["HOME"]["items"][number]) => homePayloadSchema.shape.items.element.safeParse(item).success;
// The rows of a list that still hold Save back, by their number.
const toFinish = (name: IepProgramFieldText, finished: boolean[]) => stillToFinish(finished.flatMap((done, index) => (done ? [] : [`${name} ${index + 1}`])));
const stillToFinish = (names: string[]): string | undefined => (names.length > 0 ? `${IepProgramText.TO_FINISH} ${names.join(", ")}` : undefined);
export const servicesToFinish = (draft: IepProgramContent["SCHEDULE"]) => toFinish(IepProgramFieldText.SERVICE, draft.services.map(isServiceFinished));
export const homeToFinish = (draft: IepProgramContent["HOME"]) => toFinish(IepProgramFieldText.ITEM, draft.items.map(isHomeItemFinished));
// The parts of the consent not given yet: it is recorded whole.
export function consentToFinish(draft: IepProgramContent["CONSENT"]): string | undefined {
  const { decision, name, date } = consentPayloadSchema.shape;
  return stillToFinish([
    ...(decision.safeParse(draft.decision).success ? [] : [IepProgramFieldText.DECISION]),
    ...(name.safeParse(draft.name).success ? [] : [IepProgramFieldText.FULL_NAME]),
    ...(date.safeParse(draft.date).success ? [] : [IepProgramFieldText.DATE]),
  ]);
}

export type SupportKind = IepAdaptation.MODIFICATION | IepAdaptation.ACCOMMODATION;
export const SUPPORT_LABEL: Record<SupportKind, IepProgramFieldText> = {
  [IepAdaptation.MODIFICATION]: IepProgramFieldText.MODIFICATION,
  [IepAdaptation.ACCOMMODATION]: IepProgramFieldText.ACCOMMODATION,
};

// What Services states for a modification or an accommodation: the subjects and the services marked with it, and for an accommodation the three lists too.
export function supportStated(services: IepProgramContent["SERVICES"], kind: SupportKind): { title: string; items: { label: string }[] }[] {
  const marked = (rows: { name: string; adaptation: IepAdaptation | null }[]) => rows.filter((row) => row.adaptation === kind).map((row) => row.name);
  const groups: [string, readonly string[]][] = [
    [IepProgramFieldText.ACADEMIC, marked(services.subjects.map((row) => ({ name: row.subject, adaptation: row.adaptation })))],
    [IepProgramFieldText.NON_ACADEMIC, marked(services.non_academic.items.map((row) => ({ name: row.item, adaptation: row.adaptation })))],
    ...(kind === IepAdaptation.ACCOMMODATION ? ACCOMMODATION_KINDS.map(({ key, label }): [string, readonly string[]] => [label, services.accommodations[key]]) : []),
  ];
  return groups.filter(([, items]) => items.length > 0).map(([title, items]) => ({ title, items: items.map((label) => ({ label })) }));
}

// The lines of one list that another does not have yet, as many as still fit in it.
export const linesToCopy = (from: readonly string[], into: readonly string[]) => from.filter((line) => !isListed(into, line)).slice(0, Math.max(0, LIMITS.IEP_PROGRAM_ITEMS_MAX - into.length));

// A `support` fact is read from Services, so it has no words of its own.
export type ServiceFact = { label: IepProgramFieldText; value: string; wide: boolean; support?: SupportKind };

// A scheduled service as it is read on the page: what was not set is left out, and the focus takes the whole width.
export function serviceFacts(service: ServiceDraft): ServiceFact[] {
  const facts: ServiceFact[] = [
    { label: IepProgramFieldText.DAYS, value: daysLabel(service.days), wide: false },
    { label: IepProgramFieldText.DURATION, value: amountLabel(service.duration), wide: false },
    { label: IepProgramFieldText.FREQUENCY, value: rateLabel(service.frequency), wide: false },
    { label: IepProgramFieldText.LOCATION, value: service.location, wide: false },
    ...(service.modification ? [{ label: IepProgramFieldText.MODIFICATION, value: "", wide: false, support: IepAdaptation.MODIFICATION as const }] : []),
    ...(service.accommodation ? [{ label: IepProgramFieldText.ACCOMMODATION, value: "", wide: false, support: IepAdaptation.ACCOMMODATION as const }] : []),
    { label: IepProgramFieldText.FOCUS, value: service.focus, wide: true },
  ];
  return facts.filter((fact) => fact.support !== undefined || fact.value !== "");
}

// What is sent: the section without the numbers the server counts.
export function payloadOf(
  section: IepProgramSection,
  draft: IepProgramContent[IepProgramSection],
): unknown {
  if (section !== IepProgramSection.GOALS) return draft;
  const goals = draft as IepProgramContent[IepProgramSection.GOALS];
  return {
    learning: goals.learning.filter((item) => !isBlank(item)),
    goals: goals.goals.map(goalPayload),
  };
}

const PAYLOAD_SCHEMA: Record<IepProgramSection, z.ZodType> = {
  [IepProgramSection.IDENTITY]: identitySchema,
  [IepProgramSection.TEAM]: teamSchema,
  [IepProgramSection.PERFORMANCE]: performancePayloadSchema,
  [IepProgramSection.SERVICES]: servicesSchema,
  [IepProgramSection.GOALS]: goalsPayloadSchema,
  [IepProgramSection.SCHEDULE]: schedulePayloadSchema,
  [IepProgramSection.MEASURES]: measuresSchema,
  [IepProgramSection.HOME]: homePayloadSchema,
  [IepProgramSection.CONSENT]: consentPayloadSchema,
};

// The same checks as the server, with the same limits.
export const isSectionValid = (
  section: IepProgramSection,
  draft: IepProgramContent[IepProgramSection],
) => PAYLOAD_SCHEMA[section].safeParse(payloadOf(section, draft)).success;

// The second number of a range cannot be less than the first: the words for the box when it is, else nothing.
export const rangeError = (
  from: number | null | undefined,
  to: number | null | undefined,
): string | undefined =>
  from != null && to != null && to < from
    ? IepProgramFieldText.RANGE_ERROR
    : undefined;

export const newId = () => crypto.randomUUID();
export const emptyStrategy = () => ({ title: "", description: "" });
export const emptyShortGoal = () => ({
  id: newId(),
  number: "",
  statement: "",
  strategies: [] as { title: string; description: string }[],
});
export const emptyGoal = () => ({
  id: newId(),
  number: "",
  statement: "",
  short_goals: [] as ReturnType<typeof emptyShortGoal>[],
});
export const RELATION_LABEL = {
  FATHER: "Father",
  MOTHER: "Mother",
  GUARDIAN: "Guardian",
} as const;
// The parents as the identity of the document names them: "Bimo Wiratama (Father), Laras Wiratama (Mother)".
export const parentsLabel = (
  parents: readonly {
    name: string;
    relationship: keyof typeof RELATION_LABEL | null;
  }[],
) =>
  parents
    .map((parent) =>
      parent.relationship
        ? `${parent.name} (${RELATION_LABEL[parent.relationship]})`
        : parent.name,
    )
    .join(", ");
export const emptyStrength = (area: string) => ({ area, text: "" });
export const emptyNeed = (area: string) => ({ area, text: "" });
export const emptyImpact = (area: string) => ({ area, text: "" });
// The first area of the list not yet in the rows, for a new row; none when every area is taken.
export const freeArea = (
  options: readonly { value: string }[],
  taken: readonly { area: string }[],
) =>
  options.find(
    (option) =>
      !taken.some(
        (item) => item.area.toLowerCase() === option.value.toLowerCase(),
      ),
  )?.value;
export const emptyService = () => ({
  name: "",
  days: [] as IepWeekday[],
  modification: false,
  accommodation: false,
  duration: null as IepAmount | IepByTimetable | null,
  frequency: null as IepRate | IepByTimetable | null,
  location: "",
  focus: "",
});
export const emptyHomeItem = () => ({ title: "", text: "" });
export const emptyExpectation = () => ({
  expectation: "",
  strategies: [] as string[],
  assessments: [] as string[],
});

const UNIT_WORDS: Record<IepDurationUnit, [IepAmountWord, IepAmountWord]> = {
  [IepDurationUnit.MINUTES]: [IepAmountWord.MINUTE, IepAmountWord.MINUTES],
  [IepDurationUnit.HOURS]: [IepAmountWord.HOUR, IepAmountWord.HOURS],
  [IepDurationUnit.DAYS]: [IepAmountWord.DAY, IepAmountWord.DAYS],
};
const PERIOD_WORDS: Record<IepFrequencyPeriod, [IepAmountWord, IepAmountWord]> =
  {
    [IepFrequencyPeriod.DAY]: [IepAmountWord.DAY, IepAmountWord.DAYS],
    [IepFrequencyPeriod.WEEK]: [IepAmountWord.WEEK, IepAmountWord.WEEKS],
    [IepFrequencyPeriod.MONTH]: [IepAmountWord.MONTH, IepAmountWord.MONTHS],
  };

// "10 to 30 minutes", "1 hour"; empty while nothing is chosen.
export function amountLabel(amount: IepAmount | IepByTimetable | null): string {
  if (!amount) return "";
  if (amount === IepByTimetable.TIMETABLE)
    return IepProgramFieldText.AS_TIMETABLE;
  const last = amount.to ?? amount.from;
  const range =
    amount.to === null
      ? `${amount.from}`
      : `${amount.from} ${IepAmountWord.TO} ${amount.to}`;
  return `${range} ${UNIT_WORDS[amount.unit][last === 1 ? 0 : 1]}`;
}

// "2 to 3 times per week", "1 time per 2 weeks"; empty while nothing is chosen.
export function rateLabel(rate: IepRate | IepByTimetable | null): string {
  if (!rate) return "";
  if (rate === IepByTimetable.TIMETABLE)
    return IepProgramFieldText.AS_TIMETABLE;
  const last = rate.times_to ?? rate.times_from;
  const times =
    rate.times_to === null
      ? `${rate.times_from}`
      : `${rate.times_from} ${IepAmountWord.TO} ${rate.times_to}`;
  const period =
    rate.every === 1
      ? PERIOD_WORDS[rate.per][0]
      : `${rate.every} ${PERIOD_WORDS[rate.per][1]}`;
  return `${times} ${last === 1 ? IepAmountWord.TIME : IepAmountWord.TIMES} ${IepAmountWord.PER} ${period}`;
}

// A whole number from what was typed, or null when it is empty or not one.
export const parseWhole = (text: string): number | null =>
  /^\d{1,4}$/.test(text.trim()) && Number(text) > 0 ? Number(text) : null;

export const WEEKDAYS = Object.values(IepWeekday);

// The days of a service in words: "Every Friday", "Monday to Friday" for three or more in a row, else the days one after the other.
export function daysLabel(days: readonly IepWeekday[]): string {
  const chosen = WEEKDAYS.filter((day) => days.includes(day));
  if (chosen.length === 0) return "";
  if (chosen.length === 1)
    return `${IepDaysWord.EVERY} ${IepWeekdayLabel[chosen[0]!]}`;
  const first = WEEKDAYS.indexOf(chosen[0]!);
  const inARow = chosen.every(
    (day, index) => WEEKDAYS.indexOf(day) === first + index,
  );
  if (inARow && chosen.length >= 3)
    return `${IepWeekdayLabel[chosen[0]!]} ${IepDaysWord.TO} ${IepWeekdayLabel[chosen.at(-1)!]}`;
  return chosen.map((day) => IepWeekdayLabel[day]).join(", ");
}

// The table of the short term goals of one long term goal, as the school's document has it: the number, the goal and its strategies.
export function shortGoalColumns(withActions: boolean): TableColumn[] {
  return [
    { key: "number", label: IepProgramText.NO, width: "8%" },
    {
      key: "statement",
      label: IepProgramFieldText.SHORT_GOAL,
      width: withActions ? "40%" : "42%",
    },
    { key: "strategies", label: IepProgramText.STRATEGIES },
    ...(withActions
      ? [
          {
            key: "actions",
            label: "",
            accessibleLabel: IepProgramText.SHORT_GOAL_ACTIONS,
            width: "3rem",
          },
        ]
      : []),
  ];
}

// The tab of a long term goal: its place in the list.
export const goalTabLabel = (index: number) => `${IepProgramFieldText.GOAL} ${index + 1}`;
export const LEARNING_TAB = "learning";
// The tabs of the annual goals: one for each long term goal, or one for them all while there is none, then the learning expectations.
// While they are edited a dot marks the ones that hold Save back.
export const goalTabs = (content: IepProgramContent["GOALS"], editing: boolean, panelId: string) => [
  ...(content.goals.length > 0
    ? content.goals.map((goal, index) => ({ value: String(index), label: goalTabLabel(index), dot: editing && !isGoalFinished(goal), panelId }))
    : [{ value: "0", label: IepProgramFieldText.LONG_GOALS as string, dot: false, panelId }]),
  { value: LEARNING_TAB, label: IepProgramFieldText.LEARNING as string, dot: editing && !isLearningFinished(content.learning), panelId, divided: true },
];
export const strategyCount = (count: number) => `${count} ${count === 1 ? IepProgramText.STRATEGY_ONE : IepProgramText.STRATEGY_MANY}`;
// The row open in a list after one is taken out: the same row still, or none when it was that one.
export const openAfterRemoval = (open: number, removed: number) => (open === removed ? -1 : open > removed ? open - 1 : open);

// The progress of the sections is told while the SE teacher still marks them.
export const showsProgress = (program: IepProgram) =>
  program.status === IepProgramStatus.DRAFT && program.can_write;
