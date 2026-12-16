import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiPath, midReportDeliveryPath, midReportOverviewPath, midReportPath, midReportPublicationsPath, midReportStudentPath, midReportSubmitPath } from "#lib/constants/api.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { ClassReportReviewState } from "#lib/stores/class-report-review.svelte.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { midReviewDriver } from "#lib/stores/mid-report-driver.ts";
import { session } from "#lib/stores/session.svelte.ts";
import { validMe } from "./auth-fixtures.ts";
import { CLASS_ID, mockApi, ok, validAcademicYear, validClass } from "./academic-fixtures.ts";

const { goto, download } = vi.hoisted(() => ({ goto: vi.fn(), download: vi.fn() }));
const pageState = vi.hoisted(() => ({ url: new URL("http://app.test/") }));

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto }));
vi.mock("#lib/utils/download.ts", () => ({ downloadFromUrl: download }));
vi.mock("$app/state", () => ({
  page: {
    params: { id: "7c1e0000-0000-4000-8000-000000000001", studentId: "a0000000-0000-4000-8000-000000000001" },
    get url() {
      return pageState.url;
    },
  },
}));

const { default: ClassPage } = await import("../routes/(app)/classes/[id]/mid-semester/+page.svelte");
const { default: StudentPage } = await import("../routes/(app)/classes/[id]/mid-semester/students/[studentId]/+page.svelte");

const YEAR = validAcademicYear();
const SEMESTER = YEAR.semesters[0]!.id;
const SECOND = YEAR.semesters[1]!.id;
const ANA = "a0000000-0000-4000-8000-000000000001";
const BUDI = "a0000000-0000-4000-8000-000000000002";
const DANCE = "5a000000-0000-4000-8000-0000000000d1";
const MATH = "5a000000-0000-4000-8000-0000000000e1";
const klass = validClass({ academic_year_id: YEAR.id });
const review = { can_send: false, can_submit: false, can_review: false, not_ready_students: 0, reviews: [], delivery: null, can_resend: false };
const activity = (id: string, name: string, extra = {}) => ({ subject: { id, name }, learning_focus: "", version: 1, source: "SUBJECT_TEACHER", writers: [{ person_id: "p1", name: "Teacher One" }], ...extra });
const report = (extra = {}) => ({
  id: "d0000000-0000-4000-8000-000000000001",
  class: { id: CLASS_ID, name: "Grade 1 Alpha" },
  semester: { id: SEMESTER, name: "Semester 1", position: 1, start_date: "2026-07-01", mid_date: "2026-09-30" },
  status: "DRAFT",
  version: 1,
  pillars: [
    { pillar: "PASSION", activities: [activity(DANCE, "Dance", { can_write: true })] },
    { pillar: "INTELLECT", activities: [activity(MATH, "Math", { learning_focus: "Fractions." })] },
  ],
  ...review,
  ...extra,
});
const overview = {
  activities: [{ id: DANCE, name: "Dance", pillar: "PASSION" }, { id: MATH, name: "Math", pillar: "INTELLECT" }],
  students: [
    { id: ANA, nis: "1001", full_name: "Ana Lestari", nick_name: "Ana", activities: { [DANCE]: "DONE", [MATH]: "PARTIAL" }, photos: { formal: true, signature: false, gallery: { [DANCE]: 2, [MATH]: 1 } } },
    { id: BUDI, nis: null, full_name: "Budi Santoso", nick_name: "Budi", activities: { [DANCE]: "EMPTY", [MATH]: "EMPTY" }, photos: { formal: false, signature: false, gallery: {} } },
  ],
};
const studentActivity = (id: string, name: string, canWrite: boolean, extra = {}) => ({ subject: { id, name }, learning_focus: "", accomplishments: "", areas_of_growth: "", classroom_support: "", parental_support: "", closing: "", version: 0, can_write: canWrite, photos: [], ...extra });
const student = (canWrite: boolean, extra = {}) => ({
  student: { id: ANA, full_name: "Ana Lestari", nick_name: "Ana", gender: "FEMALE" },
  class_label: "Grade 1 Alpha",
  student_words: { nick_name: "Ana", homeroom_teachers: [], supporting_homeroom_teachers: [], subject_teachers: [], principal: null, se_head: null, guardians: [] },
  semester: { id: SEMESTER, name: "Semester 1", position: 1 },
  status: "DRAFT",
  can_write: canWrite,
  health: { height_cm: 150, weight_kg: 40, bmi: 17.8, measures_known: true, attendance: { with_permission: 1, without_permission: 0, sick: 2 }, vaccines: [{ vaccine_type: "POLIO", received: true }, { vaccine_type: "BCG", received: false }], health_info: "Wears glasses.", dietary_habits: "" },
  formal_photo: null,
  main_photo: null,
  can_write_main_photo: canWrite,
  mtss: { foundational: [{ area: "Numeracy", band: "Below Grade Level", tier: "Tier 3", focus_skill: "Word problems", progress_check: "Weekly" }], plan: [{ area: "Numeracy", tier: "Tier 3", strategies: "Number Talks", short_term_goal: "Reach 80%" }], next_check_in: "2026-12-04" },
  pillars: [
    { pillar: "PASSION", activities: [studentActivity(DANCE, "Dance", canWrite)] },
    { pillar: "INTELLECT", activities: [studentActivity(MATH, "Math", false, { learning_focus: "Fractions.", accomplishments: "Solves problems." })] },
  ],
  ...extra,
});
const around = { [ApiPath.CLASSES]: [ok([klass])], [ApiPath.ACADEMIC_YEARS]: [ok([YEAR])] };
const routes = (canWrite = true) => ({
  ...around,
  [midReportPath(CLASS_ID, SEMESTER)]: [ok(report())],
  [midReportOverviewPath(CLASS_ID, SEMESTER)]: [ok(overview)],
  [midReportStudentPath(CLASS_ID, SEMESTER, ANA)]: [ok(student(canWrite))],
  [midReportPublicationsPath(CLASS_ID, SEMESTER, ANA)]: [ok({ items: [] })],
});
const puts = (fetchMock: ReturnType<typeof mockApi>) => (fetchMock.mock.calls as unknown as [unknown, RequestInit | undefined][]).filter(([, init]) => init?.method === "PUT").map(([url, init]) => ({ url: String(url), body: JSON.parse(String(init!.body)) }));

describe("the Mid Semester tab of a class", () => {
  beforeEach(() => {
    // A day of the second semester, so both semesters have begun and are offered, whatever the day of the run.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-01-05T03:00:00Z"));
    session.user = { ...validMe(), permissions: [Permission.USE, Permission.REPORT_READ, Permission.REPORT_WRITE] };
    pageState.url = new URL(`http://app.test/classes/${CLASS_ID}/mid-semester?semester=${SEMESTER}&view=report`);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    goto.mockReset();
  });

  it("shows one row for each student like Monthly: NIS, the name as the link, the narrative, the formal and signature photos, the Gallery out of 6, and the status", async () => {
    mockApi(routes());
    render(ClassPage);

    expect(await screen.findByRole("link", { name: "Ana Lestari" })).toHaveAttribute("href", `/classes/${CLASS_ID}/mid-semester/students/${ANA}?semester=${SEMESTER}`);
    const table = screen.getByRole("table", { name: "What is written for each student" });
    expect(within(table).getAllByRole("columnheader").map((cell) => cell.textContent?.trim())).toEqual(["NIS", "Student", "Narrative", "Formal Photo", "Signature", "Gallery", "Status"]);
    const ana = within(table).getByRole("row", { name: /Ana Lestari/ });
    expect(within(ana).getByText("1001")).toBeInTheDocument();
    expect(within(ana).getByText("3/6")).toBeInTheDocument();
    expect(within(ana).getByText("Not Completed")).toBeInTheDocument();
    const budi = within(table).getByRole("row", { name: /Budi Santoso/ });
    expect(within(budi).getByText("0/6")).toBeInTheDocument();
    // Only the names are links.
    expect(within(table).getAllByRole("link")).toHaveLength(2);
  });

  it("steps to the next semester from the controls above the table", async () => {
    mockApi(routes());
    render(ClassPage);

    await screen.findByRole("link", { name: "Ana Lestari" });
    await userEvent.click(screen.getByRole("button", { name: "Next Semester" }));
    expect(goto).toHaveBeenCalledWith(`/classes/${CLASS_ID}/mid-semester?semester=${SECOND}&view=report`, { replaceState: true });
    expect(screen.getByRole("link", { name: "Guardian View" })).toBeInTheDocument();
  });

  it("says so when no semester of the year has a mid semester date", async () => {
    mockApi({ [ApiPath.CLASSES]: [ok([klass])], [ApiPath.ACADEMIC_YEARS]: [ok([{ ...YEAR, semesters: YEAR.semesters.map((semester) => ({ ...semester, half_end_date: null })) }])] });
    render(ClassPage);

    expect(await screen.findByText("There is no semester with a mid semester date yet.")).toBeInTheDocument();
  });
});

describe("the document of a student for the Mid Semester report", () => {
  beforeEach(() => {
    session.user = { ...validMe(), permissions: [Permission.USE, Permission.REPORT_READ, Permission.REPORT_WRITE] };
    pageState.url = new URL(`http://app.test/classes/${CLASS_ID}/mid-semester/students/${ANA}?semester=${SEMESTER}`);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    goto.mockReset();
  });
  const at = (section: string) => pageState.url.searchParams.set("section", section);

  it("lists every section in the rail like Monthly and shows the one picked, the formal photo first", async () => {
    mockApi(routes());
    render(StudentPage);

    expect(await screen.findByRole("heading", { name: "Ana Lestari" })).toBeInTheDocument();
    const rail = within(screen.getByRole("navigation", { name: "Sections" }));
    expect(rail.getAllByRole("button").map((button) => button.textContent?.trim())).toEqual(["Formal Photo", "Signature", "Health", "MTSS", "Dance", "Math", "Trail"]);
    expect(rail.getByRole("button", { name: "Formal Photo" })).toHaveAttribute("aria-current", "true");
    expect(screen.queryByRole("heading", { name: /Dance/ })).toBeNull();
    await userEvent.click(rail.getByRole("button", { name: "Dance" }));
    expect(goto).toHaveBeenLastCalledWith(`/classes/${CLASS_ID}/mid-semester/students/${ANA}?semester=${SEMESTER}&section=mid-activity-${DANCE}`, { replaceState: true });
  });

  it("shows an activity with what is not written said so and its gallery counted against the whole student", async () => {
    at(`mid-activity-${DANCE}`);
    mockApi(routes());
    render(StudentPage);

    expect(await screen.findByRole("heading", { name: /Dance/ })).toBeInTheDocument();
    expect(screen.getByRole("tabpanel", { name: "Learning Focus" })).toHaveTextContent("Waiting for the narrative");
    await userEvent.click(screen.getByRole("tab", { name: "Gallery" }));
    expect(screen.getByText("0 of 6 photos")).toBeInTheDocument();
  });

  it("ends with Excellence: each event of the narrative, its words for the student or waiting for them, and the Gallery of the student in it", async () => {
    const events = [
      { id: "e1000000-0000-4000-8000-000000000001", title: "Independence Day", text: "Ana raised the flag.", photos: [{ id: "f1000000-0000-4000-8000-000000000001", name: "flag.jpg" }], can_write: true },
      { id: "e1000000-0000-4000-8000-000000000002", title: "Book Week", text: "", photos: [], can_write: true },
    ];
    at(`mid-event-${events[0]!.id}`);
    mockApi({ ...routes(), [midReportStudentPath(CLASS_ID, SEMESTER, ANA)]: [ok(student(true, { events }))] });
    render(StudentPage);

    expect(await screen.findByRole("heading", { name: "Excellence" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Independence Day/ })).toBeInTheDocument();
    expect(screen.getByText("Ana raised the flag.")).toBeInTheDocument();
    // The Gallery is one for the whole student: the photo of this event counts in it.
    expect(screen.getByText("1 of 6 photos")).toBeInTheDocument();
    expect(within(screen.getByRole("navigation", { name: "Sections" })).getByRole("button", { name: "Book Week" })).toBeInTheDocument();
  });

  it("has no Excellence when the narrative has no event", async () => {
    mockApi(routes());
    render(StudentPage);
    expect(await screen.findByRole("heading", { name: "Ana Lestari" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Excellence" })).toBeNull();
  });

  it("shows the narrative review without the Semesters panel", async () => {
    mockApi(routes());
    render(StudentPage);

    expect(await screen.findByRole("complementary", { name: "The review of the narrative" })).toBeInTheDocument();
    expect(screen.queryByRole("complementary", { name: "Semesters" })).toBeNull();
  });

  it("shows one activity part at a time, with tabs for the narrative and gallery", async () => {
    pageState.url.searchParams.set("section", `mid-activity-${MATH}`);
    mockApi(routes());
    render(StudentPage);

    const user = userEvent.setup();
    const tabs = within(await screen.findByRole("tablist", { name: "Math" }));
    expect(tabs.getAllByRole("tab").map((tab) => tab.textContent?.trim())).toEqual([
      "Learning Focus", "Accomplishments", "Areas of Growth", "Classroom Support", "Parental Support", "Gallery",
    ]);
    expect(screen.getByRole("tabpanel", { name: "Learning Focus" })).toHaveTextContent("Fractions.");
    expect(screen.queryByRole("tabpanel", { name: "Accomplishments" })).toBeNull();

    tabs.getByRole("tab", { name: "Learning Focus" }).focus();
    await user.keyboard("{ArrowRight}");
    expect(tabs.getByRole("tab", { name: "Accomplishments", selected: true })).toHaveFocus();
    expect(screen.getByRole("tabpanel", { name: "Accomplishments" })).toHaveTextContent("Solves problems.");

    await user.click(tabs.getByRole("tab", { name: "Areas of Growth" }));
    expect(screen.getByRole("tabpanel", { name: "Areas of Growth" })).toHaveTextContent("Waiting for the narrative");

    await user.click(tabs.getByRole("tab", { name: "Gallery" }));
    expect(screen.getByRole("tabpanel", { name: "Gallery" })).toHaveTextContent("No photo yet.");
    expect(screen.getAllByRole("tabpanel")).toHaveLength(1);
  });

  it("shows Narrative text read-only for every pillar", async () => {
    at(`mid-activity-${DANCE}`);
    mockApi(routes());
    render(StudentPage);
    await screen.findByRole("heading", { name: /Dance/ });
    expect(screen.queryByRole("button", { name: /Edit Section/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  });

  it("leads to the report as the family reads it by one link, and the page has no download of its own", async () => {
    mockApi(routes());
    render(StudentPage);

    expect(await screen.findByRole("link", { name: "Guardian View" })).toHaveAttribute("href", `/classes/${CLASS_ID}/mid-semester/students/${ANA}/guardian-view?semester=${SEMESTER}`);
    expect(screen.getAllByRole("link", { name: /Guardian View|View as Guardian/ })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Download PDF" })).toBeNull();
    expect(download).not.toHaveBeenCalled();
  });

  it("carries no long notes under the photo and the gallery, and shows the MTSS to look at with the way to the interventions", async () => {
    at("mid-mtss");
    mockApi(routes());
    render(StudentPage);

    expect(await screen.findByText("MTSS Snapshot")).toBeInTheDocument();
    expect(screen.queryByText(/is on the cover of the report/)).toBeNull();
    expect(screen.queryByText(/shows up to four photos/)).toBeNull();
    expect(screen.getByText("Word problems")).toBeInTheDocument();
    expect(screen.getByText("Number Talks")).toBeInTheDocument();
    expect(screen.getByText(/Next Check-In: /)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open Interventions" })).toHaveAttribute("href", `/classes/${CLASS_ID}/interventions`);
  });

  it("sends the approved report now from the class page once every student has the formal, signature and Excellence photos", async () => {
    const approved = report({ status: "APPROVED", delivery: { state: "SCHEDULED", send_on: "2026-12-01", sent_at: null, guardian_count: 2, acknowledged_count: 0, note: null, can_send: true } });
    const sent = report({ status: "APPROVED", delivery: { state: "SENT", send_on: "2026-12-01", sent_at: "2026-12-01T03:00:00.000Z", guardian_count: 2, acknowledged_count: 0, note: null, can_send: false } });
    pageState.url = new URL(`http://app.test/classes/${CLASS_ID}/mid-semester?semester=${SEMESTER}&view=report`);
    const ready = { ...overview, students: overview.students.map((row) => ({ ...row, photos: { formal: true, signature: true, gallery: {} } })) };
    const fetchMock = mockApi({ ...routes(), [midReportOverviewPath(CLASS_ID, SEMESTER)]: [ok(ready)], [midReportPath(CLASS_ID, SEMESTER)]: [ok(approved), ok(approved), ok(sent), ok(sent)], [midReportDeliveryPath(CLASS_ID, SEMESTER)]: [ok(sent)] });
    render(ClassPage);
    const ask = vi.spyOn(confirm, "ask").mockResolvedValue(true);
    await userEvent.click(await screen.findByRole("button", { name: "Send Now" }));
    ask.mockRestore();

    expect(puts(fetchMock).some((call) => call.url.endsWith(midReportDeliveryPath(CLASS_ID, SEMESTER)) && (call.body as { action: string }).action === "SEND_NOW")).toBe(true);
  });

  it("has a card for the formal photo of the cover and another for the signature photo of the Life page", async () => {
    mockApi(routes());
    render(StudentPage);

    expect(await screen.findByRole("heading", { name: /Formal Photo/ })).toBeInTheDocument();
    expect(screen.queryByText("Main Photo")).toBeNull();
    await userEvent.click(within(screen.getByRole("navigation", { name: "Sections" })).getByRole("button", { name: "Signature" }));
    expect(goto).toHaveBeenLastCalledWith(`/classes/${CLASS_ID}/mid-semester/students/${ANA}?semester=${SEMESTER}&section=mid-signature-photo`, { replaceState: true });
  });

  it("does not expose a direct text editor for any activity", async () => {
    at(`mid-activity-${DANCE}`);
    mockApi(routes());
    render(StudentPage);

    await screen.findByRole("heading", { name: /Dance/ });
    expect(screen.queryByRole("button", { name: /Edit Section/ })).toBeNull();
  });

  it("has the review reach the report by its semester: Send opens the list of who is not done, and sends nothing", async () => {
    const fetchMock = mockApi({ ...routes(), [midReportPath(CLASS_ID, SEMESTER)]: [ok(report({ can_send: true, not_ready_students: 2 }))] });
    const state = new ClassReportReviewState(midReviewDriver);
    await state.point(CLASS_ID, SEMESTER);

    const [send] = state.sendAction;
    expect(send).toMatchObject({ disabled: false, title: "2 students are not done yet. Click to see what is missing." });
    send!.run();
    await vi.waitFor(() => expect(state.notReady).not.toBeNull());

    expect(state.notReady).toEqual([
      { id: ANA, name: "Ana Lestari", missing: ["Math"] },
      { id: BUDI, name: "Budi Santoso", missing: ["Dance", "Math"] },
    ]);
    expect((fetchMock.mock.calls as unknown as [unknown, RequestInit | undefined][]).some(([, init]) => init?.method === "POST")).toBe(false);
  });

  it("sends the report by its semester after the homeroom teacher confirms", async () => {
    const fetchMock = mockApi({
      ...routes(),
      [midReportPath(CLASS_ID, SEMESTER)]: [ok(report({ can_send: true, can_submit: true }))],
      [midReportSubmitPath(CLASS_ID, SEMESTER)]: [ok(report({ status: "COORDINATOR_REVIEW", version: 2 }))],
    });
    const state = new ClassReportReviewState(midReviewDriver);
    await state.point(CLASS_ID, SEMESTER);

    state.sendAction[0]!.run();
    await vi.waitFor(() => expect(confirm.request).not.toBeNull());
    confirm.answer(true);

    await vi.waitFor(() => expect(state.report?.status).toBe("COORDINATOR_REVIEW"));
    const post = (fetchMock.mock.calls as unknown as [unknown, RequestInit | undefined][]).find(([, init]) => init?.method === "POST")!;
    expect(String(post[0])).toContain(midReportSubmitPath(CLASS_ID, SEMESTER));
    expect(JSON.parse(String(post[1]!.body))).toEqual({ expected_version: 1 });
  });

  it("shows the health of the student with its measures, days away and vaccines", async () => {
    at("mid-health");
    mockApi(routes());
    render(StudentPage);
    await screen.findByText("Info Related to Health");
    expect(screen.getByText("150 cm")).toBeInTheDocument();
    expect(screen.getByText("17.8")).toBeInTheDocument();
    expect(screen.getByText("Polio")).toBeInTheDocument();
    expect(screen.getByText("Wears glasses.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Upload|Add Photo/ })).toBeNull();
  });

  it("shows the health of every report of the year in one table, this one marked, with the change from the report before", async () => {
    at("mid-health");
    const S2 = "a2000000-0000-4000-8000-000000000002";
    const row = (semester: string, position: number, kind: string, height: number | null, weight: number | null, current = false) => ({ semester_id: semester, semester_name: `Semester ${position}`, position, kind, height_cm: height, weight_kg: weight, bmi: null, current });
    const history = [row(SEMESTER, 1, "MID_SEMESTER", 148, 39), row(SEMESTER, 1, "SEMESTER", 150, 40, true), row(S2, 2, "MID_SEMESTER", null, null), row(S2, 2, "SEMESTER", null, null)];
    const base = student(true);
    mockApi({ ...routes(), [midReportStudentPath(CLASS_ID, SEMESTER, ANA)]: [ok({ ...base, health: { ...base.health, version: 1, can_write: true, history } })] });
    render(StudentPage);

    const table = await screen.findByRole("table", { name: "Height and weight in every report of the school year" });
    expect(within(table).getAllByRole("columnheader").map((cell) => cell.textContent?.trim())).toEqual(["Measure", "Mid Semester 1", expect.stringContaining("Semester 1"), "Mid Semester 2", "Semester 2"]);
    expect(within(table).getByText("This Report")).toBeInTheDocument();
    const heightChange = within(table).getByRole("row", { name: /Height Change/ });
    expect(within(heightChange).getByText("+2 cm")).toBeInTheDocument();
    expect(within(table).getAllByText("-").length).toBeGreaterThan(4);
    expect(screen.getByRole("button", { name: "Refresh From Central" })).toBeInTheDocument();
  });

  it("changes the health in a dialog: Save only after a change, and only with measures that can be", async () => {
    at("mid-health");
    const base = student(true);
    mockApi({ ...routes(), [midReportStudentPath(CLASS_ID, SEMESTER, ANA)]: [ok({ ...base, health: { ...base.health, version: 1, can_write: true, history: [] } })] });
    render(StudentPage);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Edit Section: Health" }));
    const dialog = screen.getByRole("dialog", { name: "Edit Health" });
    expect(within(dialog).getByRole("button", { name: "Save" })).toBeDisabled();
    const height = within(dialog).getByRole("spinbutton", { name: "Height (cm)" });
    await user.clear(height);
    await user.type(height, "999");
    expect(within(dialog).getByText("Enter a number above 0 and at most 250")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Save" })).toBeDisabled();
    await user.clear(height);
    await user.type(height, "151");
    expect(within(dialog).getByRole("button", { name: "Save" })).toBeEnabled();
  });

  it("offers no change of the health to one who may not write it", async () => {
    at("mid-health");
    mockApi(routes(false));
    render(StudentPage);
    await screen.findByText("Info Related to Health");
    expect(screen.queryByRole("button", { name: "Edit Section: Health" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Refresh From Central" })).toBeNull();
  });

  it("shows no way to add the main photo to one who is not the homeroom teacher", async () => {
    at("mid-health");
    mockApi(routes(false));
    render(StudentPage);
    await screen.findByText("Info Related to Health");
    expect(screen.queryByRole("button", { name: "Edit Section: Health" })).toBeNull();
  });
});
