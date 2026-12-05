import { cleanup, render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { IepViewText } from "#lib/constants/copy.ts";
import { IepReportStatus } from "#lib/constants/iep.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { session } from "#lib/stores/session.svelte.ts";
import { IepReportState } from "#lib/stores/iep-report.svelte.ts";
import { validMe } from "./auth-fixtures.ts";
import { REPORT_ID, report } from "./iep-report-fixtures.ts";
import { IEP_STUDENT_ID } from "./iep-fixtures.ts";

const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto, afterNavigate: () => undefined }));

const { default: Bar } = await import("#lib/components/iep/IepWeekReviewBar.svelte");

const WRITER = [Permission.USE, Permission.IEP_READ, Permission.IEP_WRITE];

const show = (over: Parameters<typeof report>[0] = {}, permissions: string[] = WRITER) => {
  session.user = validMe({ permissions });
  const state = new IepReportState(REPORT_ID);
  state.report = report({ status: IepReportStatus.EDITOR_REVIEW, ...over });
  render(Bar, { state, studentId: IEP_STUDENT_ID });
  return state;
};

afterEach(() => {
  cleanup();
  goto.mockReset();
  session.user = null;
});

const names = () => screen.getAllByRole("button").map((button) => button.getAttribute("aria-label") ?? button.textContent?.trim());

describe("the bar of the report at the top of the week", () => {
  it("gives View and the way to the narrative, with where the report stands, and no decision of its own", () => {
    show();

    expect(screen.getByText("In Review")).toBeInTheDocument();
    expect(names()).toEqual(["View", "Review Narrative"]);
    // View is an icon with its name as the tooltip, not a button with a box and a word.
    expect(screen.getByRole("button", { name: "View" })).toHaveAttribute("title", "View");
  });

  it("asks the SE teacher to write the narrative while the report waits to be written or was sent back, and a reader only to open it", async () => {
    show({ status: IepReportStatus.GENERATED });
    expect(names()).toEqual(["View", "Write Narrative"]);
    await userEvent.click(screen.getByRole("button", { name: "Write Narrative" }));
    expect(goto).toHaveBeenCalledWith(`/iep/narrative/${REPORT_ID}`);
    cleanup();

    show({ status: IepReportStatus.REVISION_REQUESTED }, [Permission.USE, Permission.IEP_READ]);
    expect(names()).toEqual(["View"]);
    cleanup();

    show({ status: IepReportStatus.APPROVED }, [Permission.USE, Permission.IEP_READ]);
    expect(names()).toEqual(["View", "Narrative"]);
  });

  it("opens the sheet with View, and draws nothing while there is no report", async () => {
    show();
    await userEvent.click(screen.getByRole("button", { name: "View" }));
    expect(goto).toHaveBeenCalledWith(`/iep/students/${IEP_STUDENT_ID}/reports/${REPORT_ID}/view`);
    cleanup();

    render(Bar, { state: null, studentId: IEP_STUDENT_ID });
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("gives the report of a semester a View menu that asks which of the two, without failing to draw", async () => {
    const state = new IepReportState(REPORT_ID);
    state.report = report({ status: IepReportStatus.EDITOR_REVIEW });
    render(Bar, { state, studentId: IEP_STUDENT_ID, sheet: { href: "/iep/students/s/program" } });

    await userEvent.click(screen.getByRole("button", { name: "View" }));
    await userEvent.click(screen.getByRole("menuitem", { name: IepViewText.IEP_SEMESTER }));

    expect(goto).toHaveBeenCalledWith("/iep/students/s/program");
  });
});
