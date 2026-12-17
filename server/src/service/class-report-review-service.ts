import { prismaClient } from "../lib/prisma";
import type { ClassReportReviewResponse } from "../model/class-report-model";

// The trail of decisions on a class report. The report is reviewed through its narrative, by the review phases of its unit.
export class ClassReportReviewService {
  // Newest first.
  static async reviews(reportId: string): Promise<ClassReportReviewResponse[]> {
    const rows = await prismaClient.classReportReview.findMany({ where: { report_id: reportId }, orderBy: { created_at: "desc" }, select: { decision: true, comment: true, created_at: true, actor: { select: { full_name: true, email: true } } } });
    return rows.map((row) => ({ decision: row.decision, comment: row.comment, actor_name: row.actor.full_name ?? row.actor.email, created_at: row.created_at.toISOString() }));
  }
}
