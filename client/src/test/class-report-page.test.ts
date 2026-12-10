import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { classReportDeliveryPath, classReportOverviewPath, classReportProgressPath, classReportPublicationsPath, classReportPath, classReportStudentPath, classReportStudentSubjectPath, classReportSubjectPath } from "#lib/constants/api.ts";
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
const { default: TrendPart } = await import("#lib/components/class-report/ReportLevelTrend.svelte");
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
  students: [{ id: ANA, full_name: "Ana Lestari", nick_name: "Ana", homeroom: "EMPTY", subjects: { [MATH]: "PARTIAL" } }],
};
// A Passion subject is written by the mentor, so its form is not read from the narrative; `pillar: null` is one the narrative writes.
const student = (canWrite: boolean, pillar: string | null = "PASSION") => ({
  student: { id: ANA, full_name: "Ana Lestari", nick_name: "Ana", gender: "FEMALE" }, month: MONTH, status: "DRAFT",
  areas_of_growth: "", goals_next_month: "", classroom_support: "", parental_support: "", closing: "", version: 0, can_write: canWrite, photos: [],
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
});

describe("the monthly report tab of a class", () => {
  beforeEach(() => {
    session.user = validMe();
    pageState.url = new URL(`http://app.test/classes/${CLASS_ID}/monthly-report?month=${MONTH}`);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("shows every student against every subject with how far each is, each student a link to the document of the month", async () => {
    mockApi(routes(true));
    render(ReportPage);

    const row = within(await screen.findByRole("row", { name: /Ana Lestari/ }));
    expect(row.getByText("In Progress")).toBeInTheDocument();
    expect(row.queryByText("Not Started")).toBeNull();
    expect(row.getByRole("link", { name: "Ana Lestari" })).toHaveAttribute("href", `/classes/${CLASS_ID}/monthly-report/students/${ANA}?month=${MONTH}`);
  });

  it("lists the months beside the page with where each stands from the progress of the class, and moves to another by the address", async () => {
    mockApi({ ...routes(true), [progressPath]: [ok({ ...progress, months: [progress.months[1]!] })] });
    render(ReportPage);
    expect(await screen.findByRole("button", { name: "November 2026: Draft" })).toHaveAttribute("aria-current", "true");

    await userEvent.click(screen.getByRole("button", { name: "October 2026: Open" }));

    expect(goto).toHaveBeenLastCalledWith(`/classes/${CLASS_ID}/monthly-report?month=2026-10`, { replaceState: true });
  });

  it("lists the subjects of the report with who writes each and whether its focus and objectives are written", async () => {
    mockApi(routes(true));
    render(ReportPage);

    expect(await screen.findByText("Teacher Math")).toBeInTheDocument();
    expect(screen.getByText("Exploring Scale")).toBeInTheDocument();
    // The levels of the scale are one to a line, never joined.
    expect(screen.getByText("Thriving")).toBeInTheDocument();
    expect(screen.queryByText(/Exploring, Emerging/)).toBeNull();
    expect(screen.getByText("Focus Saved")).toBeInTheDocument();
  });

  it("puts the subjects the person writes first under Yours, marks them, and says Homeroom for the ones the homeroom teachers hold", async () => {
    mockApi(routes(true));
    render(ReportPage);

    expect(await screen.findByRole("heading", { name: /^Yours/ })).toBeInTheDocument();
    expect(screen.getAllByText("Yours").length).toBeGreaterThan(1);
  });

  it("folds the groups of pillars when the class has many subjects, keeps Yours open, and opens a group with its button", async () => {
    const many = Array.from({ length: 14 }, (_, index) => section(index === 0, { subject: { id: `5b000000-0000-4000-8000-${String(index).padStart(12, "0")}`, name: `Subject ${index}`, pillar: null } }));
    mockApi({ ...routes(true), [classReportPath(CLASS_ID, MONTH)]: [ok(report(true, { subjects: many }))] });
    render(ReportPage);

    const yours = await screen.findByRole("button", { name: /^Yours/ });
    expect(yours).toHaveAttribute("aria-expanded", "true");
    const pillar = screen.getByRole("button", { name: /^Other Subjects/ });
    expect(pillar).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Subject 5")).toBeNull();

    await userEvent.click(pillar);
    expect(pillar).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Subject 5")).toBeInTheDocument();
  });

  it("shows how far each subject is and the way to where it is written, in the report of the first student still to write", async () => {
    mockApi(routes(true));
    render(ReportPage);

    expect(await screen.findByText("0 of 1 student written")).toBeInTheDocument();
    expect(screen.getByText(/written in the Narrative tab/)).toBeInTheDocument();
    // The narrative has not been approved, so the subject is written there.
    expect(screen.getByRole("link", { name: "Write in Narrative" })).toHaveAttribute("href", `/classes/${CLASS_ID}/narrative?month=${MONTH}`);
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

  it("draws the trend of each subject on the Monthly Report tab and lets a subject be turned off", async () => {
    mockApi({ [progressPath]: [ok(progress)] });
    render(TrendPart, { classId: CLASS_ID });
    const pick = await screen.findByRole("button", { name: "Mathematics", pressed: true });

    await userEvent.click(pick);

    expect(screen.getByRole("button", { name: "Mathematics", pressed: false })).toBeInTheDocument();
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
    pageState.url = new URL(`http://app.test/classes/${CLASS_ID}/monthly-report/students/${ANA}?month=${MONTH}`);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("reads as numbered sections: each subject, then the parts of the homeroom teacher, with the sections beside it", async () => {
    mockApi(routes(true));
    render(StudentPage);

    expect(await screen.findByRole("heading", { name: "Ana Lestari" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Mathematics/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Areas of Growth/ })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Sections" })).toBeInTheDocument();
  });

  it("writes a subject in place: the class's focus and the student's level and highlight, saving only when something changed", async () => {
    const fetchMock = mockApi({
      ...routes(true),
      [classReportSubjectPath(CLASS_ID, MONTH, MATH)]: [ok({ ...report(true), subjects: [section(true, { focus: "Circles and volume", version: 3 })] })],
      [classReportStudentSubjectPath(CLASS_ID, MONTH, ANA, MATH)]: [ok(student(true))],
    });
    render(StudentPage);
    await userEvent.click(await screen.findByRole("button", { name: "Edit Section: Mathematics" }));
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();

    await userEvent.type(screen.getByLabelText("Learning Focus"), " and volume");
    await userEvent.click(screen.getByRole("radio", { name: "Thriving" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    const puts = (fetchMock.mock.calls as unknown as [unknown, RequestInit | undefined][]).filter(([, init]) => init?.method === "PUT").map(([, init]) => JSON.parse(String(init!.body)));
    expect(puts[0]).toEqual({ expected_version: 2, focus: "Circles and volume", objectives: [{ id: OBJECTIVE, text: "Identify parts of a circle" }] });
    expect(puts[1]).toEqual({ expected_version: 0, highlight: "", levels: { [OBJECTIVE]: 3 } });
  });

  it("waits for the narrative before approval: nothing to edit on a subject it writes, and a line saying why", async () => {
    mockApi({
      ...routes(true),
      [classReportStudentPath(CLASS_ID, MONTH, ANA)]: [ok(student(true, null))],
    });
    render(StudentPage);
    await screen.findAllByText("Waiting for the narrative");
    expect(screen.queryByRole("button", { name: "Edit Section: Mathematics" })).toBeNull();
    expect(screen.queryByText(/not approved yet/)).toBeNull();
    expect(screen.queryByRole("link", { name: "Narrative" })).toBeNull();
    expect(screen.getAllByText("Waiting for the narrative").length).toBeGreaterThan(0);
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
    expect(screen.getAllByLabelText("Emerging")).toHaveLength(1);
  });

  it("adds an objective with the plus button and lets its level be marked at once, before anything is saved", async () => {
    const NEW = "0b000000-0000-4000-8000-0000000000aa";
    vi.spyOn(crypto, "randomUUID").mockReturnValueOnce(NEW);
    const withNew = { ...section(true, { version: 3 }), objectives: [{ id: OBJECTIVE, text: "Identify parts of a circle" }, { id: NEW, text: "Find the volume" }] };
    const fetchMock = mockApi({
      ...routes(true),
      [classReportSubjectPath(CLASS_ID, MONTH, MATH)]: [ok({ ...report(true), subjects: [withNew] })],
      [classReportStudentSubjectPath(CLASS_ID, MONTH, ANA, MATH)]: [ok(student(true))],
    });
    render(StudentPage);
    await userEvent.click(await screen.findByRole("button", { name: "Edit Section: Mathematics" }));
    // What counts for the report to be done is marked as required while it is written.
    expect(screen.getByLabelText("Highlights")).toHaveAttribute("aria-required", "true");
    const plus = screen.getByRole("button", { name: "Add Objective" });
    expect(plus.textContent?.trim()).toBe("");

    await userEvent.click(plus);
    await userEvent.type(screen.getByLabelText("Objective 2"), "Find the volume");

    // The levels of the new objective are there as for any other one.
    const levels = screen.getByRole("group", { name: "Level: Find the volume" });
    await userEvent.click(within(levels).getByRole("radio", { name: "Emerging" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    const puts = (fetchMock.mock.calls as unknown as [unknown, RequestInit | undefined][]).filter(([, init]) => init?.method === "PUT").map(([, init]) => JSON.parse(String(init!.body)));
    expect(puts[0].objectives).toEqual([{ id: OBJECTIVE, text: "Identify parts of a circle" }, { id: NEW, text: "Find the volume" }]);
    expect(puts[1].levels).toEqual({ [NEW]: 2 });
  });

  it("empties the highlights with the trash button after asking, and Save sends the empty text", async () => {
    const fetchMock = mockApi({
      ...routes(true),
      [classReportStudentSubjectPath(CLASS_ID, MONTH, ANA, MATH)]: [ok(student(true))],
    });
    render(StudentPage);
    await userEvent.click(await screen.findByRole("button", { name: "Edit Section: Mathematics" }));
    await userEvent.type(screen.getByLabelText("Highlights"), "Worked well");
    // The focus above has its own button; the one of the highlights is the last.
    const clearHighlights = () => screen.getAllByRole("button", { name: "Clear Text" }).at(-1)!;
    expect(clearHighlights()).toBeInTheDocument();

    await userEvent.click(clearHighlights());
    await vi.waitFor(() => expect(confirm.request?.title).toBe("Clear This Text?"));
    confirm.answer(true);

    await vi.waitFor(() => expect(screen.getByLabelText("Highlights")).toHaveValue(""));
    expect(screen.getAllByRole("button", { name: "Clear Text" })).toHaveLength(1);
    expect((fetchMock.mock.calls as unknown as [unknown, RequestInit | undefined][]).some(([, init]) => init?.method === "PUT")).toBe(false);
  });

  it("shows the highlights and the parts of the homeroom teacher as read from the narrative, with no pencil", async () => {
    mockApi({ ...routes(true), [classReportStudentPath(CLASS_ID, MONTH, ANA)]: [ok({ ...student(true), highlights: "Ana shone this month.", areas_of_growth: "Reads more." })] });
    render(StudentPage);
    await screen.findByText("Ana shone this month.");
    expect(screen.getByText("Reads more.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit Section: Areas of Growth" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit Section: Highlights" })).toBeNull();
  });

  it("shows the objectives as a table with a check at the level of the student, and the rail holds the months and the sections only", async () => {
    mockApi({ ...routes(true), [classReportStudentPath(CLASS_ID, MONTH, ANA)]: [ok({ ...student(true), subjects: [{ ...student(true).subjects[0], levels: { [OBJECTIVE]: 3 }, version: 1 }] })] });
    render(StudentPage);

    const row = within(await screen.findByRole("row", { name: /Identify parts of a circle/ }));
    expect(row.getByLabelText("Thriving")).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Sections" })).toBeInTheDocument();
    expect(screen.getByRole("complementary", { name: "Months" })).toBeInTheDocument();
    expect(screen.queryByRole("complementary", { name: "Students" })).toBeNull();
  });

  it("ends with the review trail of the month, newest first, or says the report was not sent", async () => {
    mockApi({
      ...routes(true),
      [classReportPath(CLASS_ID, MONTH)]: [ok(report(true, { status: "REVISION_REQUESTED", reviews: [{ decision: "COORDINATOR_REVISION_REQUESTED", comment: "Add more.", actor_name: "Koordinator SE", created_at: "2026-11-27T04:00:00.000Z" }, { decision: "SUBMITTED", comment: "", actor_name: "Wali Kelas", created_at: "2026-11-26T04:00:00.000Z" }] }))],
    });
    const { unmount } = render(StudentPage);

    expect(await screen.findByRole("heading", { name: /Review Trail/ })).toBeInTheDocument();
    expect(await screen.findByText("Sent back by the coordinator")).toBeInTheDocument();
    expect(screen.getByText("Add more.")).toBeInTheDocument();
    expect(screen.getByText("Sent to the coordinator")).toBeInTheDocument();
    unmount();
  });

  it("shows the delivery to the guardians on the page of the class: scheduled with its day, the stops, and nothing to send for the one who may not", async () => {
    mockApi({
      ...routes(true),
      [classReportPath(CLASS_ID, MONTH)]: [ok(report(true, { status: "APPROVED", delivery: { state: "SCHEDULED", send_on: "2026-11-30", sent_at: null, guardian_count: 2, acknowledged_count: 0, note: null, can_send: false } }))],
    });
    render(ReportPage);

    expect(await screen.findByRole("heading", { name: /Delivery to Guardians/ })).toBeInTheDocument();
    expect(screen.getAllByText("Scheduled").length).toBeGreaterThan(0);
    expect(screen.getByText("Goes out 30 Nov")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Send Now" })).toBeNull();
  });

  it("sends the report to the guardians after the one who may confirms, and shows how many read it once it is sent", async () => {
    const sentReport = report(true, { status: "APPROVED", version: 2, delivery: { state: "SENT", send_on: "2026-11-30", sent_at: "2026-11-27T04:00:00.000Z", guardian_count: 2, acknowledged_count: 1, note: null, can_send: false } });
    const fetchMock = mockApi({
      ...routes(true),
      [classReportPath(CLASS_ID, MONTH)]: [ok(report(true, { status: "APPROVED", version: 2, delivery: { state: "SCHEDULED", send_on: "2026-11-30", sent_at: null, guardian_count: 2, acknowledged_count: 0, note: null, can_send: true } })), ok(report(true, { status: "APPROVED", version: 2, delivery: { state: "SCHEDULED", send_on: "2026-11-30", sent_at: null, guardian_count: 2, acknowledged_count: 0, note: null, can_send: true } })), ok(report(true, { status: "APPROVED", version: 2, delivery: { state: "SCHEDULED", send_on: "2026-11-30", sent_at: null, guardian_count: 2, acknowledged_count: 0, note: null, can_send: true } })), ok(report(true, { status: "APPROVED", version: 2, delivery: { state: "SCHEDULED", send_on: "2026-11-30", sent_at: null, guardian_count: 2, acknowledged_count: 0, note: null, can_send: true } })), ok(report(true, { status: "APPROVED", version: 2, delivery: { state: "SCHEDULED", send_on: "2026-11-30", sent_at: null, guardian_count: 2, acknowledged_count: 0, note: null, can_send: true } })), ok(report(true, { status: "APPROVED", version: 2, delivery: { state: "SCHEDULED", send_on: "2026-11-30", sent_at: null, guardian_count: 2, acknowledged_count: 0, note: null, can_send: true } }))],
      [classReportDeliveryPath(CLASS_ID, MONTH)]: [ok(sentReport)],
    });
    render(ReportPage);
    const clicked = userEvent.click(await screen.findByRole("button", { name: "Send Now" }));
    await vi.waitFor(() => expect(confirm.request).not.toBeNull());
    confirm.answer(true);
    await clicked;

    expect(await screen.findByText("1 of 2 read it")).toBeInTheDocument();
    expect(putBody(fetchMock)).toEqual({ action: "SEND_NOW", expected_version: 2 });
  });

  it("offers Resend on the stop of the email only when a guardian did not get the notice", async () => {
    mockApi({
      ...routes(true),
      [classReportPath(CLASS_ID, MONTH)]: [ok(report(true, { status: "APPROVED", can_resend: true, delivery: { state: "SENT", send_on: "2026-11-30", sent_at: "2026-11-27T04:00:00.000Z", guardian_count: 1, acknowledged_count: 0, notice_waiting: 1, note: null, can_send: false } }))],
          });
    render(ReportPage);

    expect(await screen.findByRole("button", { name: "Resend" })).toBeInTheDocument();
    expect(screen.getAllByText("Waiting").length).toBeGreaterThan(0);
  });

  it("says the report has not been sent when the trail is empty", async () => {
    mockApi(routes(true));
    render(StudentPage);
    expect(await screen.findByText("The report has not been sent yet.")).toBeInTheDocument();
  });

  it("says the report is with the reviewers when it cannot be changed, and offers no pencil", async () => {
    mockApi({ ...routes(false), [classReportPath(CLASS_ID, MONTH)]: [ok(report(false, { status: "COORDINATOR_REVIEW" }))] });
    render(StudentPage);

    expect(await screen.findByText("This report is with the reviewers, so it cannot be changed now.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Edit Section/ })).toBeNull();
  });

  it("leads to the report as the family reads it by the eye, the same eye as the report of the IEP, with no second way to look", async () => {
    mockApi(routes(true));
    render(StudentPage);
    await userEvent.click(await screen.findByRole("button", { name: "View" }));

    expect(goto).toHaveBeenLastCalledWith(`/classes/${CLASS_ID}/monthly-report/students/${ANA}/guardian-view?month=${MONTH}`);
    expect(screen.queryByRole("button", { name: "View as Guardian" })).toBeNull();
    expect(screen.queryByRole("link", { name: "View Sheet" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Back to Overview" })).toBeNull();
  });

  it("has one header for the student and does not repeat the class page's", async () => {
    mockApi(routes(true));
    render(StudentPage);
    expect(await screen.findAllByRole("heading", { name: "Ana Lestari" })).toHaveLength(1);
  });

  it("dims a section that is not the writer's own while the report is a draft, saying who writes it", async () => {
    session.user = { ...validMe(), permissions: [Permission.USE, Permission.REPORT_READ, Permission.REPORT_WRITE] };
    mockApi({ ...routes(false), [classReportStudentPath(CLASS_ID, MONTH, ANA)]: [ok(student(false))] });
    const { container } = render(StudentPage);
    await screen.findByRole("heading", { name: /Mathematics/ });

    expect(container.querySelectorAll(".dim").length).toBeGreaterThan(0);
    expect(screen.getByText("Teacher Math")).toBeInTheDocument();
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
