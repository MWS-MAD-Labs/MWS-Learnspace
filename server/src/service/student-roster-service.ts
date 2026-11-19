import { StudentStatus } from "../constants/roster";
import { MtssCaseStatus, type Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { rosterPagingOf, type RosterPaging, type RosterStudentRow } from "../model/roster-model";
import type { RosterQuery } from "../validation/roster-validation";

const OPEN_CASE: MtssCaseStatus[] = [
  MtssCaseStatus.INTAKE,
  MtssCaseStatus.DATA_REVIEW,
  MtssCaseStatus.PLANNING,
  MtssCaseStatus.ACTIVE,
  MtssCaseStatus.UNDER_REVIEW,
  MtssCaseStatus.MONITORING,
];

export type RosterOptions = {
  // The person who asked, so the roster can mark their own students.
  personId: string;
  // Whether the roster says since when each student has an open MTSS case. Only for someone who may read MTSS.
  withDuration: boolean;
};

// The student list of a class and of MTSS: the same fields, filters, sort and paging, over the students a caller reaches.
export class StudentRosterService {
  static async list(reach: Prisma.StudentWhereInput, query: RosterQuery, options: RosterOptions): Promise<{ items: RosterStudentRow[]; paging: RosterPaging }> {
    const search = query.search;
    const where: Prisma.StudentWhereInput = {
      AND: [
        reach,
        // Active unless the list asks for the inactive ones.
        { is_active: query.status !== StudentStatus.INACTIVE },
        ...(query.gender ? [{ gender: query.gender }] : []),
        ...(search ? [{ OR: [{ full_name: { contains: search, mode: "insensitive" as const } }, { nis: { contains: search } }] }] : []),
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
          ...(options.withDuration ? { mtss_cases: { where: { status: { in: OPEN_CASE } }, select: { opened_at: true } } } : {}),
        },
        // NIS can be empty: those come last either way, and the name settles ties.
        orderBy: query.sort ? [{ nis: { sort: query.order, nulls: "last" } }, { full_name: "asc" }] : [{ full_name: "asc" }],
        skip: (query.page - 1) * query.size,
        take: query.size,
      }),
    ]);
    return {
      items: rows.map((row) => {
        const opened = "mtss_cases" in row ? row.mtss_cases.map((entry) => entry.opened_at) : [];
        return {
          id: row.id,
          nis: row.nis,
          full_name: row.full_name,
          class: row.class,
          grade: row.grade,
          gender: row.gender,
          is_active: row.is_active,
          se_teachers: row.supports.map((support) => ({ person_id: support.member_person_id, name: support.member_name, is_you: support.member_person_id === options.personId })),
          open_since: opened.length === 0 ? null : opened.reduce((oldest, at) => (at < oldest ? at : oldest)).toISOString(),
        };
      }),
      paging: rosterPagingOf(query.page, query.size, total),
    };
  }
}
