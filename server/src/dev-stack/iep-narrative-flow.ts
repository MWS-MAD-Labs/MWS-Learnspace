import { IepReviewCommand } from "../constants/iep";
import { IEP_REVIEW_KIND, isNarrativeReport, type IepNarrativePart } from "../constants/iep-narrative";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { IepReportNarrativeService } from "../service/iep-report-narrative-service";

type Values = Partial<Record<IepNarrativePart, unknown>>;

// The IEP reports are reviewed through their narrative, by the phases of the unit. A unit that has none for this kind gets them from `reviewers`,
// one phase for each list: for the seeds only, so a student made by them can be taken through the flow.
export async function ensureIepPhases(reportId: string, writer: AuthPrincipal, reviewers: AuthPrincipal[][]): Promise<void> {
  const report = await prismaClient.iepReport.findUniqueOrThrow({ where: { id: reportId }, select: { report_type: true, student: { select: { class: { select: { grade: { select: { unit_id: true } } } } } } } });
  const unitId = report.student.class?.grade.unit_id;
  if (!unitId) throw new Error("The student has no class, so no unit to review in");
  if (!isNarrativeReport(report.report_type)) throw new Error("A weekly report is approved with its plan, it has no review");
  const kind = IEP_REVIEW_KIND[report.report_type];
  if ((await prismaClient.unitReviewPhase.count({ where: { unit_id: unitId, kind } })) > 0) return;
  for (const [position, people] of reviewers.entries()) {
    await prismaClient.unitReviewPhase.create({ data: { unit_id: unitId, kind, position, updated_by_id: writer.user.id, reviewers: { create: people.map((person) => ({ user_id: person.user.id })) } } });
  }
}

// Writes the cards with the words given; a card not given keeps what it holds (the four of a week are in the evidence).
export async function writeIepCards(reportId: string, writer: AuthPrincipal, values: Values = {}): Promise<void> {
  for (const [part, value] of Object.entries(values) as [IepNarrativePart, unknown][]) {
    let section = (await IepReportNarrativeService.get(reportId, writer)).sections.find((row) => row.part === part);
    if (!section) continue;
    // The cards of a month are filled and done from its last week, so one that is done is opened first, which takes the narrative back from the reviewers.
    if (section.done) section = (await IepReportNarrativeService.reopen(reportId, part, writer)).sections.find((row) => row.part === part)!;
    await IepReportNarrativeService.save(reportId, part, { expected_version: section.version, value }, writer);
  }
}

// Writes the cards, marks every one as done, and takes the narrative through each phase: every reviewer of a phase approves.
export async function reviewIepByNarrative({ reportId, writer, reviewers, values = {} }: { reportId: string; writer: AuthPrincipal; reviewers: AuthPrincipal[][]; values?: Values }): Promise<void> {
  await ensureIepPhases(reportId, writer, reviewers);
  await writeIepCards(reportId, writer, values);
  const sections = (await IepReportNarrativeService.get(reportId, writer)).sections;
  for (const section of sections) {
    const current = (await IepReportNarrativeService.get(reportId, writer)).sections.find((row) => row.part === section.part)!;
    if (!current.done) await IepReportNarrativeService.done(reportId, section.part, current.version, writer);
  }
  for (const people of reviewers) {
    for (const person of people) {
      const narrative = await IepReportNarrativeService.get(reportId, person);
      await IepReportNarrativeService.decide(reportId, { command: IepReviewCommand.APPROVE, comment: "", expected_version: narrative.version }, person);
    }
  }
}
