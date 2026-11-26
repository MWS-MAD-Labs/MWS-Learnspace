import { describe, expect, it } from "vitest";
import { IepDeliveryState, IepNoticeState, IepReportStatus, IepReviewDecision } from "#lib/constants/iep.ts";
import { deliveryTrack, reportTimeline } from "#lib/utils/iep-report-timeline.ts";
import { person, report } from "./iep-report-fixtures.ts";

const review = (decision: IepReviewDecision, comment: string | null = null) => ({ id: crypto.randomUUID(), report_version: 1, decision, comment, actor: person("budi@millennia21.id", ["learnspace.iep.manage"], "SE Coordinator"), created_at: "2026-11-25T03:00:00.000Z", items: [] });

describe("the steps of a report", () => {
  it("starts with the report made, by whom and when", () => {
    const [made] = reportTimeline(report({ status: IepReportStatus.GENERATED, reviews: [], publication: null }));
    expect(made).toMatchObject({ title: "Report made", done: true, person: { name: "sari", role: "SE Teacher" } });
    expect(made!.when).toContain("Sept");
  });

  it("lists each send and decision with who, when and the comment of a revision", () => {
    const steps = reportTimeline(report({ status: IepReportStatus.REVISION_REQUESTED, reviews: [review(IepReviewDecision.SUBMITTED), review(IepReviewDecision.COORDINATOR_REVISION_REQUESTED, "Add a score")], publication: null }));
    expect(steps.map((step) => step.title)).toEqual(["Report made", "Sent for review", "Revision requested by the coordinator"]);
    expect(steps[2]).toMatchObject({ comment: "Add a score", person: { name: "budi", role: "SE Coordinator" } });
    expect(steps[1]!.person!.role).toBe("SE Coordinator");
  });

  it("says an approved report has not gone to the guardians yet, and when it has, to how many it went and how many read it", () => {
    const approved = report({ status: IepReportStatus.APPROVED, reviews: [review(IepReviewDecision.SUBMITTED), review(IepReviewDecision.COORDINATOR_APPROVED)], publication: null });
    expect(reportTimeline(approved).at(-1)).toMatchObject({ title: "Not sent to guardians yet", done: false });

    const sent = report({ ...approved, publication: { number: 1, report_version: 1, published_at: "2026-11-26T03:00:00.000Z", published_by: person("budi@millennia21.id", ["learnspace.iep.manage"], "SE Coordinator"), guardian_count: 2, acknowledged_count: 1 } });
    const last = reportTimeline(sent).at(-1)!;
    expect(last).toMatchObject({ title: "Sent to guardians", done: true });
    expect(last.detail).toBe("1 of 2 read it");
    expect(last.person).toMatchObject({ name: "budi" });
  });

  it("has no step for the guardians while the report is not approved", () => {
    const steps = reportTimeline(report({ status: IepReportStatus.COORDINATOR_REVIEW, reviews: [review(IepReviewDecision.SUBMITTED)], publication: null }));
    expect(steps.map((step) => step.title)).not.toContain("Not sent to guardians yet");
  });

  it("tells a delivery that is planned, held or failed, and a sent one with how many read it", () => {
    const base = report({ status: IepReportStatus.APPROVED, reviews: [review(IepReviewDecision.COORDINATOR_APPROVED)], publication: null });
    const last = (delivery: NonNullable<typeof base.delivery>) => reportTimeline(report({ ...base, delivery })).at(-1)!;
    const plain = { send_on: "2026-11-27", sent_at: null, guardian_count: 2, acknowledged_count: 0, note: null, can_send: true };

    expect(last({ ...plain, state: "SCHEDULED" as never })).toMatchObject({ title: "Scheduled for 27 Nov", done: false });
    expect(last({ ...plain, state: "HELD" as never })).toMatchObject({ title: "Held, not sent to guardians", done: false });
    expect(last({ ...plain, state: "FAILED" as never, note: "The student has no active guardian to send it to" })).toMatchObject({ title: "Could not be sent to guardians", detail: "The student has no active guardian to send it to", done: false });
    const sent = last({ ...plain, state: "SENT" as never, sent_at: "2026-11-27T03:00:00.000Z", acknowledged_count: 1 });
    expect(sent).toMatchObject({ title: "Sent to guardians", done: true });
    expect(sent.detail).toBe("1 of 2 read it");
  });
});

describe("the way of an approved report to the guardians", () => {
  const base = report({ status: IepReportStatus.APPROVED, reviews: [review(IepReviewDecision.SUBMITTED), review(IepReviewDecision.COORDINATOR_APPROVED)], publication: null, delivery: null });
  const by = person("budi@millennia21.id", ["learnspace.iep.manage"], "SE Coordinator");
  const sent = (count = 2, read = 0) => report({ ...base, delivery: { state: IepDeliveryState.SENT, send_on: null, sent_at: "2026-11-26T03:00:00.000Z", guardian_count: count, acknowledged_count: read, note: null, can_send: false }, publication: { number: 1, report_version: 1, published_at: "2026-11-26T03:00:00.000Z", published_by: by, guardian_count: count, acknowledged_count: read } });
  const guardian = (state: IepNoticeState | null, error: string | null = null) => ({ id: crypto.randomUUID(), full_name: "G", relationship: "MOTHER", acknowledged_at: null, notice: state ? { state, at: "2026-11-26T03:00:05.000Z", error } : null });
  const line = (steps: ReturnType<typeof deliveryTrack>, key: string) => steps.find((step) => step.key === key)!;

  it("has four stops, with the approval done by whom and when, and the rest not yet before it is sent", () => {
    const steps = deliveryTrack(base, []);
    expect(steps.map((step) => step.key)).toEqual(["approved", "portal", "email", "read"]);
    expect(line(steps, "approved")).toMatchObject({ status: "Done", tone: "success" });
    expect(line(steps, "approved").details).toEqual([expect.stringContaining("Nov"), "budi"]);
    expect(line(steps, "portal")).toMatchObject({ status: "Not Sent", tone: "neutral" });
    expect(line(steps, "email")).toMatchObject({ status: "Not Yet" });
    expect(line(steps, "read")).toMatchObject({ status: "Not Yet" });
  });

  it("tells a delivery planned, held or failed, in its own word and colour", () => {
    const stop = (delivery: NonNullable<typeof base.delivery>) => line(deliveryTrack(report({ ...base, delivery }), []), "portal");
    const plan = { state: IepDeliveryState.SCHEDULED, send_on: "2026-11-30", sent_at: null, guardian_count: 1, acknowledged_count: 0, note: null, can_send: true } as const;
    expect(stop(plan)).toMatchObject({ status: "Scheduled", tone: "info", details: ["Goes out 30 Nov"] });
    expect(stop({ ...plan, state: IepDeliveryState.HELD })).toMatchObject({ status: "Held", tone: "warning" });
    expect(stop({ ...plan, state: IepDeliveryState.FAILED, note: "No guardian" })).toMatchObject({ status: "Failed", tone: "danger", details: ["No guardian"] });
  });

  it("tells what became of the email: success, partly sent with the reason, failed, waiting for the portal, or not recorded", () => {
    const email = (guardians: ReturnType<typeof guardian>[]) => line(deliveryTrack(sent(guardians.length), guardians), "email");
    expect(email([guardian(IepNoticeState.SENT), guardian(IepNoticeState.SENT)])).toMatchObject({ status: "Success", tone: "success", details: ["2 of 2 sent"] });
    expect(email([guardian(IepNoticeState.SENT), guardian(IepNoticeState.FAILED, "smtp down")])).toMatchObject({ status: "Partly Sent", tone: "warning", details: ["1 of 2 sent", "smtp down"] });
    expect(email([guardian(IepNoticeState.FAILED, "smtp down")])).toMatchObject({ status: "Failed", tone: "danger", details: ["smtp down"] });
    expect(email([guardian(IepNoticeState.SKIPPED)])).toMatchObject({ status: "Waiting", tone: "info", details: ["Waiting for the portal to open"] });
    expect(email([guardian(IepNoticeState.SENT), guardian(IepNoticeState.SKIPPED)])).toMatchObject({ status: "Partly Sent", details: ["1 of 2 sent", "waiting for the portal to open"] });
    expect(email([guardian(null)])).toMatchObject({ status: "Not Recorded", tone: "neutral" });
  });

  it("counts the guardians who read it: waiting, some, or all", () => {
    expect(line(deliveryTrack(sent(2, 0), []), "read")).toMatchObject({ status: "Waiting", tone: "neutral", details: ["0 of 2 read it"] });
    expect(line(deliveryTrack(sent(2, 1), []), "read")).toMatchObject({ status: "Waiting", tone: "info", details: ["1 of 2 read it"] });
    expect(line(deliveryTrack(sent(2, 2), []), "read")).toMatchObject({ status: "Done", tone: "success", details: ["2 of 2 read it"] });
  });
});
