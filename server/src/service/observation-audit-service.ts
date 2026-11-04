import { OBSERVATION_AUDIT_ALL } from "../constants/observation";
import { SCHOOL_UTC_OFFSET } from "../constants/attendance";
import { ObservationAction, type Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { ObservationAuditResponse } from "../model/observation-model";
import { addDays } from "../utils/date";
import type { ObservationAuditQuery } from "../validation/observation-validation";
import { ObservationAccessService } from "./observation-access-service";

// The start of a school day, as a moment in time.
const startOfSchoolDay = (isoDate: string) => new Date(`${isoDate}T00:00:00${SCHOOL_UTC_OFFSET}`);

// Every step of an observation, and every time someone else read the answers, newest first.
// Limited to students in the unit scope of the user; the route checks the audit permission.
export class ObservationAuditService {
  static async list(query: ObservationAuditQuery, principal: AuthPrincipal): Promise<ObservationAuditResponse> {
    const students = await ObservationAccessService.unitStudentWhere(principal);
    const action = query.search?.toUpperCase().replaceAll(" ", "_");
    const search: Prisma.ObservationChangeWhereInput[] = query.search
      ? [
          { changed_by: { email: { contains: query.search, mode: "insensitive" } } },
          { changed_by: { full_name: { contains: query.search, mode: "insensitive" } } },
          { assignment: { student: { full_name: { contains: query.search, mode: "insensitive" } } } },
          { assignment: { student: { nis: { contains: query.search, mode: "insensitive" } } } },
          { assignment: { student: { class: { name: { contains: query.search, mode: "insensitive" } } } } },
          { assignment: { assigned_to_name: { contains: query.search, mode: "insensitive" } } },
          { assignment: { assigned_to_email: { contains: query.search, mode: "insensitive" } } },
          { assignment: { definition: { title: { contains: query.search, mode: "insensitive" } } } },
          ...(Object.values(ObservationAction).some((value) => value === action) ? [{ action: action as ObservationAction }] : []),
        ]
      : [];
    const where: Prisma.ObservationChangeWhereInput = {
      // from is the first school day and to the last, so the end is the start of the day after.
      created_at: { gte: startOfSchoolDay(query.from), lt: startOfSchoolDay(addDays(query.to, 1)) },
      ...(query.action === OBSERVATION_AUDIT_ALL ? {} : { action: query.action }),
      ...(search.length > 0 ? { OR: search } : {}),
      ...(students ? { assignment: { student: students } } : {}),
    };
    const [total, changes] = await Promise.all([
      prismaClient.observationChange.count({ where }),
      prismaClient.observationChange.findMany({
        where,
        orderBy: [{ created_at: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * query.size,
        take: query.size,
        include: {
          changed_by: { select: { email: true, full_name: true } },
          assignment: {
            select: {
              id: true,
              student: { select: { id: true, nis: true, full_name: true } },
              definition: { select: { title: true, version: true } },
            },
          },
        },
      }),
    ]);

    return {
      items: changes.map((change) => ({
        changed_at: change.created_at.toISOString(),
        changed_by: change.changed_by.email,
        changed_by_name: change.changed_by.full_name,
        action: change.action,
        assignment_id: change.assignment.id,
        student: change.assignment.student,
        definition: change.assignment.definition,
      })),
      paging: { page: query.page, size: query.size, total, total_pages: Math.max(1, Math.ceil(total / query.size)) },
    };
  }
}
