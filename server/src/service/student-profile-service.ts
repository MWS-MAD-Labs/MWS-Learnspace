import { prismaClient } from "../lib/prisma";
import type { StudentProfile } from "../model/class-report-model";
import { formatIsoDate } from "../utils/date";

// The profile of a student on the cover of a report: the date of birth, the father and the mother with the number of each, and the address. The first of each kind of
// parent, the primary one first. The same for the Mid Semester, the Semester and the Monthly report, so the family reads one profile.
export class StudentProfileService {
  // Null when the student is not in the class.
  static async of(classId: string, studentId: string): Promise<{ profile: StudentProfile; className: string } | null> {
    const row = await prismaClient.student.findFirst({ where: { id: studentId, class_id: classId }, select: { birth_date: true, address: true, class: { select: { name: true } } } });
    if (!row) return null;
    const parents = await prismaClient.guardian.findMany({ where: { student_id: studentId, is_active: true, relationship: { in: ["FATHER", "MOTHER"] } }, orderBy: [{ is_primary: "desc" }, { full_name: "asc" }], select: { relationship: true, full_name: true, phone: true } });
    const parent = (relationship: "FATHER" | "MOTHER") => parents.find((guardian) => guardian.relationship === relationship);
    return {
      className: row.class?.name ?? "",
      profile: { birth_date: row.birth_date ? formatIsoDate(row.birth_date) : null, father: parent("FATHER")?.full_name ?? null, mother: parent("MOTHER")?.full_name ?? null, father_phone: parent("FATHER")?.phone ?? null, mother_phone: parent("MOTHER")?.phone ?? null, address: row.address },
    };
  }
}
