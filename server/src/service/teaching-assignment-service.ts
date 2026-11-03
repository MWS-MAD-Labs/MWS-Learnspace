import { prismaClient } from "../lib/prisma";
import {
  ASSIGNMENT_INCLUDE,
  byName,
  toTeachingAssignmentResponse,
  type TeachingAssignmentResponse,
} from "../model/class-model";

const compareAssignments = (left: TeachingAssignmentResponse, right: TeachingAssignmentResponse) =>
  byName(left.class, right.class) ||
  left.role.localeCompare(right.role) ||
  (left.subject?.name ?? "").localeCompare(right.subject?.name ?? "");

export class TeachingAssignmentService {
  // Matched by Central person id, so a changed email never loses the classes.
  static async listForPerson(centralPersonId: string): Promise<TeachingAssignmentResponse[]> {
    const rows = await prismaClient.teachingAssignment.findMany({
      where: { member_person_id: centralPersonId, class: { is_active: true } },
      include: ASSIGNMENT_INCLUDE,
    });
    return rows.map(toTeachingAssignmentResponse).sort(compareAssignments);
  }
}
