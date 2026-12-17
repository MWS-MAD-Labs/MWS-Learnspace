import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import MonthlyReportControls from "#lib/components/class-report/MonthlyReportControls.svelte";
import PeriodReportControls from "#lib/components/class-report/PeriodReportControls.svelte";
import type { ClassReportReviewState } from "#lib/stores/class-report-review.svelte.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));

const reviewOf = (status: string) => ({ report: { status }, saving: false }) as unknown as ClassReportReviewState;
const controls = [
  ["Monthly", (review: ClassReportReviewState, onreturn: (() => void) | null, extra: object = {}) => render(MonthlyReportControls, { ...extra, month: "2026-12", canPrevious: true, canNext: false, onmonth: () => undefined, review, guardianHref: null, onreturn })],
  ["Mid Semester", (review: ClassReportReviewState, onreturn: (() => void) | null, extra: object = {}) => render(PeriodReportControls, { ...extra, kind: "Mid Semester", semesterName: "Semester 1", canPrevious: true, canNext: false, onsemester: () => undefined, review, guardianHref: null, onreturn })],
] as const;

describe.each(controls)("the controls of the %s report of a class", (_name, show) => {
  it("offer no Revise nor Approve of their own: the report is reviewed through its narrative", () => {
    show(reviewOf("DIRECTOR_REVIEW"), null);
    for (const name of ["Revise", "Approve", "Back to Draft"]) expect(screen.queryByRole("button", { name })).toBeNull();
  });

  it("offer Back to Draft where Revise stood once it is approved, to who may send it back", async () => {
    const onreturn = vi.fn();
    show(reviewOf("APPROVED"), onreturn);
    expect(screen.queryByRole("button", { name: "Revise" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Back to Draft" }));
    expect(onreturn).toHaveBeenCalledOnce();
  });

  it("put the status after the Narrative | Report switch", () => {
    show(reviewOf("APPROVED"), null, { view: "report" });
    const views = screen.getByRole("group", { name: "View" });
    const status = screen.getByText("Approved");
    expect(views.compareDocumentPosition(status) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("offer nothing of it to who may not", () => {
    show(reviewOf("APPROVED"), null);
    expect(screen.queryByRole("button", { name: "Back to Draft" })).toBeNull();
  });
});
