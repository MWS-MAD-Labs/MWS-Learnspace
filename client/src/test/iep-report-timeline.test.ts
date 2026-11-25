import { describe, expect, it } from "vitest";
import { IepReportStatus, IepReviewDecision } from "#lib/constants/iep.ts";
import { reportTimeline } from "#lib/utils/iep-report-timeline.ts";
import { report } from "./iep-report-fixtures.ts";

const review = (decision: IepReviewDecision, comment: string | null = null) => ({ id: crypto.randomUUID(), report_version: 1, decision, comment, actor: "budi@millennia21.id", created_at: "2026-11-25T03:00:00.000Z" });

describe("the steps of a report", () => {
  it("starts with the report made, by whom and when", () => {
    const [made] = reportTimeline(report({ status: IepReportStatus.GENERATED, reviews: [], publication: null }));
    expect(made).toMatchObject({ title: "Report made", done: true });
    expect(made!.detail).toContain("by sari");
  });

  it("lists each send and decision with who, when and the comment of a revision", () => {
    const steps = reportTimeline(report({ status: IepReportStatus.REVISION_REQUESTED, reviews: [review(IepReviewDecision.SUBMITTED), review(IepReviewDecision.COORDINATOR_REVISION_REQUESTED, "Add a score")], publication: null }));
    expect(steps.map((step) => step.title)).toEqual(["Report made", "Sent for review", "Revision requested by the coordinator"]);
    expect(steps[2]).toMatchObject({ comment: "Add a score" });
    expect(steps[2]!.detail).toContain("by budi");
  });

  it("says an approved report has not gone to the guardians yet, and when it has, to how many it went and how many read it", () => {
    const approved = report({ status: IepReportStatus.APPROVED, reviews: [review(IepReviewDecision.SUBMITTED), review(IepReviewDecision.COORDINATOR_APPROVED)], publication: null });
    expect(reportTimeline(approved).at(-1)).toMatchObject({ title: "Not sent to guardians yet", done: false });

    const sent = report({ ...approved, publication: { number: 1, report_version: 1, published_at: "2026-11-26T03:00:00.000Z", published_by: "budi@millennia21.id", guardian_count: 2, acknowledged_count: 1 } });
    const last = reportTimeline(sent).at(-1)!;
    expect(last).toMatchObject({ title: "Sent to guardians", done: true });
    expect(last.detail).toContain("1 of 2 read it");
  });

  it("has no step for the guardians while the report is not approved", () => {
    const steps = reportTimeline(report({ status: IepReportStatus.COORDINATOR_REVIEW, reviews: [review(IepReviewDecision.SUBMITTED)], publication: null }));
    expect(steps.map((step) => step.title)).not.toContain("Not sent to guardians yet");
  });
});
