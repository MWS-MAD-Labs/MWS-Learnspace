import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { AuthErrorMessage } from "../constants/auth";
import { MtssErrorMessage, MtssStudentStatus } from "../constants/mtss";
import { ResponseError } from "../error/response-error";
import { MtssAction, MtssCaseStatus, MtssDecisionStatus, MtssSafetyOutcome, MtssTeamRole, type MtssArea, type Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { pagingOf, type MtssCaseResponse, type MtssPaging, type MtssPersonRow, type MtssStudentRow } from "../model/mtss-model";
import { todayIn } from "../utils/date";
import { serializable } from "../utils/iep-transaction";
import { safetyOutcome } from "../utils/mtss-safety";
import type {
  MtssCaseQuery,
  MtssCaseUpdateRequest,
  MtssLeadRequest,
  MtssOpenCaseRequest,
  MtssPeopleQuery,
  MtssStudentQuery,
  MtssTeamRequest,
} from "../validation/mtss-validation";
import { MtssAccessService } from "./mtss-access-service";

const person = { select: { central_person_id: true, full_name: true, email: true } } as const;
const include = {
  student: { select: { id: true, nis: true, full_name: true, class: { select: { id: true, name: true } } } },
  areas: { select: { area: true }, orderBy: { area: "asc" } },
  lead: person,
  members: { select: { role: true, user_id: true, user: person }, orderBy: [{ role: "asc" }, { user_id: "asc" }] },
  decisions: { where: { status: MtssDecisionStatus.PROPOSED }, take: 1, select: { id: true, type: true, proposed_at: true, proposed_by: person } },
  safety_screens: { orderBy: { completed_at: "desc" }, take: 1, select: { outcome: true, pathway_reference: true, completed_at: true, completed_by: person } },
} satisfies Prisma.MtssCaseInclude;
type Row = Prisma.MtssCaseGetPayload<{ include: typeof include }>;

const ref = (user: { central_person_id: string; full_name: string | null; email: string }) => ({
  person_id: user.central_person_id,
  name: user.full_name ?? user.email,
});

const OPEN: MtssCaseStatus[] = [
  MtssCaseStatus.INTAKE,
  MtssCaseStatus.DATA_REVIEW,
  MtssCaseStatus.PLANNING,
  MtssCaseStatus.ACTIVE,
  MtssCaseStatus.UNDER_REVIEW,
  MtssCaseStatus.MONITORING,
];

const toResponse = (row: Row, principal: AuthPrincipal): MtssCaseResponse => {
  const screen = row.safety_screens[0];
  const manager = MtssAccessService.isManager(principal);
  return {
    id: row.id,
    case_number: row.case_number,
    student: { id: row.student.id, nis: row.student.nis, full_name: row.student.full_name, class: row.student.class },
    areas: row.areas.map((entry) => entry.area),
    status: row.status,
    tier: row.tier,
    concern: row.concern,
    strengths: row.strengths,
    student_voice: row.student_voice,
    family_input: row.family_input,
    lead: ref(row.lead),
    team: row.members.map((member) => ({ ...ref(member.user), role: member.role })),
    safety: screen
      ? { outcome: screen.outcome, pathway_reference: screen.pathway_reference, completed_by: ref(screen.completed_by), completed_at: screen.completed_at.toISOString() }
      : null,
    next_review_at: row.next_review_at ? row.next_review_at.toISOString().slice(0, 10) : null,
    opened_at: row.opened_at.toISOString(),
    version: row.version,
    can_edit: row.status === MtssCaseStatus.INTAKE && MtssAccessService.canEditCase(row.members.map((member) => member.user_id), principal),
    can_manage: manager,
    can_team: manager || row.lead.central_person_id === principal.claims.sub,
    can_propose:
      row.status !== MtssCaseStatus.CLOSED &&
      row.decisions.length === 0 &&
      MtssAccessService.canWriteCases(principal) &&
      MtssAccessService.canEditCase(row.members.map((member) => member.user_id), principal),
    pending_decision: row.decisions[0]
      ? { id: row.decisions[0].id, type: row.decisions[0].type, proposed_by: ref(row.decisions[0].proposed_by), proposed_at: row.decisions[0].proposed_at.toISOString() }
      : null,
  };
};

// Cases of students in reach: opened with a safety screen, one open case per student and area, led by a teacher with a team.
export class MtssCaseService {
  static async students(query: MtssStudentQuery, principal: AuthPrincipal): Promise<{ items: MtssStudentRow[]; paging: MtssPaging }> {
    const reach = await MtssAccessService.reach(principal, false);
    const search = query.search;
    const where: Prisma.StudentWhereInput = {
      AND: [
        reach,
        // Active unless the roster asks for the inactive ones.
        { is_active: query.status !== MtssStudentStatus.INACTIVE },
        ...(query.gender ? [{ gender: query.gender }] : []),
        ...(query.class_id ? [{ class_id: query.class_id }] : []),
        ...(search ? [{ OR: [{ full_name: { contains: search, mode: "insensitive" as const } }, { nis: { contains: search } }] }] : []),
        ...(query.has_open_case === undefined
          ? []
          : [query.has_open_case ? { mtss_cases: { some: { status: { in: OPEN } } } } : { mtss_cases: { none: { status: { in: OPEN } } } }]),
      ],
    };
    const [total, rows] = await Promise.all([
      prismaClient.student.count({ where }),
      prismaClient.student.findMany({
        where,
        select: {
          id: true,
          nis: true,
          full_name: true,
          gender: true,
          is_active: true,
          class: { select: { id: true, name: true } },
          grade: { select: { id: true, name: true } },
          supports: { select: { member_person_id: true, member_name: true }, orderBy: [{ member_name: "asc" }, { member_person_id: "asc" }] },
          mtss_cases: {
            where: { status: { in: OPEN } },
            orderBy: { opened_at: "desc" },
            select: { id: true, case_number: true, status: true, opened_at: true, tier: true, areas: { select: { area: true }, orderBy: { area: "asc" } } },
          },
        },
        // NIS can be empty: those come last either way, and the name settles ties.
        orderBy: query.sort ? [{ nis: { sort: query.order, nulls: "last" } }, { full_name: "asc" }] : [{ full_name: "asc" }],
        skip: (query.page - 1) * query.size,
        take: query.size,
      }),
    ]);
    return {
      items: rows.map((row) => ({
        id: row.id,
        nis: row.nis,
        full_name: row.full_name,
        class: row.class,
        grade: row.grade,
        gender: row.gender,
        is_active: row.is_active,
        se_teachers: row.supports.map((support) => ({ person_id: support.member_person_id, name: support.member_name, is_you: support.member_person_id === principal.claims.sub })),
        open_since: row.mtss_cases.length === 0 ? null : row.mtss_cases.reduce((oldest, entry) => (entry.opened_at < oldest ? entry.opened_at : oldest), row.mtss_cases[0]!.opened_at).toISOString(),
        open_cases: row.mtss_cases.map((entry) => ({
          id: entry.id,
          case_number: entry.case_number,
          areas: entry.areas.map((a) => a.area),
          status: entry.status,
          tier: entry.tier,
        })),
      })),
      paging: pagingOf(query.page, query.size, total),
    };
  }

  // People to pick as lead or as team members, by name or email.
  static async people(query: MtssPeopleQuery): Promise<{ items: MtssPersonRow[]; paging: MtssPaging }> {
    const where = MtssAccessService.peopleWhere(query.role, query.search);
    const [total, rows] = await Promise.all([
      prismaClient.user.count({ where }),
      prismaClient.user.findMany({
        where,
        select: { central_person_id: true, full_name: true, email: true },
        orderBy: [{ full_name: "asc" }, { email: "asc" }],
        skip: (query.page - 1) * query.size,
        take: query.size,
      }),
    ]);
    return {
      items: rows.map((row) => ({ person_id: row.central_person_id, name: row.full_name ?? row.email, email: row.email })),
      paging: pagingOf(query.page, query.size, total),
    };
  }

  static async list(query: MtssCaseQuery, principal: AuthPrincipal): Promise<{ items: MtssCaseResponse[]; paging: MtssPaging }> {
    const where: Prisma.MtssCaseWhereInput = {
      student: await MtssAccessService.reach(principal),
      ...(query.student_id ? { student_id: query.student_id } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.tier ? { tier: query.tier } : {}),
      ...(query.area ? { areas: { some: { area: query.area } } } : {}),
      ...(query.lead_person_id ? { lead: { central_person_id: query.lead_person_id } } : {}),
    };
    const [total, rows] = await Promise.all([
      prismaClient.mtssCase.count({ where }),
      prismaClient.mtssCase.findMany({ where, include, orderBy: { opened_at: "desc" }, skip: (query.page - 1) * query.size, take: query.size }),
    ]);
    return { items: rows.map((row) => toResponse(row, principal)), paging: pagingOf(query.page, query.size, total) };
  }

  static async get(id: string, principal: AuthPrincipal): Promise<MtssCaseResponse> {
    const row = await prismaClient.mtssCase.findUnique({ where: { id }, include });
    if (!row) throw new ResponseError(404, MtssErrorMessage.CASE_NOT_FOUND);
    if (!(await MtssAccessService.inReach(row.student_id, principal))) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    return toResponse(row, principal);
  }

  // The same student may not have two open cases for one area. Checked inside the transaction that writes.
  private static async assertAreasFree(tx: Prisma.TransactionClient, studentId: string, areas: MtssArea[], exceptCaseId?: string) {
    const clash = await tx.mtssCaseArea.count({
      where: {
        area: { in: areas },
        case: { student_id: studentId, status: { in: OPEN }, ...(exceptCaseId ? { id: { not: exceptCaseId } } : {}) },
      },
    });
    if (clash > 0) throw new ResponseError(409, MtssErrorMessage.CASE_OPEN_FOR_AREA);
  }

  private static async nextNumber(tx: Prisma.TransactionClient): Promise<string> {
    const year = todayIn(SCHOOL_TIME_ZONE).slice(0, 4);
    const prefix = `MTSS-${year}-`;
    const last = await tx.mtssCase.findFirst({ where: { case_number: { startsWith: prefix } }, orderBy: { case_number: "desc" }, select: { case_number: true } });
    const next = last ? Number(last.case_number.slice(prefix.length)) + 1 : 1;
    return `${prefix}${String(next).padStart(4, "0")}`;
  }

  static async open(request: MtssOpenCaseRequest, principal: AuthPrincipal): Promise<MtssCaseResponse> {
    if (!MtssAccessService.canWriteCases(principal)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    await MtssAccessService.assertInReach(request.student_id, principal);

    const { pathway_reference, ...facts } = request.safety;
    const outcome = safetyOutcome(facts);
    if (outcome === MtssSafetyOutcome.STOP_AND_ESCALATE) throw new ResponseError(422, MtssErrorMessage.SAFETY_STOP);
    if (pathway_reference !== null && outcome !== MtssSafetyOutcome.PARALLEL_FORMAL_PATHWAY) {
      throw new ResponseError(400, MtssErrorMessage.PATHWAY_REFERENCE_NOT_ALLOWED);
    }
    const leadId = request.lead_person_id ? await MtssAccessService.leadCandidate(request.lead_person_id) : principal.user.id;
    if (!leadId) throw new ResponseError(400, MtssErrorMessage.LEAD_NOT_FOUND);

    const id = await serializable(async (tx) => {
      await MtssCaseService.assertAreasFree(tx, request.student_id, request.areas);
      const caseNumber = await MtssCaseService.nextNumber(tx);
      const created = await tx.mtssCase.create({
        data: {
          case_number: caseNumber,
          student_id: request.student_id,
          concern: request.concern,
          strengths: request.strengths,
          student_voice: request.student_voice,
          family_input: request.family_input,
          lead_id: leadId,
          opened_by_id: principal.user.id,
        },
        select: { id: true },
      });
      await tx.mtssCaseArea.createMany({ data: request.areas.map((area) => ({ case_id: created.id, area })) });
      await tx.mtssCaseMember.create({ data: { case_id: created.id, user_id: leadId, role: MtssTeamRole.LEAD } });
      await tx.mtssSafetyScreen.create({ data: { case_id: created.id, completed_by_id: principal.user.id, ...facts, outcome, pathway_reference } });
      await tx.mtssChange.create({ data: { case_id: created.id, action: MtssAction.CASE_OPENED, changed_by_id: principal.user.id } });
      return created.id;
    });
    return MtssCaseService.get(id, principal);
  }

  // The case with the team ids, as the writes check it: 404 when missing, 403 when the student is out of reach.
  private static async load(id: string, principal: AuthPrincipal) {
    const found = await prismaClient.mtssCase.findUnique({
      where: { id },
      select: { student_id: true, lead_id: true, members: { select: { user_id: true } } },
    });
    if (!found) throw new ResponseError(404, MtssErrorMessage.CASE_NOT_FOUND);
    if (!(await MtssAccessService.inReach(found.student_id, principal))) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    return found;
  }

  static async update(id: string, request: MtssCaseUpdateRequest, principal: AuthPrincipal): Promise<MtssCaseResponse> {
    const found = await MtssCaseService.load(id, principal);
    if (!MtssAccessService.canEditCase(found.members.map((member) => member.user_id), principal)) {
      throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    }
    await serializable(async (tx) => {
      const current = await tx.mtssCase.findUnique({ where: { id }, select: { version: true, status: true } });
      if (!current) throw new ResponseError(404, MtssErrorMessage.CASE_NOT_FOUND);
      if (current.status !== MtssCaseStatus.INTAKE) throw new ResponseError(409, MtssErrorMessage.CASE_NOT_INTAKE);
      if (current.version !== request.expected_version) throw new ResponseError(409, MtssErrorMessage.VERSION_CONFLICT);
      await MtssCaseService.assertAreasFree(tx, found.student_id, request.areas, id);
      await tx.mtssCaseArea.deleteMany({ where: { case_id: id } });
      await tx.mtssCaseArea.createMany({ data: request.areas.map((area) => ({ case_id: id, area })) });
      await tx.mtssCase.update({
        where: { id },
        data: {
          concern: request.concern,
          strengths: request.strengths,
          student_voice: request.student_voice,
          family_input: request.family_input,
          version: { increment: 1 },
        },
      });
      await tx.mtssChange.create({ data: { case_id: id, action: MtssAction.CASE_EDITED, changed_by_id: principal.user.id } });
    });
    return MtssCaseService.get(id, principal);
  }

  static async setLead(id: string, request: MtssLeadRequest, principal: AuthPrincipal): Promise<MtssCaseResponse> {
    if (!MtssAccessService.isManager(principal)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    await MtssCaseService.load(id, principal);
    const leadId = await MtssAccessService.leadCandidate(request.lead_person_id);
    if (!leadId) throw new ResponseError(400, MtssErrorMessage.LEAD_NOT_FOUND);
    await serializable(async (tx) => {
      const current = await tx.mtssCase.findUnique({ where: { id }, select: { version: true, lead_id: true } });
      if (!current) throw new ResponseError(404, MtssErrorMessage.CASE_NOT_FOUND);
      if (current.version !== request.expected_version) throw new ResponseError(409, MtssErrorMessage.VERSION_CONFLICT);
      await tx.mtssCaseMember.updateMany({ where: { case_id: id, user_id: current.lead_id }, data: { role: MtssTeamRole.MEMBER } });
      await tx.mtssCaseMember.upsert({
        where: { case_id_user_id: { case_id: id, user_id: leadId } },
        create: { case_id: id, user_id: leadId, role: MtssTeamRole.LEAD },
        update: { role: MtssTeamRole.LEAD },
      });
      await tx.mtssCase.update({ where: { id }, data: { lead_id: leadId, version: { increment: 1 } } });
      await tx.mtssChange.create({ data: { case_id: id, action: MtssAction.LEAD_CHANGED, changed_by_id: principal.user.id } });
    });
    return MtssCaseService.get(id, principal);
  }

  static async setTeam(id: string, request: MtssTeamRequest, principal: AuthPrincipal): Promise<MtssCaseResponse> {
    const found = await MtssCaseService.load(id, principal);
    const lead = await prismaClient.user.findUnique({ where: { id: found.lead_id }, select: { central_person_id: true } });
    if (!MtssAccessService.isManager(principal) && lead?.central_person_id !== principal.claims.sub) {
      throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    }
    // The lead is always on the team, so listing the lead changes nothing.
    const people = request.members.filter((member) => member !== lead?.central_person_id);
    const userIds: string[] = [];
    for (const personId of people) {
      const userId = await MtssAccessService.memberCandidate(personId);
      if (!userId) throw new ResponseError(400, MtssErrorMessage.MEMBER_NOT_FOUND);
      userIds.push(userId);
    }
    await serializable(async (tx) => {
      const current = await tx.mtssCase.findUnique({ where: { id }, select: { version: true } });
      if (!current) throw new ResponseError(404, MtssErrorMessage.CASE_NOT_FOUND);
      if (current.version !== request.expected_version) throw new ResponseError(409, MtssErrorMessage.VERSION_CONFLICT);
      await tx.mtssCaseMember.deleteMany({ where: { case_id: id, role: MtssTeamRole.MEMBER } });
      await tx.mtssCaseMember.createMany({ data: userIds.map((user_id) => ({ case_id: id, user_id, role: MtssTeamRole.MEMBER })) });
      await tx.mtssCase.update({ where: { id }, data: { version: { increment: 1 } } });
      await tx.mtssChange.create({ data: { case_id: id, action: MtssAction.TEAM_CHANGED, changed_by_id: principal.user.id } });
    });
    return MtssCaseService.get(id, principal);
  }
}
