import { cleanup, render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { IepViewText } from "#lib/constants/copy.ts";
import { IepReportStatus } from "#lib/constants/iep.ts";
import { IepReportState } from "#lib/stores/iep-report.svelte.ts";
import { REPORT_ID, report } from "./iep-report-fixtures.ts";
import { IEP_STUDENT_ID } from "./iep-fixtures.ts";

const { goto, pageState } = vi.hoisted(() => ({ goto: vi.fn(), pageState: { url: new URL("http://app.test/iep/students/s/weekly?week=2026-09-14") } }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto, afterNavigate: () => undefined }));
vi.mock("$app/state", () => ({ page: { params: { id: "s" }, get url() { return pageState.url; } } }));

const { default: Bar } = await import("#lib/components/iep/IepWeekReviewBar.svelte");

const show = (over: Parameters<typeof report>[0] = {}) => {
  const state = new IepReportState(REPORT_ID);
  state.report = report({ status: IepReportStatus.COORDINATOR_REVIEW, can_submit: false, ...over });
  render(Bar, { state, studentId: IEP_STUDENT_ID });
  return state;
};

afterEach(() => {
  cleanup();
  goto.mockReset();
});

describe("the bar of the report at the top of the week", () => {
  it("gives the one who decides View, Revision and Approve, with where the report stands", () => {
    show({ can_review: true });

    expect(screen.getByText("Coordinator Review")).toBeInTheDocument();
    expect(screen.getAllByRole("button").map((button) => button.getAttribute("aria-label") ?? button.textContent?.trim())).toEqual(["View", "Revision", "Approve"]);
    // View is an icon with its name as the tooltip, not a button with a box and a word.
    expect(screen.getByRole("button", { name: "View" })).toHaveAttribute("title", "View");
  });

  it("gives everyone else only View, and nothing at all while there is no report", async () => {
    show({ can_review: false });

    expect(screen.getAllByRole("button").map((button) => button.getAttribute("aria-label"))).toEqual(["View"]);
    await userEvent.click(screen.getByRole("button", { name: "View" }));
    expect(goto).toHaveBeenCalledWith(`/iep/students/${IEP_STUDENT_ID}/reports/${REPORT_ID}/view`);
    cleanup();

    render(Bar, { state: null, studentId: IEP_STUDENT_ID });
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("opens the week as a review when Revision is pressed, keeping the week in the address", async () => {
    show({ can_review: true });

    await userEvent.click(screen.getByRole("button", { name: "Revision" }));

    expect(goto).toHaveBeenCalledWith("/iep/students/s/weekly?week=2026-09-14&revise=1");
  });

  it("gives the report of a semester a View menu that asks which of the two, without failing to draw", async () => {
    const state = new IepReportState(REPORT_ID);
    state.report = report({ status: IepReportStatus.COORDINATOR_REVIEW, can_submit: false, can_review: false });
    render(Bar, { state, studentId: IEP_STUDENT_ID, sheet: { href: "/iep/students/s/program" } });

    await userEvent.click(screen.getByRole("button", { name: "View" }));
    await userEvent.click(screen.getByRole("menuitem", { name: IepViewText.IEP_SEMESTER }));

    expect(goto).toHaveBeenCalledWith("/iep/students/s/program");
  });
});
