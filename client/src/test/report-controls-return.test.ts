import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import MonthlyReportControls from "#lib/components/class-report/MonthlyReportControls.svelte";
import PeriodReportControls from "#lib/components/class-report/PeriodReportControls.svelte";
import type { ClassReportReviewState } from "#lib/stores/class-report-review.svelte.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));

const reviewOf = (status: string, canReview: boolean) => ({ report: { status, can_review: canReview }, sendAction: [], saving: false, openRevision: vi.fn(), approve: vi.fn() }) as unknown as ClassReportReviewState;
const controls = [
  ["Monthly", (review: ClassReportReviewState, onreturn: (() => void) | null, extra: object = {}) => render(MonthlyReportControls, { ...extra, month: "2026-12", canPrevious: true, canNext: false, onmonth: () => undefined, review, guardianHref: null, onreturn })],
  ["Mid Semester", (review: ClassReportReviewState, onreturn: (() => void) | null, extra: object = {}) => render(PeriodReportControls, { ...extra, kind: "Mid Semester", semesterName: "Semester 1", canPrevious: true, canNext: false, onsemester: () => undefined, review, guardianHref: null, onreturn })],
] as const;

describe.each(controls)("the controls of the %s report of a class", (_name, show) => {
  it("offer Revise and Approve while it waits for the reviewer, and no Back to Draft", () => {
    show(reviewOf("DIRECTOR_REVIEW", true), () => undefined);
    expect(screen.getByRole("button", { name: "Revise" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Approve" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Back to Draft" })).toBeNull();
  });

  it("offer Back to Draft where Revise stood once it is approved, to who may send it back", async () => {
    const onreturn = vi.fn();
    show(reviewOf("APPROVED", false), onreturn);
    expect(screen.queryByRole("button", { name: "Revise" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Back to Draft" }));
    expect(onreturn).toHaveBeenCalledOnce();
  });

  it("put the status after the Narrative | Report switch", () => {
    show(reviewOf("APPROVED", false), null, { view: "report" });
    const views = screen.getByRole("group", { name: "View" });
    const status = screen.getByText("Approved");
    expect(views.compareDocumentPosition(status) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("offer nothing of it to who may not", () => {
    show(reviewOf("APPROVED", false), null);
    expect(screen.queryByRole("button", { name: "Back to Draft" })).toBeNull();
  });
});
