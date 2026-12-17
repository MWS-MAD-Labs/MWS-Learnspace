import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { schoolYear } from "#lib/stores/school-year.svelte.ts";
import { classNarrativePath, classReportOverviewPath, classReportPath, classReportPublicationsPath, classReportStudentPath } from "#lib/constants/api.ts";
import { reportTrail } from "#lib/utils/class-report-review.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { ClassReportDecision } from "#lib/constants/class-report.ts";
import { session } from "#lib/stores/session.svelte.ts";
import { validMe } from "./auth-fixtures.ts";
import { CLASS_ID, mockApi, ok } from "./academic-fixtures.ts";

const pageState = vi.hoisted(() => ({ url: new URL("http://app.test/") }));

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));
vi.mock("$app/state", () => ({
  page: {
    params: { id: "7c1e0000-0000-4000-8000-000000000001", studentId: "a0000000-0000-4000-8000-000000000001" },
    get url() {
      return pageState.url;
    },
  },
}));

const { default: Harness } = await import("../routes/(app)/classes/[id]/monthly-report/+page.svelte");

const MONTH = "2026-11";
const ANA = "a0000000-0000-4000-8000-000000000001";
const overview = { month: MONTH, status: "DRAFT", subjects: [], students: [] };
const student = { student: { id: ANA, full_name: "Ana Lestari", nick_name: "Ana", gender: "FEMALE" }, month: MONTH, status: "DRAFT", areas_of_growth: "", goals_next_month: "", classroom_support: "", parental_support: "", closing: "", version: 0, can_write: false, subjects: [], photos: [] };
// What the page of a student reads besides the report: the student, the overview, and what the guardians were given.
const around = { [classReportOverviewPath(CLASS_ID, MONTH)]: [ok(overview)], [classReportStudentPath(CLASS_ID, MONTH, ANA)]: [ok(student)], [classReportPublicationsPath(CLASS_ID, MONTH, ANA)]: [ok({ items: [] })] };
const base = { id: "d0000000-0000-4000-8000-000000000001", month: MONTH, version: 3, subjects: [], reviews: [], delivery: null, can_resend: false };
const report = (overrides: Record<string, unknown>) => ({ ...base, status: "DRAFT", ...overrides });


// The months of the school year are known: the page opens the month asked for.
beforeEach(() => {
  schoolYear.loaded = true;
  schoolYear.periodMonths = [];
});

describe("the review of the monthly report on the page of the class", () => {
  beforeEach(() => {
    session.user = validMe();
    pageState.url = new URL(`http://app.test/classes/${CLASS_ID}/monthly-report?month=${MONTH}&view=report`);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("opens the Narrative look of the tab while the narrative is not approved, and switches to the Report look", async () => {
    pageState.url = new URL(`http://app.test/classes/${CLASS_ID}/monthly-report?month=${MONTH}`);
    const { goto } = await import("$app/navigation");
    mockApi({ [classReportPath(CLASS_ID, MONTH)]: [ok(report({}))], [classNarrativePath(CLASS_ID, MONTH)]: [{ status: 404, body: {} }], ...around });
    render(Harness);

    const views = await screen.findByRole("group", { name: "View" });
    expect(within(views).getByRole("radio", { name: "Narrative" })).toBeChecked();
    await userEvent.click(within(views).getByRole("radio", { name: "Report" }));
    expect(goto).toHaveBeenLastCalledWith(`/classes/${CLASS_ID}/monthly-report?month=${MONTH}&view=report`, { replaceState: true });
  });

  it("keeps the Report look the address asks for", async () => {
    mockApi({ [classReportPath(CLASS_ID, MONTH)]: [ok(report({}))], ...around });
    render(Harness);

    expect(within(await screen.findByRole("group", { name: "View" })).getByRole("radio", { name: "Report" })).toBeChecked();
  });

  it("shows where the report stands in the bar and nothing to do to someone with no part in it", async () => {
    mockApi({ [classReportPath(CLASS_ID, MONTH)]: [ok(report({ status: "COORDINATOR_REVIEW" }))], ...around });
    render(Harness);

    expect(await screen.findByText("Coordinator Review")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Send" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
  });

  it("offers no Send to Coordinator nor an Approve of its own to anyone: the report is reviewed through its narrative", async () => {
    session.user = validMe({ permissions: [...validMe().permissions, Permission.REPORT_WRITE, Permission.REPORT_MANAGE, Permission.REPORT_APPROVE] });
    mockApi({ [classReportPath(CLASS_ID, MONTH)]: [ok(report({}))], ...around });
    render(Harness);

    expect(await screen.findByText("Draft")).toBeInTheDocument();
    for (const name of ["Send", "Approve", "Revise"]) expect(screen.queryByRole("button", { name })).toBeNull();
  });
});

describe("who reviews and how the trail reads", () => {
  it("reads each step with what was decided, by whom and the reason", () => {
    const steps = reportTrail([
      { decision: ClassReportDecision.COORDINATOR_REVISION_REQUESTED, comment: "Add more.", actor_name: "Koordinator SE", created_at: "2026-11-27T04:00:00.000Z" },
      { decision: ClassReportDecision.SUBMITTED, comment: "", actor_name: "Wali Kelas", created_at: "2026-11-26T04:00:00.000Z" },
    ]);
    expect(steps.map((step) => [step.what, step.who, step.comment])).toEqual([
      ["Sent back by the coordinator", "Koordinator SE", "Add more."],
      ["Sent to the coordinator", "Wali Kelas", ""],
    ]);
    expect(steps[0]!.when).toContain("2026");
  });
});
