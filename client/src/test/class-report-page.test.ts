import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { classReportOverviewPath, classReportPath, classReportStudentPath, classReportStudentSubjectPath, classReportSubjectPath } from "#lib/constants/api.ts";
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
const { default: StudentPage } = await import("../routes/(app)/classes/[id]/monthly-report/students/[studentId]/+page.svelte");

const MONTH = "2026-11";
const MATH = "5a000000-0000-4000-8000-000000000001";
const OBJECTIVE = "0b000000-0000-4000-8000-000000000001";
const ANA = "a0000000-0000-4000-8000-000000000001";
const section = (canWrite: boolean, overrides = {}) => ({
  subject: { id: MATH, name: "Mathematics" }, scale: "EXPLORING", focus: "Circles", objectives: [{ id: OBJECTIVE, text: "Identify parts of a circle" }], version: 2,
  writers: [{ person_id: "p1", name: "Teacher Math" }], can_write: canWrite, ...overrides,
});
const report = (canWrite: boolean) => ({ id: "d0000000-0000-4000-8000-000000000001", month: MONTH, status: "DRAFT", version: 1, subjects: [section(canWrite)] });
const overview = {
  month: MONTH, status: "DRAFT", subjects: [{ id: MATH, name: "Mathematics" }],
  students: [{ id: ANA, full_name: "Ana Lestari", nick_name: "Ana", homeroom: "EMPTY", subjects: { [MATH]: "PARTIAL" } }],
};
const student = (canWrite: boolean) => ({
  student: { id: ANA, full_name: "Ana Lestari", nick_name: "Ana", gender: "FEMALE" }, month: MONTH, status: "DRAFT",
  areas_of_growth: "", goals_next_month: "", classroom_support: "", parental_support: "", closing: "", version: 0, can_write: canWrite,
  subjects: [{ subject: { id: MATH, name: "Mathematics" }, scale: "EXPLORING", objectives: [{ id: OBJECTIVE, text: "Identify parts of a circle" }], highlight: "", levels: {}, version: 0, can_write: canWrite }],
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
    expect(row.getByText("Not Started")).toBeInTheDocument();
    expect(row.getByRole("link", { name: "Ana Lestari" })).toHaveAttribute("href", `/classes/${CLASS_ID}/monthly-report/students/${ANA}?month=${MONTH}`);
  });

  it("lists the months beside the page with the status of the one looked at, and moves to another by the address", async () => {
    mockApi(routes(true));
    render(ReportPage);
    expect(await screen.findByRole("button", { name: "November 2026: Draft" })).toHaveAttribute("aria-current", "true");

    await userEvent.click(screen.getByRole("button", { name: "October 2026: Open" }));

    expect(goto).toHaveBeenLastCalledWith(`/classes/${CLASS_ID}/monthly-report?month=2026-10`, { replaceState: true });
  });

  it("lists the subjects of the report with who writes each and whether its focus and objectives are written", async () => {
    mockApi(routes(true));
    render(ReportPage);

    expect(await screen.findByText("Written by Teacher Math")).toBeInTheDocument();
    expect(screen.getByText("Learning Focus and Objectives")).toBeInTheDocument();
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

  it("writes a part of the homeroom teacher in place", async () => {
    const fetchMock = mockApi({ ...routes(true), [classReportStudentPath(CLASS_ID, MONTH, ANA)]: [ok(student(true))] });
    render(StudentPage);
    await userEvent.click(await screen.findByRole("button", { name: "Edit Section: Areas of Growth" }));

    await userEvent.type(screen.getByLabelText("Areas of Growth"), "Reads more");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(putBody(fetchMock)).toMatchObject({ expected_version: 0, areas_of_growth: "Reads more" });
  });

  it("offers no pencil to someone who does not write", async () => {
    mockApi(routes(false));
    render(StudentPage);
    await screen.findByRole("heading", { name: /Mathematics/ });
    expect(screen.queryByRole("button", { name: /Edit Section/ })).toBeNull();
  });
});
