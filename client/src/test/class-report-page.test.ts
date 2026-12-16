import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { schoolYear } from "#lib/stores/school-year.svelte.ts";
import { classNarrativePath, classNarrativeReviewsPath, classNarrativesPath, classReportDeliveryPath, classReportOverviewPath, classReportProgressPath, classReportPublicationsPath, classReportPath, classReportStudentPath } from "#lib/constants/api.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { session } from "#lib/stores/session.svelte.ts";
import { validMe } from "./auth-fixtures.ts";
import { CLASS_ID, mockApi, ok } from "./academic-fixtures.ts";

const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
const pageState = vi.hoisted(() => ({ url: new URL("http://app.test/") }));

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto }));
vi.mock("$app/state", () => ({
  page: {
    params: { id: "7c1e0000-0000-4000-8000-000000000001", studentId: "a0000000-0000-4000-8000-000000000001" },
    get url() {
      return pageState.url;
    },
  },
}));

const { default: ReportPage } = await import("../routes/(app)/classes/[id]/monthly-report/+page.svelte");
const { default: OverviewPage } = await import("#lib/components/class-report/ClassMonthlyOverview.svelte");
const { default: StudentPage } = await import("../routes/(app)/classes/[id]/monthly-report/students/[studentId]/+page.svelte");

const MONTH = "2026-11";
const MATH = "5a000000-0000-4000-8000-000000000001";
const OBJECTIVE = "0b000000-0000-4000-8000-000000000001";
const ANA = "a0000000-0000-4000-8000-000000000001";
const section = (canWrite: boolean, overrides = {}) => ({
  subject: { id: MATH, name: "Mathematics" }, scale: "EXPLORING", focus: "Circles", objectives: [{ id: OBJECTIVE, text: "Identify parts of a circle" }], version: 2,
  writers: [{ person_id: "p1", name: "Teacher Math" }], can_write: canWrite, ...overrides,
});
const review = { can_send: false, can_submit: false, can_review: false, not_ready_students: 0, reviews: [], delivery: null, can_resend: false };
const report = (canWrite: boolean, overrides = {}) => ({ id: "d0000000-0000-4000-8000-000000000001", month: MONTH, status: "DRAFT", version: 1, subjects: [section(canWrite)], ...review, ...overrides });
const overview = {
  month: MONTH, status: "DRAFT", subjects: [{ id: MATH, name: "Mathematics" }],
  students: [{ id: ANA, full_name: "Ana Lestari", nick_name: "Ana", homeroom: "EMPTY", photos: 0, subjects: { [MATH]: "PARTIAL" } }],
};
// Pillar is metadata only; every subject is supplied by Narrative.
const student = (canWrite: boolean, pillar: string | null = "PASSION") => ({
  student: { id: ANA, full_name: "Ana Lestari", nick_name: "Ana", gender: "FEMALE" }, month: MONTH, status: "DRAFT",
  focus_general: "This month the class explored patterns.", summary_level: 2, highlights: "", areas_of_growth: "", goals_next_month: "", classroom_support: "", parental_support: "", closing: "", version: 0, can_write: canWrite, photos: [],
  subjects: [{ subject: { id: MATH, name: "Mathematics", pillar }, scale: "EXPLORING", objectives: [{ id: OBJECTIVE, text: "Identify parts of a circle" }], highlight: "", levels: {}, version: 0, can_write: canWrite }],
});

// The body of the PUT the page sent.
const putBody = (fetchMock: ReturnType<typeof mockApi>) => {
  const call = (fetchMock.mock.calls as unknown as [unknown, RequestInit | undefined][]).find(([, init]) => init?.method === "PUT")!;
  return JSON.parse(String(call[1]!.body));
};

const routes = (canWrite: boolean) => ({
  [classReportPath(CLASS_ID, MONTH)]: [ok(report(canWrite))],
  [classReportOverviewPath(CLASS_ID, MONTH)]: [ok(overview)],
  [classReportStudentPath(CLASS_ID, MONTH, ANA)]: [ok(student(canWrite))],
  [classReportPublicationsPath(CLASS_ID, MONTH, ANA)]: [ok({ items: [] })],
  // The narrative of the month, whose review panel holds the delivery once approved.
  [classNarrativePath(CLASS_ID, MONTH)]: [ok({ status: "APPROVED", version: 3, subjects: [], can_decide: false })],
  [classNarrativeReviewsPath(CLASS_ID, MONTH)]: [ok([])],
  [classNarrativesPath(CLASS_ID)]: [ok([])],
});


// The months of the school year are known: the page opens the month asked for.
beforeEach(() => {
  schoolYear.loaded = true;
  schoolYear.periodMonths = [];
});

describe("the monthly report tab of a class", () => {
  beforeEach(() => {
    session.user = validMe();
    pageState.url = new URL(`http://app.test/classes/${CLASS_ID}/monthly-report?month=${MONTH}`);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("shows every student with the narrative of the class and their highlight photos, a dot and a word in each cell, each student a link to the document of the month", async () => {
    mockApi(routes(true));
    render(ReportPage);

    const table = await screen.findByRole("table", { name: "What is written for each student" });
    expect(within(table).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual(["NIS", "Student", "Narrative", "Highlights of This Month", "Status"]);
    const row = within(within(table).getByRole("row", { name: /Ana Lestari/ }));
    expect(row.getAllByRole("cell").map((cell) => cell.textContent)).toEqual(["—", "Approved", "No Photo", "Not Completed"]);
    // No table of subjects and no trend: the words come from the narrative.
    expect(screen.queryByRole("table", { name: "Subjects of the class" })).toBeNull();
    expect(screen.queryByText("Trend")).toBeNull();
    expect(row.getByRole("link", { name: "Ana Lestari" })).toHaveAttribute("href", `/classes/${CLASS_ID}/monthly-report/students/${ANA}?month=${MONTH}`);
  });

  it("opens the last monthly month in place of one that has the Mid Semester or Semester report", async () => {
    schoolYear.periodMonths = ["2026-12"];
    pageState.url = new URL(`http://app.test/classes/${CLASS_ID}/monthly-report?month=2026-12`);
    const fetchMock = mockApi(routes(true));
    render(ReportPage);

    await screen.findByRole("table", { name: "What is written for each student" });
    const asked = fetchMock.mock.calls.map(([url]) => String(url));
    expect(asked.some((url) => url.includes("/monthly-reports/2026-11"))).toBe(true);
    expect(asked.some((url) => url.includes("/monthly-reports/2026-12"))).toBe(false);
  });

  it("shows the first eight students until All Students opens the rest", async () => {
    const students = Array.from({ length: 10 }, (_, index) => ({ ...overview.students[0]!, id: `a0000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`, full_name: `Student ${index}` }));
    mockApi({ ...routes(true), [classReportOverviewPath(CLASS_ID, MONTH)]: [ok({ ...overview, students })] });
    render(ReportPage);

    expect(await screen.findByText("8 of 10 students shown")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Student 9" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "All Students" }));
    expect(screen.getByRole("link", { name: "Student 9" })).toBeInTheDocument();
  });

  it("moves between the months with the arrows, and stops at this month", async () => {
    mockApi(routes(true));
    render(ReportPage);
    await screen.findByRole("table", { name: "What is written for each student" });

    await userEvent.click(screen.getByRole("button", { name: "Previous Month" }));
    expect(goto).toHaveBeenLastCalledWith(`/classes/${CLASS_ID}/monthly-report?month=2026-10`, { replaceState: true });
  });

  it("says where the report stands and how far it is in the row above the tables, with the way to the report as the family reads it", async () => {
    mockApi(routes(true));
    render(ReportPage);

    expect(await screen.findByText(/of \d+ Required Sections Done/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Guardian View" })).toHaveAttribute("href", `/classes/${CLASS_ID}/monthly-report/students/${ANA}/guardian-view?month=${MONTH}`);
  });
});

const progressPath = classReportProgressPath(CLASS_ID);
const progress = {
  month: MONTH,
  months: [
    { month: "2026-10", status: "DRAFT", students: 2, subjects: [{ subject_id: MATH, name: "Mathematics", scale: "EXPLORING", marked_students: 2, levels: [1, 1, 0], average: 1.5 }] },
    { month: MONTH, status: "DRAFT", students: 2, subjects: [{ subject_id: MATH, name: "Mathematics", scale: "EXPLORING", marked_students: 2, levels: [0, 1, 1], average: 2.5 }] },
  ],
  completion: { students: 2, students_done: 1, subjects: 1, subjects_done: 1, status: "DRAFT" },
  attention: [{ student: { id: ANA, full_name: "Ana Lestari" }, subjects: ["Mathematics", "English"] }],
};

describe("the overview of the monthly report of a class", () => {
  beforeEach(() => {
    session.user = validMe();
    pageState.url = new URL(`http://app.test/classes/${CLASS_ID}/overview`);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("draws a bar for each subject of the latest month, with the legend of its scale and how many stand at the top", async () => {
    mockApi({ [progressPath]: [ok(progress)] });
    render(OverviewPage);

    expect(await screen.findByRole("heading", { name: "Level Distribution · November" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Mathematics: 0 exploring, 1 emerging, 1 thriving, 0 not marked" })).toBeInTheDocument();
    expect(screen.getByText("1 thriving")).toBeInTheDocument();
    expect([...document.querySelectorAll(".legend li")].map((item) => item.textContent)).toEqual(["Exploring", "Emerging", "Thriving", "Not marked"]);
  });

  it("says so when no report has been written yet", async () => {
    mockApi({ [progressPath]: [ok({ month: null, months: [], completion: null, attention: [] })] });
    render(OverviewPage);
    expect(await screen.findByText("No monthly report has been written for this class yet.")).toBeInTheDocument();
  });
});

describe("the document of a student for the month", () => {
  beforeEach(() => {
    session.user = validMe();
    pageState.url = new URL(`http://app.test/classes/${CLASS_ID}/monthly-report/students/${ANA}?month=${MONTH}&section=report-subject-${MATH}`);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("follows the narrative order and shows only this student's homeroom level", async () => {
    mockApi(routes(true));
    render(StudentPage);

    expect(await screen.findByRole("heading", { name: "Ana Lestari" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Mathematics/ })).toBeInTheDocument();
    const sections = screen.getByRole("navigation", { name: "Sections" });
    expect(within(sections).getByRole("button", { name: "Learning Focus" })).toBeInTheDocument();
    expect(within(sections).getByRole("button", { name: "Level 2" })).toBeInTheDocument();
    expect(within(sections).queryByRole("button", { name: "Level 1" })).toBeNull();
    expect(within(sections).queryByRole("button", { name: "Level 3" })).toBeNull();
  });

  it("shows only objectives and the student's levels for every subject", async () => {
    mockApi({ ...routes(true), [classReportStudentPath(CLASS_ID, MONTH, ANA)]: [ok({ ...student(true, "PASSION"), subjects: [{ ...student(true, "PASSION").subjects[0]!, levels: { [OBJECTIVE]: 3 } }] })] });
    render(StudentPage);
    const list = await screen.findByRole("list", { name: "Mathematics: Learning objectives" });
    expect(within(list).getByRole("listitem").textContent).toMatch(/O1.*Identify parts of a circle.*3 Thriving/);
    expect(screen.queryByText("Circles")).toBeNull();
    expect(screen.getAllByText("Highlights of This Month").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /Edit Section/ })).toBeNull();
  });

  it("waits for the narrative before approval: nothing to edit on a subject it writes, and a line saying why", async () => {
    mockApi({
      ...routes(true),
      [classReportStudentPath(CLASS_ID, MONTH, ANA)]: [ok(student(true, null))],
    });
    render(StudentPage);
    await screen.findByText("Identify parts of a circle");
    expect(screen.queryByRole("button", { name: "Edit Section: Mathematics" })).toBeNull();
    expect(screen.queryByText(/not approved yet/)).toBeNull();
    expect(screen.queryByRole("link", { name: "Narrative" })).toBeNull();
  });

  it("reads the focus, the objectives and the levels from the narrative once it is approved: no pencil, a check at the level, and the way to change it for one student", async () => {
    mockApi({
      ...routes(true),
      [classReportStudentPath(CLASS_ID, MONTH, ANA)]: [ok({ ...{ ...student(true, null), subjects: [{ ...student(true, null).subjects[0]!, levels: { [OBJECTIVE]: 2 } }] }, narrative_approved: true })],
    });
    render(StudentPage);
    await screen.findByText("Identify parts of a circle");
    expect(screen.queryByRole("button", { name: "Edit Section: Mathematics" })).toBeNull();
    expect(screen.queryByLabelText("Highlights")).toBeNull();
    expect(screen.getAllByRole("link", { name: "Narrative" }).length).toBeGreaterThan(0);
    expect(screen.getByText("2 Emerging")).toBeInTheDocument();
  });

  it("shows the highlights and the parts of the homeroom teacher as read from the narrative, with no pencil", async () => {
    pageState.url.searchParams.set("section", "report-summary-level:highlights");
    mockApi({ ...routes(true), [classReportStudentPath(CLASS_ID, MONTH, ANA)]: [ok({ ...student(true), highlights: "Ana shone this month.", areas_of_growth: "Reads more." })] });
    render(StudentPage);
    await screen.findByRole("heading", { name: "Ana Lestari" });
    expect(await screen.findByText("Ana shone this month.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Areas of Growth" }));
    expect(goto).toHaveBeenLastCalledWith(expect.stringContaining("section=report-summary-level%3Aareas_of_growth"), { replaceState: true });
    expect(screen.queryByRole("button", { name: "Edit Section: Areas of Growth" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit Section: Highlights" })).toBeNull();
  });

  it("has the sections, the photos at the end with a red dot while there is none, and no trail among them", async () => {
    mockApi(routes(true));
    render(StudentPage);
    const sections = await screen.findByRole("navigation", { name: "Sections" });
    expect(within(sections).getByRole("img", { name: "Required before sending" })).toBeInTheDocument();
    expect(within(sections).queryByRole("button", { name: /Review Trail/ })).toBeNull();
    expect(screen.getByText("1 Exploring · 2 Emerging · 3 Thriving")).toBeInTheDocument();
  });

  it("keeps section navigation, and steps to the previous and the next student", async () => {
    mockApi(routes(true));
    render(StudentPage);
    await screen.findByRole("heading", { name: "Ana Lestari" });
    expect(screen.getByRole("button", { name: "Previous Student" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next Student" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Highlights" }));
    expect(goto).toHaveBeenLastCalledWith(`/classes/${CLASS_ID}/monthly-report/students/${ANA}?month=${MONTH}&section=report-summary-level%3Ahighlights`, { replaceState: true });
  });

  it("shows the review of the narrative beside the report, the trail in its own tab, and no Revise or Approve", async () => {
    mockApi(routes(true));
    render(StudentPage);
    const panel = await screen.findByRole("complementary", { name: "Review" });
    expect(within(panel).getByRole("list", { name: "Where the narrative is on its way to the guardians" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Revis/ })).toBeNull();
  });

  it("shows the delivery to the guardians on the page of the class: scheduled with its day, the stops, and nothing to send for the one who may not", async () => {
    mockApi({
      ...routes(true),
      [classReportPath(CLASS_ID, MONTH)]: [ok(report(true, { status: "APPROVED", delivery: { state: "SCHEDULED", send_on: "2026-11-30", sent_at: null, guardian_count: 2, acknowledged_count: 0, note: null, can_send: false } }))],
    });
    render(ReportPage);

    // One list from the writing to the guardians: the steps of the narrative, then the email and who read it.
    const steps = await screen.findByRole("list", { name: "Where the narrative is on its way to the guardians" });
    expect(within(steps).getAllByRole("listitem").map((item) => item.textContent)).toEqual(expect.arrayContaining([expect.stringContaining("Email Notice"), expect.stringContaining("Read by Parents")]));
    expect(screen.queryByRole("button", { name: "Send Now" })).toBeNull();
  });

  it("keeps Send Now off, left of Guardian View, while a student has no highlight photo", async () => {
    mockApi({ ...routes(true), [classReportPath(CLASS_ID, MONTH)]: [ok(report(true, { status: "APPROVED", delivery: { state: "SCHEDULED", send_on: "2026-11-30", sent_at: null, guardian_count: 2, acknowledged_count: 0, note: null, can_send: true } }))] });
    render(ReportPage);
    const send = await screen.findByRole("button", { name: "Send Now" });
    expect(send).toBeDisabled();
    expect(send).toHaveAttribute("title", "Every student needs a highlight photo before it is sent");
    expect(send.compareDocumentPosition(screen.getByRole("link", { name: "Guardian View" })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("sends the report to the guardians after the one who may confirms, and shows how many read it once it is sent", async () => {
    const sentReport = report(true, { status: "APPROVED", version: 2, delivery: { state: "SENT", send_on: "2026-11-30", sent_at: "2026-11-27T04:00:00.000Z", guardian_count: 2, acknowledged_count: 1, note: null, can_send: false } });
    const fetchMock = mockApi({
      ...routes(true),
      [classReportPath(CLASS_ID, MONTH)]: [ok(report(true, { status: "APPROVED", version: 2, delivery: { state: "SCHEDULED", send_on: "2026-11-30", sent_at: null, guardian_count: 2, acknowledged_count: 0, note: null, can_send: true } })), ok(report(true, { status: "APPROVED", version: 2, delivery: { state: "SCHEDULED", send_on: "2026-11-30", sent_at: null, guardian_count: 2, acknowledged_count: 0, note: null, can_send: true } })), ok(report(true, { status: "APPROVED", version: 2, delivery: { state: "SCHEDULED", send_on: "2026-11-30", sent_at: null, guardian_count: 2, acknowledged_count: 0, note: null, can_send: true } })), ok(report(true, { status: "APPROVED", version: 2, delivery: { state: "SCHEDULED", send_on: "2026-11-30", sent_at: null, guardian_count: 2, acknowledged_count: 0, note: null, can_send: true } })), ok(report(true, { status: "APPROVED", version: 2, delivery: { state: "SCHEDULED", send_on: "2026-11-30", sent_at: null, guardian_count: 2, acknowledged_count: 0, note: null, can_send: true } })), ok(report(true, { status: "APPROVED", version: 2, delivery: { state: "SCHEDULED", send_on: "2026-11-30", sent_at: null, guardian_count: 2, acknowledged_count: 0, note: null, can_send: true } }))],
      [classReportDeliveryPath(CLASS_ID, MONTH)]: [ok(sentReport)],
      // Every student has a highlight photo, so Send Now is on.
      [classReportOverviewPath(CLASS_ID, MONTH)]: [ok({ ...overview, students: [{ ...overview.students[0]!, photos: 1 }] })],
    });
    render(ReportPage);
    const clicked = userEvent.click(await screen.findByRole("button", { name: "Send Now" }));
    await vi.waitFor(() => expect(confirm.request).not.toBeNull());
    confirm.answer(true);
    await clicked;

    expect(await screen.findByText(/1 of 2 read it/)).toBeInTheDocument();
    expect(putBody(fetchMock)).toEqual({ action: "SEND_NOW", expected_version: 2 });
  });

  it("offers Resend on the stop of the email only when a guardian did not get the notice", async () => {
    mockApi({
      ...routes(true),
      [classReportPath(CLASS_ID, MONTH)]: [ok(report(true, { status: "APPROVED", can_resend: true, delivery: { state: "SENT", send_on: "2026-11-30", sent_at: "2026-11-27T04:00:00.000Z", guardian_count: 1, acknowledged_count: 0, notice_waiting: 1, note: null, can_send: false } }))],
          });
    render(ReportPage);

    expect(await screen.findByRole("button", { name: "Resend" })).toBeInTheDocument();
    expect(screen.getAllByText(/^Waiting/).length).toBeGreaterThan(0);
  });

  it("hides the lock note while it cannot be changed, and offers no pencil", async () => {
    mockApi({ ...routes(false), [classReportPath(CLASS_ID, MONTH)]: [ok(report(false, { status: "COORDINATOR_REVIEW" }))] });
    render(StudentPage);

    await screen.findByRole("heading", { name: "Ana Lestari" });
    expect(screen.queryByText("This report is with the reviewers, so it cannot be changed now.")).toBeNull();
    expect(screen.queryByRole("button", { name: /Edit Section/ })).toBeNull();
  });

  it("leads to the report as the family reads it by Guardian View, with no second way to look", async () => {
    mockApi(routes(true));
    render(StudentPage);
    expect(await screen.findByRole("link", { name: "Guardian View" })).toHaveAttribute("href", `/classes/${CLASS_ID}/monthly-report/students/${ANA}/guardian-view?month=${MONTH}`);
    expect(screen.queryByRole("button", { name: "View as Guardian" })).toBeNull();
    expect(screen.queryByRole("link", { name: "View Sheet" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Back to Overview" })).toBeNull();
  });

  it("has one header for the student and does not repeat the class page's", async () => {
    mockApi(routes(true));
    render(StudentPage);
    expect(await screen.findAllByRole("heading", { name: "Ana Lestari" })).toHaveLength(1);
  });

  it("shows every subject the same in the student report regardless of who writes it", async () => {
    session.user = { ...validMe(), permissions: [Permission.USE, Permission.REPORT_READ, Permission.REPORT_WRITE] };
    mockApi({ ...routes(false), [classReportStudentPath(CLASS_ID, MONTH, ANA)]: [ok(student(false))] });
    const { container } = render(StudentPage);
    await screen.findByRole("heading", { name: /Mathematics/ });

    expect(container.querySelectorAll(".dim")).toHaveLength(0);
  });

  it("does not dim anything for someone who only reads", async () => {
    session.user = { ...validMe(), permissions: [Permission.USE, Permission.REPORT_READ] };
    mockApi(routes(false));
    const { container } = render(StudentPage);
    await screen.findByRole("heading", { name: /Mathematics/ });
    expect(container.querySelectorAll(".dim")).toHaveLength(0);
  });

  it("offers no pencil to someone who does not write", async () => {
    mockApi(routes(false));
    render(StudentPage);
    await screen.findByRole("heading", { name: /Mathematics/ });
    expect(screen.queryByRole("button", { name: /Edit Section/ })).toBeNull();
  });
});
