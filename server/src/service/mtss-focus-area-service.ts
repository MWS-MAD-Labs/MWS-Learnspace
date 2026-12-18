import { MtssActiveFilter, MtssErrorMessage } from "../constants/mtss";
import { ResponseError } from "../error/response-error";
import { MtssAction, TeacherRole, type Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { MtssFocusAreaResponse, MtssRuleOptions } from "../model/mtss-model";
import { keyOf, openToAssignments, type AssignmentFacts } from "../utils/mtss-focus-area";
import { serializable } from "../utils/iep-transaction";
import type { MtssAllowedQuery, MtssFocusAreaActiveRequest, MtssFocusAreaQuery, MtssFocusAreaRequest, MtssFocusAreaUpdateRequest } from "../validation/mtss-validation";
import { ClassAccessService } from "./class-access-service";
import { MtssAccessService } from "./mtss-access-service";

const include = { rules: true, created_by: { select: { central_person_id: true, full_name: true, email: true } } } satisfies Prisma.MtssFocusAreaInclude;
type Row = Prisma.MtssFocusAreaGetPayload<{ include: typeof include }>;

const ruleData = (rules: MtssFocusAreaRequest["rules"]) =>
  rules.map((rule) => ({ subject_key: rule.subject_key, job_position_key: rule.job_position, role: rule.role }));

// The names a rule can show: a subject by its name and a job position as Central writes it, when the sync knows it.
async function labels() {
  const [subjects, positions] = await Promise.all([
    prismaClient.subject.findMany({ where: { own: false }, select: { name_key: true, name: true } }),
    prismaClient.teachingAssignment.findMany({ where: { member_job_position: { not: null } }, distinct: ["member_job_position"], select: { member_job_position: true } }),
  ]);
  return {
    subject: new Map(subjects.map((item) => [item.name_key, item.name])),
    position: new Map(positions.map((item) => [keyOf(item.member_job_position!), item.member_job_position!])),
  };
}

type Labels = Awaited<ReturnType<typeof labels>>;

const toResponse = (row: Row, names: Labels): MtssFocusAreaResponse => ({
  id: row.id,
  name: row.name,
  is_universal: row.is_universal,
  is_active: row.is_active,
  rules: row.rules
    .map((rule) => ({
      subject: rule.subject_key === null ? null : { key: rule.subject_key, name: names.subject.get(rule.subject_key) ?? rule.subject_key },
      job_position: rule.job_position_key === null ? null : (names.position.get(rule.job_position_key) ?? rule.job_position_key),
      role: rule.role,
    }))
    .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
  version: row.version,
  created_by: row.created_by ? { person_id: row.created_by.central_person_id, name: row.created_by.full_name ?? row.created_by.email } : null,
});

// The focus areas an intervention is made for, and who may make one for each.
export class MtssFocusAreaService {
  static async list(query: MtssFocusAreaQuery, principal: AuthPrincipal): Promise<MtssFocusAreaResponse[]> {
    if (query.is_active !== MtssActiveFilter.TRUE && !MtssAccessService.isManager(principal)) {
      throw new ResponseError(403, MtssErrorMessage.FOCUS_AREA_MANAGER_ONLY_FILTER);
    }
    const rows = await prismaClient.mtssFocusArea.findMany({
      where: query.is_active === MtssActiveFilter.ALL ? {} : { is_active: query.is_active === MtssActiveFilter.TRUE },
      include,
      orderBy: { name_key: "asc" },
    });
    const names = await labels();
    return rows.map((row) => toResponse(row, names));
  }

  static async get(id: string): Promise<MtssFocusAreaResponse> {
    const row = await prismaClient.mtssFocusArea.findUnique({ where: { id }, include });
    if (!row) throw new ResponseError(404, MtssErrorMessage.FOCUS_AREA_NOT_FOUND);
    return toResponse(row, await labels());
  }

  static async create(request: MtssFocusAreaRequest, principal: AuthPrincipal): Promise<MtssFocusAreaResponse> {
    const id = await serializable(async (tx) => {
      const taken = await tx.mtssFocusArea.count({ where: { name_key: request.name.toLowerCase() } });
      if (taken > 0) throw new ResponseError(409, MtssErrorMessage.FOCUS_AREA_EXISTS);
      const row = await tx.mtssFocusArea.create({
        data: { name: request.name, name_key: request.name.toLowerCase(), is_universal: request.is_universal, created_by_id: principal.user.id, rules: { create: ruleData(request.rules) } },
        select: { id: true },
      });
      await tx.mtssChange.create({ data: { focus_area_id: row.id, action: MtssAction.FOCUS_AREA_CREATED, changed_by_id: principal.user.id } });
      return row.id;
    });
    return MtssFocusAreaService.get(id);
  }

  // The rules are replaced as a whole with the version the person read.
  static async update(id: string, request: MtssFocusAreaUpdateRequest, principal: AuthPrincipal): Promise<MtssFocusAreaResponse> {
    await serializable(async (tx) => {
      const current = await tx.mtssFocusArea.findUnique({ where: { id }, select: { version: true } });
      if (!current) throw new ResponseError(404, MtssErrorMessage.FOCUS_AREA_NOT_FOUND);
      if (current.version !== request.expected_version) throw new ResponseError(409, MtssErrorMessage.VERSION_CONFLICT);
      const other = await tx.mtssFocusArea.count({ where: { name_key: request.name.toLowerCase(), id: { not: id } } });
      if (other > 0) throw new ResponseError(409, MtssErrorMessage.FOCUS_AREA_EXISTS);
      await tx.mtssFocusAreaRule.deleteMany({ where: { focus_area_id: id } });
      await tx.mtssFocusAreaRule.createMany({ data: ruleData(request.rules).map((rule) => ({ ...rule, focus_area_id: id })) });
      await tx.mtssFocusArea.update({ where: { id }, data: { name: request.name, name_key: request.name.toLowerCase(), is_universal: request.is_universal, version: { increment: 1 } } });
      await tx.mtssChange.create({ data: { focus_area_id: id, action: MtssAction.FOCUS_AREA_EDITED, changed_by_id: principal.user.id } });
    });
    return MtssFocusAreaService.get(id);
  }

  static async setActive(id: string, request: MtssFocusAreaActiveRequest, principal: AuthPrincipal): Promise<MtssFocusAreaResponse> {
    await serializable(async (tx) => {
      const current = await tx.mtssFocusArea.findUnique({ where: { id }, select: { version: true } });
      if (!current) throw new ResponseError(404, MtssErrorMessage.FOCUS_AREA_NOT_FOUND);
      if (current.version !== request.expected_version) throw new ResponseError(409, MtssErrorMessage.VERSION_CONFLICT);
      await tx.mtssFocusArea.update({ where: { id }, data: { is_active: request.is_active, version: { increment: 1 } } });
      await tx.mtssChange.create({ data: { focus_area_id: id, action: MtssAction.FOCUS_AREA_ACTIVE_CHANGED, changed_by_id: principal.user.id } });
    });
    return MtssFocusAreaService.get(id);
  }

  // What an administrator can pick for a rule: the subjects, the job positions teachers have in Central, and the roles.
  static async options(): Promise<MtssRuleOptions> {
    const [subjects, positions] = await Promise.all([
      prismaClient.subject.findMany({ where: { own: false }, select: { name_key: true, name: true }, orderBy: { name_key: "asc" } }),
      prismaClient.teachingAssignment.findMany({ where: { member_job_position: { not: null } }, distinct: ["member_job_position"], select: { member_job_position: true } }),
    ]);
    const seen = new Map<string, string>();
    for (const item of positions) seen.set(keyOf(item.member_job_position!), item.member_job_position!);
    return {
      subjects: subjects.map((item) => ({ key: item.name_key, name: item.name })),
      job_positions: [...seen.values()].sort((a, b) => a.localeCompare(b)),
      roles: Object.values(TeacherRole),
    };
  }

  // The focus areas the person may make an intervention for in a class. Someone with no write access gets none. A manager gets
  // every active area; a special education teacher who supports a student of the class gets every active area too, and the
  // student is checked when the intervention is made. A teacher gets the areas whose rules fit their assignments in the class.
  static async allowedFor(query: MtssAllowedQuery, principal: AuthPrincipal): Promise<MtssFocusAreaResponse[]> {
    await ClassAccessService.assertActiveClass(query.class_id);
    await ClassAccessService.rosterScope(query.class_id, principal);
    if (!MtssAccessService.canWriteCases(principal)) return [];

    const rows = await prismaClient.mtssFocusArea.findMany({ where: { is_active: true }, include, orderBy: { name_key: "asc" } });
    const names = await labels();
    if (MtssAccessService.isManager(principal)) return rows.map((row) => toResponse(row, names));

    const person = principal.claims.sub;
    const [assignments, supported] = await Promise.all([
      prismaClient.teachingAssignment.findMany({
        where: { class_id: query.class_id, member_person_id: person },
        select: { role: true, member_job_position: true, subject: { select: { name_key: true } } },
      }),
      prismaClient.student.count({ where: { class_id: query.class_id, is_active: true, supports: { some: { member_person_id: person } } } }),
    ]);
    if (supported > 0) return rows.map((row) => toResponse(row, names));
    const facts: AssignmentFacts[] = assignments.map((row) => ({ role: row.role, subject_key: row.subject?.name_key ?? null, job_position: row.member_job_position }));
    return rows
      .filter((row) => openToAssignments(row.rules.map((rule) => ({ subject_key: rule.subject_key, job_position_key: rule.job_position_key, role: rule.role })), facts))
      .map((row) => toResponse(row, names));
  }
}
