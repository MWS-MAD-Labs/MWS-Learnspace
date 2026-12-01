import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiPath, midReportActivityPath, midReportDeliveryPath, midReportOverviewPath, midReportPath, midReportPublicationsPath, midReportStudentActivityPath, midReportStudentPath, midReportSubmitPath } from "#lib/constants/api.ts";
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
    { id: ANA, full_name: "Ana Lestari", nick_name: "Ana", activities: { [DANCE]: "DONE", [MATH]: "PARTIAL" } },
    { id: BUDI, full_name: "Budi Santoso", nick_name: "Budi", activities: { [DANCE]: "EMPTY", [MATH]: "EMPTY" } },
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
    session.user = { ...validMe(), permissions: [Permission.USE, Permission.REPORT_READ, Permission.REPORT_WRITE] };
    pageState.url = new URL(`http://app.test/classes/${CLASS_ID}/mid-semester?semester=${SEMESTER}`);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    goto.mockReset();
  });

  it("shows every student against every activity under its pillar, each student a link to the document of the semester, with the semesters beside it", async () => {
    mockApi(routes());
    render(ClassPage);

    expect(await screen.findByRole("link", { name: "Ana Lestari" })).toHaveAttribute("href", `/classes/${CLASS_ID}/mid-semester/students/${ANA}?semester=${SEMESTER}`);
    expect(screen.getAllByText("Dance").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Passion").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Intellect").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Done")).toHaveLength(1);
    expect(screen.getByRole("complementary", { name: "Semesters" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Semester 2/ }));
    expect(goto).toHaveBeenCalledWith(`/classes/${CLASS_ID}/mid-semester?semester=${SECOND}`, { replaceState: true });
  });

  it("has a card for each activity with who writes it, how far the class is, and the way to the report of the first student still to write", async () => {
    mockApi(routes());
    render(ClassPage);

    expect(await screen.findByText("1 of 2 students written")).toBeInTheDocument();
    const links = screen.getAllByRole("link", { name: "Write in Student Report" });
    // Only the activity the person writes (Dance) has the way: Ana is done, so Budi is the first still to write. Math is another teacher's and has none.
    expect(links.map((link) => link.getAttribute("href"))).toEqual([`/classes/${CLASS_ID}/mid-semester/students/${BUDI}?semester=${SEMESTER}#mid-activity-${DANCE}`]);
    expect(screen.getByText(/written inside the report of every student/)).toBeInTheDocument();
  });

  it("folds the pillars when the class has many activities, keeps the ones the person writes open, and shows the rest with its button", async () => {
    const many = Array.from({ length: 14 }, (_, index) => activity(`5c000000-0000-4000-8000-${String(index).padStart(12, "0")}`, `Activity ${index}`, { can_write: index === 0 }));
    mockApi({ ...routes(), [midReportPath(CLASS_ID, SEMESTER)]: [ok(report({ pillars: [{ pillar: "INTELLECT", activities: many }] }))] });
    render(ClassPage);

    expect(await screen.findByRole("button", { name: /^Yours/ })).toHaveAttribute("aria-expanded", "true");
    const pillar = screen.getByRole("button", { name: /^Intellect/ });
    expect(pillar).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(pillar);
    expect(await screen.findByText("Activity 7")).toBeInTheDocument();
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
  afterEach(() => vi.unstubAllGlobals());

  it("reads as numbered sections under the pillars, with what is not written said so and the gallery of each activity", async () => {
    mockApi(routes());
    render(StudentPage);

    expect(await screen.findByRole("heading", { name: "Ana Lestari" })).toBeInTheDocument();
    // The activity the person writes is first, under Yours; the rest sit under their pillars.
    expect(screen.getByRole("heading", { name: "Yours" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Intellect" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Dance/ })).toBeInTheDocument();
    expect(screen.getByText("Fractions.")).toBeInTheDocument();
    expect(screen.getAllByText("0 of 4 photos")).toHaveLength(2);
    expect(screen.getAllByText("Not written yet.").length).toBeGreaterThan(4);
  });

  it("writes an activity in place: the focus of the class first, then the texts of the student, marked as required, saving only what changed", async () => {
    const fetchMock = mockApi({
      ...routes(),
      [midReportActivityPath(CLASS_ID, SEMESTER, DANCE)]: [ok(report({ pillars: [{ pillar: "PASSION", activities: [activity(DANCE, "Dance", { learning_focus: "Basic steps.", version: 2 })] }] }))],
      [midReportStudentActivityPath(CLASS_ID, SEMESTER, ANA, DANCE)]: [ok(student(true))],
    });
    render(StudentPage);
    await userEvent.click(await screen.findByRole("button", { name: "Edit Section: Dance" }));
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    expect(screen.getByLabelText("Learning Focus")).toHaveAttribute("aria-required", "true");
    expect(screen.getByLabelText("Closing Line")).not.toHaveAttribute("aria-required");

    await userEvent.type(screen.getByLabelText("Learning Focus"), "Basic steps.");
    await userEvent.type(screen.getByLabelText("Accomplishments"), "Moves well.");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    const sent = puts(fetchMock);
    expect(sent[0]).toEqual({ url: expect.stringContaining(midReportActivityPath(CLASS_ID, SEMESTER, DANCE)), body: { expected_version: 1, learning_focus: "Basic steps." } });
    expect(sent[1]!.body).toEqual({ expected_version: 0, accomplishments: "Moves well.", areas_of_growth: "", classroom_support: "", parental_support: "", closing: "" });
  });

  it("shows the PDF before it is kept: the eye leads to the preview, and the page has no download of its own", async () => {
    mockApi(routes());
    render(StudentPage);

    await userEvent.click(await screen.findByRole("button", { name: "View" }));

    expect(goto).toHaveBeenLastCalledWith(`/classes/${CLASS_ID}/mid-semester/students/${ANA}/sheet?semester=${SEMESTER}`);
    expect(screen.queryByRole("button", { name: "Download PDF" })).toBeNull();
    expect(download).not.toHaveBeenCalled();
  });

  it("carries no long notes under the photo and the gallery, and shows the MTSS to look at with the way to the interventions", async () => {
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

  it("leads to the report as the family sees it by its own button beside the eye", async () => {
    mockApi(routes());
    render(StudentPage);
    await userEvent.click(await screen.findByRole("button", { name: "View as Guardian" }));

    expect(goto).toHaveBeenLastCalledWith(`/classes/${CLASS_ID}/mid-semester/students/${ANA}/guardian-view?semester=${SEMESTER}`);
  });

  it("shows how the report goes to the guardians, sends it now when the person may, and says who has read it", async () => {
    const approved = report({ status: "APPROVED", delivery: { state: "SCHEDULED", send_on: "2026-12-01", sent_at: null, guardian_count: 2, acknowledged_count: 0, note: null, can_send: true } });
    const sent = report({ status: "APPROVED", delivery: { state: "SENT", send_on: "2026-12-01", sent_at: "2026-12-01T03:00:00.000Z", guardian_count: 2, acknowledged_count: 0, note: null, can_send: false } });
    const fetchMock = mockApi({ ...routes(), [midReportPath(CLASS_ID, SEMESTER)]: [ok(approved), ok(approved), ok(sent), ok(sent)], [midReportDeliveryPath(CLASS_ID, SEMESTER)]: [ok(sent)] });
    render(StudentPage);

    expect((await screen.findAllByText("Delivery to Guardians")).length).toBeGreaterThan(0);
    const ask = vi.spyOn(confirm, "ask").mockResolvedValue(true);
    await userEvent.click(await screen.findByRole("button", { name: "Send Now" }));
    ask.mockRestore();

    expect(puts(fetchMock).some((call) => call.url.endsWith(midReportDeliveryPath(CLASS_ID, SEMESTER)) && (call.body as { action: string }).action === "SEND_NOW")).toBe(true);
  });

  it("has a card for the formal photo of the cover and another for the signature photo of the Life page", async () => {
    mockApi(routes());
    render(StudentPage);

    expect(await screen.findByText("Formal Photo")).toBeInTheDocument();
    expect(screen.getByText("Signature Photo")).toBeInTheDocument();
    expect(screen.queryByText("Main Photo")).toBeNull();
  });

  it("lets only the teacher of an activity write it, and shows the others dimmed with who writes them", async () => {
    mockApi(routes());
    render(StudentPage);

    await screen.findByRole("heading", { name: /Dance/ });
    expect(screen.getByRole("button", { name: "Edit Section: Dance" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit Section: Math" })).toBeNull();
    expect(screen.getByText("Teacher One")).toBeInTheDocument();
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

  it("shows the health of the student with its measures, days away and vaccines, and the part for the main photo", async () => {
    mockApi(routes());
    render(StudentPage);
    await screen.findByText("Info Related to Health");
    expect(screen.getByText("150 cm")).toBeInTheDocument();
    expect(screen.getByText("17.8")).toBeInTheDocument();
    expect(screen.getByText("Polio")).toBeInTheDocument();
    expect(screen.getByText("Signature Photo")).toBeInTheDocument();
    expect(screen.getByText("Wears glasses.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Upload|Add Photo/ })).toBeNull();
  });

  it("shows no way to add the main photo to one who is not the homeroom teacher", async () => {
    mockApi(routes(false));
    render(StudentPage);
    await screen.findByText("Info Related to Health");
    expect(screen.queryByRole("button", { name: "Edit Section: Health" })).toBeNull();
  });
});
