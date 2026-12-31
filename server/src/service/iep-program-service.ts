import { randomUUID } from "node:crypto";
import { AuthErrorMessage } from "../constants/auth";
import { IepErrorMessage } from "../constants/iep";
import { IEP_PROGRAM_REQUIRED_SECTIONS, IepProgramCommand, IepProgramErrorMessage, IepProgramSection } from "../constants/iep-program";
import { LIMITS } from "../constants/limits";
import { ResponseError } from "../error/response-error";
import { TeacherRole, type IepProgramAction, type IepProgramStatus, type Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { emptySections, numberGoals, semesterInfo, type IepProgramListResponse, type IepProgramProfile, type IepProgramResponse } from "../model/iep-program-model";
import { choicesOf, unknownChoices, type Choice } from "../utils/iep-program-choices";
import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { formatIsoDate, parseIsoDate, todayIn } from "../utils/date";
import { ageOn, teamOf } from "../utils/iep-program-profile";
import { serializable } from "../utils/iep-transaction";
import type { IepProgramCommandRequest, IepProgramSections } from "../validation/iep-program-validation";
import { IepAccessService } from "./iep-access-service";
import { IepProgramGoalService } from "./iep-program-goal-service";
import { IepProgramReviewService } from "./iep-program-review-service";
import { ClassSubjectService } from "./class-subject-service";

const programSelect = {
  id: true,
  student_id: true,
  status: true,
  version: true,
  content: true,
  done_sections: true,
  submitted_at: true,
  revision_requested_at: true,
  review_phase: true,
  approved_at: true,
  created_at: true,
  updated_at: true,
  student: { select: { id: true, nis: true, full_name: true, gender: true, class_id: true, grade: { select: { name: true, unit: { select: { name: true } } } }, birth_date: true, address: true, phone: true, iep_principal_name: true, iep_se_head_name: true } },
  semester: { select: { id: true, name: true, start_date: true, end_date: true } },
  created_by: { select: { email: true } },
  approved_by: { select: { email: true } },
  notes: { orderBy: { created_at: "desc" }, take: LIMITS.IEP_NOTES_READ_MAX, select: { id: true, section: true, text: true, status: true, question: true, created_at: true, sent_at: true, round: true, reply: { select: { sent_at: true } }, author: { select: { email: true } } } },
} as const satisfies Prisma.IepProgramSelect;

type Row = Prisma.IepProgramGetPayload<{ select: typeof programSelect }>;

type StoredPerformance = {
  assessments: string;
  strengths: IepProgramSections[IepProgramSection.PERFORMANCE]["strengths"];
  needs: (IepProgramSections[IepProgramSection.PERFORMANCE]["needs"][number] & { impact?: string })[];
  impacts?: IepProgramSections[IepProgramSection.PERFORMANCE]["impacts"];
};

// Older programs kept the impact beside each need. Expose them as their own list without requiring a data migration.
const performanceOf = (value: unknown): IepProgramSections[IepProgramSection.PERFORMANCE] => {
  const performance = value as StoredPerformance;
  if (Array.isArray(performance.impacts)) return performance as IepProgramSections[IepProgramSection.PERFORMANCE];
  return {
    assessments: performance.assessments,
    strengths: performance.strengths,
    needs: performance.needs.map(({ area, text }) => ({ area, text })),
    impacts: performance.needs.map(({ area, impact }) => ({ area, text: impact ?? "" })),
  };
};

const sectionsOf = (row: { content: Prisma.JsonValue }) => {
  const content = row.content as unknown as IepProgramSections;
  return { ...content, [IepProgramSection.PERFORMANCE]: performanceOf(content[IepProgramSection.PERFORMANCE]) };
};
const doneOf = (row: { done_sections: string[] }) => row.done_sections as IepProgramSection[];

// Every goal and short term goal keeps one id from the day it is written: the weekly goals that follow it point to it.
function withIds(goals: IepProgramSections[IepProgramSection.GOALS]): IepProgramSections[IepProgramSection.GOALS] {
  return { ...goals, goals: goals.goals.map((goal) => ({ ...goal, id: goal.id ?? randomUUID(), short_goals: goal.short_goals.map((short) => ({ ...short, id: short.id ?? randomUUID() })) })) };
}

// Approved once stays so while the coordinator reopens it for a change.
const APPROVED_ONCE = { OR: [{ status: "APPROVED" }, { changes: { some: { action: "APPROVED" } } }] } satisfies Prisma.IepProgramWhereInput;

// What the IEP of a semester is: the program the weekly plans follow. The SE teacher writes it, the coordinator approves it, and the
// consent of the parents is recorded by the staff once it is with the coordinator.
export class IepProgramService {
  static async list(studentId: string, principal: AuthPrincipal): Promise<IepProgramListResponse> {
    await IepAccessService.assertCanRead(studentId, principal);
    const rows = await prismaClient.iepProgram.findMany({
      where: { student_id: studentId },
      orderBy: [{ semester: { start_date: "desc" } }],
      select: { id: true, status: true, revision_requested_at: true, version: true, updated_at: true, semester: { select: { id: true, name: true, start_date: true, end_date: true } } },
      take: LIMITS.IEP_PAGE_SIZE_MAX,
    });
    const started = new Set(rows.map((row) => row.semester.id));
    return {
      items: rows.map((row) => ({ id: row.id, semester: semesterInfo(row.semester), status: row.status, revision_requested: row.revision_requested_at !== null, version: row.version, updated_at: row.updated_at.toISOString() })),
      startable: (await IepProgramService.openSemesters(prismaClient)).filter((semester) => !started.has(semester.id)).map(semesterInfo),
      can_create: await IepAccessService.canWrite(studentId, principal),
    };
  }

  // The semesters a Plan IEP can be started for: the one that is running, and the next to begin so its plan can be ready in time.
  private static async openSemesters(db: Prisma.TransactionClient) {
    const today = parseIsoDate(todayIn(SCHOOL_TIME_ZONE));
    const select = { id: true, name: true, start_date: true, end_date: true } as const;
    const running = await db.semester.findFirst({ where: { start_date: { lte: today }, end_date: { gte: today } }, orderBy: { start_date: "desc" }, select });
    const next = await db.semester.findFirst({ where: { start_date: { gt: today } }, orderBy: { start_date: "asc" }, select });
    return [running, next].filter((semester) => semester !== null);
  }

  static async create(studentId: string, request: { semester_id: string }, principal: AuthPrincipal): Promise<IepProgramResponse> {
    await IepAccessService.assertCanWrite(studentId, principal);
    const id = await serializable(async (tx) => {
      const semester = await tx.semester.findUnique({ where: { id: request.semester_id }, select: { id: true } });
      if (!semester) throw new ResponseError(404, IepProgramErrorMessage.SEMESTER_NOT_FOUND);
      if (!(await IepProgramService.openSemesters(tx)).some((open) => open.id === semester.id)) throw new ResponseError(409, IepProgramErrorMessage.SEMESTER_CLOSED);
      if ((await tx.iepProgram.count({ where: { student_id: studentId, semester_id: semester.id } })) > 0) throw new ResponseError(409, IepProgramErrorMessage.ALREADY_EXISTS);
      const created = await tx.iepProgram.create({
        data: { student_id: studentId, semester_id: semester.id, content: emptySections() as unknown as Prisma.InputJsonValue, created_by_id: principal.user.id },
        select: { id: true },
      });
      await tx.iepProgramChange.create({ data: { program_id: created.id, action: "CREATED", changed_by_id: principal.user.id } });
      return created.id;
    });
    return IepProgramService.get(id, principal);
  }

  static async get(id: string, principal: AuthPrincipal): Promise<IepProgramResponse> {
    const row = await prismaClient.iepProgram.findUnique({ where: { id }, select: programSelect });
    if (!row) throw new ResponseError(404, IepProgramErrorMessage.NOT_FOUND);
    await IepAccessService.assertCanRead(row.student_id, principal);
    return IepProgramService.toResponse(row, principal);
  }

  // Saves one section. The draft is written by the SE teacher; the consent is recorded by the SE teacher or the coordinator once the IEP
  // has left the draft. A choice from a list must be in the list of the school or already in the document.
  static async saveSection(id: string, section: IepProgramSection, data: IepProgramSections[IepProgramSection], expectedVersion: number, principal: AuthPrincipal): Promise<IepProgramResponse> {
    const row = await IepProgramService.find(id);
    await IepAccessService.assertCanRead(row.student_id, principal);
    const writer = await IepAccessService.canWrite(row.student_id, principal);
    const guide = await IepAccessService.canGuide(row.student_id, principal);
    if (section === IepProgramSection.TEAM) throw new ResponseError(400, IepProgramErrorMessage.TEAM_NOT_EDITABLE);
    if (section === IepProgramSection.CONSENT) {
      if (!writer && !guide) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
      if (row.status === "DRAFT") throw new ResponseError(409, IepProgramErrorMessage.CONSENT_NOT_YET);
    } else {
      if (!writer) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
      if (row.status !== "DRAFT") throw new ResponseError(409, IepProgramErrorMessage.NOT_DRAFT);
      if (doneOf(row).includes(section)) throw new ResponseError(409, IepProgramErrorMessage.SECTION_DONE);
    }
    const named = section === IepProgramSection.SERVICES ? await IepProgramService.nameSubjects(data as IepProgramSections[IepProgramSection.SERVICES], sectionsOf(row)[IepProgramSection.SERVICES], row.student.class_id) : data;
    const next = section === IepProgramSection.GOALS ? withIds(named as IepProgramSections[IepProgramSection.GOALS]) : named;
    await IepProgramService.assertChoices(section, next, sectionsOf(row));
    await serializable(async (tx) => {
      const current = await tx.iepProgram.findUnique({ where: { id }, select: { version: true, status: true, content: true, done_sections: true } });
      if (!current) throw new ResponseError(404, IepProgramErrorMessage.NOT_FOUND);
      if (current.version !== expectedVersion) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      if (section !== IepProgramSection.CONSENT && doneOf(current).includes(section)) throw new ResponseError(409, IepProgramErrorMessage.SECTION_DONE);
      if (current.status !== row.status) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      const content = { ...sectionsOf(current), [section]: next };
      await tx.iepProgram.update({ where: { id }, data: { content: content as unknown as Prisma.InputJsonValue, version: { increment: 1 } } });
      await tx.iepProgramChange.create({ data: { program_id: id, action: "SECTION_SAVED", section, changed_by_id: principal.user.id } });
    });
    return IepProgramService.get(id, principal);
  }

  // Sending, approving, requesting a revision, pulling back and reopening. A revision opens only the sections of its points; reopening
  // needs a reason and opens every section. The SE teacher pulls back
  // what is not approved yet, and its sections stay done. A section is marked done or opened again
  // by the SE teacher while the IEP is a draft.
  static async command(id: string, request: IepProgramCommandRequest, principal: AuthPrincipal): Promise<IepProgramResponse> {
    if (request.command === IepProgramCommand.MARK_DONE || request.command === IepProgramCommand.REOPEN_SECTION) return IepProgramService.sectionCommand(id, request, principal);
    const row = await IepProgramService.find(id);
    await IepAccessService.assertCanRead(row.student_id, principal);
    const reason = request.reason?.trim() ?? "";
    const send = request.command === IepProgramCommand.SUBMIT;
    const pull = request.command === IepProgramCommand.PULL_BACK;
    if (send || pull) await IepAccessService.assertCanWrite(row.student_id, principal);
    else if (request.command === IepProgramCommand.REOPEN) await IepAccessService.assertCanGuide(row.student_id, principal);
    const review = send || pull || request.command === IepProgramCommand.REOPEN ? null : await IepProgramReviewService.assertReviewer(row, principal);
    const approval = request.command === IepProgramCommand.APPROVE ? IepProgramReviewService.after(review!, principal.user.id) : null;
    const plan: Record<Exclude<IepProgramCommand, IepProgramCommand.MARK_DONE | IepProgramCommand.REOPEN_SECTION>, { from: IepProgramStatus; to: IepProgramStatus; action: IepProgramAction; wrong: IepProgramErrorMessage }> = {
      [IepProgramCommand.SUBMIT]: { from: "DRAFT", to: "IN_REVIEW", action: "SUBMITTED", wrong: IepProgramErrorMessage.NOT_DRAFT },
      [IepProgramCommand.APPROVE]: { from: "IN_REVIEW", to: "APPROVED", action: "APPROVED", wrong: IepProgramErrorMessage.NOT_IN_REVIEW },
      [IepProgramCommand.REQUEST_REVISION]: { from: "IN_REVIEW", to: "DRAFT", action: "RETURNED", wrong: IepProgramErrorMessage.NOT_IN_REVIEW },
      [IepProgramCommand.PULL_BACK]: { from: "IN_REVIEW", to: "DRAFT", action: "PULLED_BACK", wrong: IepProgramErrorMessage.NOT_IN_REVIEW },
      [IepProgramCommand.REOPEN]: { from: "APPROVED", to: "DRAFT", action: "REOPENED", wrong: IepProgramErrorMessage.NOT_APPROVED },
    };
    const step = plan[request.command as keyof typeof plan];
    if (row.status !== step.from) throw new ResponseError(409, step.wrong);
    if (request.command === IepProgramCommand.REOPEN && reason === "") throw new ResponseError(400, IepProgramErrorMessage.REASON_REQUIRED);
    if (send) {
      const missing = IepProgramService.missing(sectionsOf(row));
      if (missing.length > 0) throw new ResponseError(400, `${IepProgramErrorMessage.INCOMPLETE} ${missing.join(", ")}`);
    }
    await serializable(async (tx) => {
      const current = await tx.iepProgram.findUnique({ where: { id }, select: { version: true, status: true, done_sections: true } });
      if (!current) throw new ResponseError(404, IepProgramErrorMessage.NOT_FOUND);
      if (current.version !== request.expected_version || current.status !== step.from) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      if (send) await IepProgramService.assertNoOpenNotes(tx, id);
      if (approval) await IepProgramService.assertReviewed(tx, id);
      if (approval && review!.phase !== null) await tx.iepProgramApproval.create({ data: { program_id: id, phase: review!.phase, user_id: principal.user.id } });
      // One approval of a phase: the IEP stays in review, here or in the next phase.
      if (approval && !approval.final) {
        await tx.iepProgram.update({ where: { id }, data: { review_phase: approval.phase, version: { increment: 1 } } });
        await tx.iepProgramChange.create({ data: { program_id: id, action: "PHASE_APPROVED", changed_by_id: principal.user.id } });
        return;
      }
      // Back with the SE teacher, the review starts over from its first phase.
      if (step.to === "DRAFT") await tx.iepProgramApproval.deleteMany({ where: { program_id: id } });
      const now = new Date();
      const asked = request.command === IepProgramCommand.REQUEST_REVISION ? await IepProgramService.sendPoints(tx, id, now) : null;
      await tx.iepProgram.update({
        where: { id },
        data: {
          status: step.to,
          review_phase: 0,
          version: { increment: 1 },
          ...(send ? { submitted_at: now, revision_requested_at: null, done_sections: IEP_PROGRAM_REQUIRED_SECTIONS } : {}),
          ...(pull ? { submitted_at: null } : {}),
          ...(approval ? { approved_at: now, approved_by_id: principal.user.id } : {}),
          ...(asked ? { revision_requested_at: now, done_sections: doneOf(current).filter((section) => !asked.has(section)) } : {}),
          ...(request.command === IepProgramCommand.REOPEN ? { approved_at: null, approved_by_id: null, done_sections: [] } : {}),
        },
      });
      await tx.iepProgramChange.create({ data: { program_id: id, action: step.action, reason: reason === "" ? null : reason, changed_by_id: principal.user.id } });
      // The short term goals are what the weeks pick from, from the moment the document is approved.
      if (approval) await IepProgramGoalService.sync(tx, id, principal.user.id, { revise: true });
    });
    return IepProgramService.get(id, principal);
  }

  // Marks a section done, or opens it again. A section is done once it is filled; the last required one sends the IEP to the
  // coordinator in the same transaction, as SUBMIT does.
  private static async sectionCommand(id: string, request: IepProgramCommandRequest, principal: AuthPrincipal): Promise<IepProgramResponse> {
    const row = await IepProgramService.find(id);
    await IepAccessService.assertCanWrite(row.student_id, principal);
    const section = request.section!;
    const marking = request.command === IepProgramCommand.MARK_DONE;
    if (!IEP_PROGRAM_REQUIRED_SECTIONS.includes(section)) throw new ResponseError(400, IepProgramErrorMessage.SECTION_NOT_REQUIRED);
    if (row.status !== "DRAFT") throw new ResponseError(409, IepProgramErrorMessage.NOT_DRAFT);
    const done = doneOf(row);
    if (marking && done.includes(section)) throw new ResponseError(409, IepProgramErrorMessage.SECTION_DONE);
    if (!marking && !done.includes(section)) throw new ResponseError(409, IepProgramErrorMessage.SECTION_NOT_DONE);
    if (!marking && row.revision_requested_at !== null && !(await IepProgramService.askedSections(id)).has(section)) throw new ResponseError(409, IepProgramErrorMessage.SECTION_NOT_ASKED);
    if (marking && IepProgramService.missing(sectionsOf(row)).includes(section)) throw new ResponseError(400, IepProgramErrorMessage.SECTION_NOT_FILLED);
    await serializable(async (tx) => {
      const current = await tx.iepProgram.findUnique({ where: { id }, select: { version: true, status: true, done_sections: true } });
      if (!current) throw new ResponseError(404, IepProgramErrorMessage.NOT_FOUND);
      if (current.version !== request.expected_version || current.status !== "DRAFT") throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      if (marking) await IepProgramService.assertNoOpenNotes(tx, id, section);
      const kept = doneOf(current).filter((item) => item !== section);
      const next = marking ? IEP_PROGRAM_REQUIRED_SECTIONS.filter((item) => kept.includes(item) || item === section) : kept;
      const send = marking && IEP_PROGRAM_REQUIRED_SECTIONS.every((item) => next.includes(item));
      if (send) await IepProgramService.assertNoOpenNotes(tx, id);
      await tx.iepProgram.update({
        where: { id },
        data: { done_sections: next, version: { increment: 1 }, ...(send ? { status: "IN_REVIEW", review_phase: 0, submitted_at: new Date(), revision_requested_at: null } : {}) },
      });
      await tx.iepProgramChange.create({ data: { program_id: id, action: marking ? "SECTION_DONE" : "SECTION_REOPENED", section, changed_by_id: principal.user.id } });
      if (send) await tx.iepProgramChange.create({ data: { program_id: id, action: "SUBMITTED", changed_by_id: principal.user.id } });
    });
    return IepProgramService.get(id, principal);
  }

  // A point the SE teacher has not answered holds back its section and the sending. One not sent yet is unknown to them and holds nothing.
  private static async assertNoOpenNotes(tx: Prisma.TransactionClient, id: string, section?: IepProgramSection) {
    const open = await tx.iepProgramNote.count({ where: { program_id: id, status: "OPEN", sent_at: { not: null }, ...(section ? { section } : {}) } });
    if (open > 0) throw new ResponseError(409, IepProgramErrorMessage.OPEN_NOTES);
  }

  private static async assertNoneUnclear(tx: Prisma.TransactionClient, id: string) {
    if ((await tx.iepProgramNote.count({ where: { program_id: id, status: "UNCLEAR" } })) > 0) throw new ResponseError(409, IepProgramErrorMessage.UNCLEAR_LEFT);
  }

  // Nothing the coordinator still wants changed, and nothing the SE teacher asked left without an answer.
  private static async assertReviewed(tx: Prisma.TransactionClient, id: string) {
    await IepProgramService.assertNoneUnclear(tx, id);
    if ((await tx.iepProgramNote.count({ where: { program_id: id, status: "OPEN" } })) > 0) throw new ResponseError(409, IepProgramErrorMessage.POINTS_NOT_SENT);
  }

  // Sends the points written since the last request as the next round, and gives the sections they are about.
  private static async sendPoints(tx: Prisma.TransactionClient, id: string, now: Date): Promise<Set<IepProgramSection>> {
    await IepProgramService.assertNoneUnclear(tx, id);
    const waiting = { program_id: id, status: "OPEN", sent_at: null } as const;
    const points = await tx.iepProgramNote.findMany({ where: waiting, distinct: ["section"], select: { section: true } });
    if (points.length === 0) throw new ResponseError(400, IepProgramErrorMessage.NO_POINTS);
    const last = await tx.iepProgramNote.aggregate({ where: { program_id: id }, _max: { round: true } });
    await tx.iepProgramNote.updateMany({ where: waiting, data: { sent_at: now, round: (last._max.round ?? 0) + 1 } });
    return new Set(points.map((point) => point.section as IepProgramSection));
  }

  // The sections of the round being revised.
  private static async askedSections(id: string): Promise<Set<IepProgramSection>> {
    const last = await prismaClient.iepProgramNote.aggregate({ where: { program_id: id }, _max: { round: true } });
    const points = await prismaClient.iepProgramNote.findMany({ where: { program_id: id, round: last._max.round ?? 0 }, distinct: ["section"], select: { section: true } });
    return new Set(points.map((point) => point.section as IepProgramSection));
  }

  // Whether the student has a Plan IEP approved for the semester that holds the day: the weekly work of that semester waits for it.
  // One approved once stays so while the coordinator reopens it for a change. A day no semester holds is not held back.
  static async approvedFor(studentId: string, date: string): Promise<boolean> {
    const day = parseIsoDate(date);
    const holds = { start_date: { lte: day }, end_date: { gte: day } };
    if ((await prismaClient.semester.count({ where: holds })) === 0) return true;
    const approved = await prismaClient.iepProgram.count({
      where: { student_id: studentId, semester: holds, ...APPROVED_ONCE },
    });
    return approved > 0;
  }

  // The semesters a plan runs through and every other the student has an approved Plan IEP for, oldest first, each with whether it is approved.
  static async semestersOf(studentId: string, plan: { period_start: Date; period_end: Date } | null): Promise<{ name: string; start_date: string; end_date: string; approved: boolean }[]> {
    const approved = { student_id: studentId, ...APPROVED_ONCE };
    const rows = await prismaClient.semester.findMany({
      where: { OR: [{ iep_programs: { some: approved } }, ...(plan ? [{ start_date: { lte: plan.period_end }, end_date: { gte: plan.period_start } }] : [])] },
      orderBy: { start_date: "desc" },
      take: LIMITS.IEP_PAGE_SIZE_MAX,
      select: { name: true, start_date: true, end_date: true, _count: { select: { iep_programs: { where: approved } } } },
    });
    return rows.toReversed().map((row) => ({ name: row.name, start_date: formatIsoDate(row.start_date), end_date: formatIsoDate(row.end_date), approved: row._count.iep_programs > 0 }));
  }

  static async assertApprovedFor(studentId: string, date: string): Promise<void> {
    if (!(await IepProgramService.approvedFor(studentId, date))) throw new ResponseError(409, IepProgramErrorMessage.PLAN_IEP_NOT_APPROVED);
  }

  // The sections still empty that a coordinator needs filled to read the IEP: every one but the team (read from Central) and the consent
  // (recorded once the IEP is sent). Every long term goal has a short term goal.
  static missing(content: IepProgramSections): IepProgramSection[] {
    const { IDENTITY, PERFORMANCE, SERVICES, GOALS, SCHEDULE, MEASURES, HOME } = content;
    const filled: [IepProgramSection, boolean][] = [
      [IepProgramSection.IDENTITY, IDENTITY.need_basis !== null],
      [IepProgramSection.PERFORMANCE, PERFORMANCE.strengths.length > 0 || PERFORMANCE.needs.length > 0 || PERFORMANCE.impacts.length > 0 || PERFORMANCE.assessments !== ""],
      [IepProgramSection.SERVICES, SERVICES.subjects.length > 0 || SERVICES.non_academic.items.length > 0 || Object.values(SERVICES.accommodations).some((list) => list.length > 0)],
      [IepProgramSection.GOALS, GOALS.goals.length > 0 && GOALS.goals.every((goal) => goal.short_goals.length > 0)],
      [IepProgramSection.SCHEDULE, SCHEDULE.services.length > 0],
      [IepProgramSection.MEASURES, MEASURES.methods.length > 0 || MEASURES.communication.length > 0 || MEASURES.other !== ""],
      [IepProgramSection.HOME, HOME.items.length > 0],
    ];
    return filled.filter(([, done]) => !done).map(([section]) => section);
  }

  private static async find(id: string): Promise<Row> {
    const row = await prismaClient.iepProgram.findUnique({ where: { id }, select: programSelect });
    if (!row) throw new ResponseError(404, IepProgramErrorMessage.NOT_FOUND);
    return row;
  }

  // Each newly chosen subject with an id must belong to the student's class; its name comes from Central, or stays as the document kept it.
  private static async nameSubjects(next: IepProgramSections[IepProgramSection.SERVICES], stored: IepProgramSections[IepProgramSection.SERVICES], classId: string | null): Promise<IepProgramSections[IepProgramSection.SERVICES]> {
    const ids = next.subjects.flatMap((item) => (item.subject_id === null ? [] : [item.subject_id]));
    if (ids.length === 0) return next;
    const classSubjects = classId === null ? [] : await ClassSubjectService.compose(classId);
    const found = new Map(classSubjects.map((row) => [row.subject.id, row.subject.name]));
    const kept = new Map(stored.subjects.flatMap((item) => (item.subject_id === null ? [] : [[item.subject_id, item.subject] as const])));
    return {
      ...next,
      subjects: next.subjects.map((item) => {
        if (item.subject_id === null) return item;
        const name = kept.get(item.subject_id) ?? found.get(item.subject_id);
        if (name === undefined) throw new ResponseError(400, IepProgramErrorMessage.NOT_IN_LIST);
        return { ...item, subject: name };
      }),
    };
  }

  private static async assertChoices(section: IepProgramSection, next: IepProgramSections[IepProgramSection], stored: IepProgramSections) {
    const chosen = choicesOf(section, next as never);
    if (chosen.length === 0) return;
    const kinds = [...new Set(chosen.map((choice) => choice.kind))];
    const active = await prismaClient.iepCatalogItem.findMany({ where: { kind: { in: kinds }, is_active: true }, select: { kind: true, label: true } });
    const unknown = unknownChoices(chosen, choicesOf(section, stored[section] as never), active as Choice[]);
    if (unknown.length > 0) throw new ResponseError(400, IepProgramErrorMessage.NOT_IN_LIST);
  }

  // What Central holds that the IEP shows: read from the student and the staff and parents already synced, one query at a time.
  private static async profileOf(row: Row): Promise<IepProgramProfile> {
    const student = row.student;
    const [classTeachers, seTeachers, parents] = [
      student.class_id
        ? await prismaClient.teachingAssignment.findMany({ where: { class_id: student.class_id, role: TeacherRole.HOMEROOM }, orderBy: { member_name: "asc" }, select: { member_name: true } })
        : [],
      await prismaClient.studentSupport.findMany({ where: { student_id: student.id }, orderBy: { member_name: "asc" }, select: { member_name: true } }),
      await prismaClient.guardian.findMany({ where: { student_id: student.id, is_active: true }, orderBy: [{ is_primary: "desc" }, { full_name: "asc" }], select: { full_name: true, relationship: true } }),
    ];
    const birth = student.birth_date ? formatIsoDate(student.birth_date) : null;
    return {
      gender: student.gender,
      grade: student.grade?.name ?? null,
      unit: student.grade?.unit?.name ?? null,
      parents: parents.map((parent) => ({ name: parent.full_name, relationship: parent.relationship })),
      birth_date: birth,
      age: birth ? ageOn(birth, todayIn(SCHOOL_TIME_ZONE)) : null,
      address: student.address,
      phone: student.phone,
      team: teamOf({
        principal: student.iep_principal_name,
        classTeachers: classTeachers.map((teacher) => ({ name: teacher.member_name })),
        seTeachers: seTeachers.map((teacher) => ({ name: teacher.member_name })),
        seHead: student.iep_se_head_name,
        parents: parents.map((parent) => ({ name: parent.full_name, relationship: parent.relationship })),
      }),
    };
  }

  private static async toResponse(row: Row, principal: AuthPrincipal): Promise<IepProgramResponse> {
    const writer = await IepAccessService.canWrite(row.student_id, principal);
    const guide = await IepAccessService.canGuide(row.student_id, principal);
    const review = await IepProgramReviewService.of(row, principal);
    const content = sectionsOf(row);
    const classSubjects = row.student.class_id === null ? [] : await ClassSubjectService.compose(row.student.class_id);
    return {
      id: row.id,
      student: { id: row.student.id, nis: row.student.nis, full_name: row.student.full_name, class_id: row.student.class_id },
      class_subjects: classSubjects.map((row) => ({ id: row.subject.id, name: row.subject.name })),
      profile: await IepProgramService.profileOf(row),
      semester: semesterInfo(row.semester),
      status: row.status,
      version: row.version,
      can_write: writer && row.status === "DRAFT",
      can_manage: guide,
      can_review: review.may,
      review: IepProgramReviewService.response(review),
      can_record_consent: (writer || guide) && row.status !== "DRAFT",
      can_pull_back: writer && row.status === "IN_REVIEW",
      content: { ...content, [IepProgramSection.GOALS]: numberGoals(content[IepProgramSection.GOALS]) },
      done_sections: doneOf(row),
      required_sections: IEP_PROGRAM_REQUIRED_SECTIONS,
      revision_requested: row.revision_requested_at !== null,
      // Until the revision is requested, its points and replies are for the reviewers alone.
      notes: row.notes
        .toReversed()
        .filter((note) => review.seesPoints || note.sent_at !== null)
        .map((note) => ({
          id: note.id,
          section: note.section as IepProgramSection,
          text: note.text,
          status: !review.seesPoints && note.status === "REPLIED" && note.reply?.sent_at === null ? "UNCLEAR" : note.status,
          question: note.question,
          author: note.author.email,
          created_at: note.created_at.toISOString(),
          sent_at: note.sent_at?.toISOString() ?? null,
          round: note.round,
        })),
      submitted_at: row.submitted_at?.toISOString() ?? null,
      approved_at: row.approved_at?.toISOString() ?? null,
      approved_by: row.approved_by?.email ?? null,
      created_by: row.created_by.email,
      created_at: row.created_at.toISOString(),
      updated_at: row.updated_at.toISOString(),
    };
  }
}
