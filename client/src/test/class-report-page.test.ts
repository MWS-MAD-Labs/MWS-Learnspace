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
    params: { id: "7c1e0000-0000-4000-8000-000000000001" },
    get url() {
      return pageState.url;
    },
  },
}));

const { default: ReportPage } = await import("../routes/(app)/classes/[id]/monthly-report/+page.svelte");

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

  it("shows the month, its status, and every student against every subject with how far each is", async () => {
    mockApi(routes(true));
    render(ReportPage);

    expect(await screen.findByRole("heading", { name: "November 2026" })).toBeInTheDocument();
    expect(await screen.findByText("Draft")).toBeInTheDocument();
    const row = within(await screen.findByRole("row", { name: /Ana Lestari/ }));
    expect(row.getByText("In Progress")).toBeInTheDocument();
    expect(row.getByText("Not Started")).toBeInTheDocument();
  });

  it("moves to the next and previous month by the address", async () => {
    mockApi(routes(true));
    render(ReportPage);
    await userEvent.click(await screen.findByRole("button", { name: "Next Month" }));
    expect(goto).toHaveBeenLastCalledWith(`/classes/${CLASS_ID}/monthly-report?month=2026-12`);
    await userEvent.click(screen.getByRole("button", { name: "Previous Month" }));
    expect(goto).toHaveBeenLastCalledWith(`/classes/${CLASS_ID}/monthly-report?month=2026-10`);
  });

  it("lets the teacher of a subject write its focus and objectives, saving only when something changed", async () => {
    const fetchMock = mockApi({ ...routes(true), [classReportSubjectPath(CLASS_ID, MONTH, MATH)]: [ok({ ...report(true), subjects: [section(true, { focus: "Circles and volume", version: 3 })] })] });
    render(ReportPage);
    await userEvent.click(await screen.findByRole("button", { name: "Mathematics" }));
    const dialog = within(await screen.findByRole("dialog"));
    const save = dialog.getByRole("button", { name: "Save" });
    expect(save).toBeDisabled();

    await userEvent.type(dialog.getByLabelText("Learning Focus"), " and volume");
    expect(save).toBeEnabled();
    await userEvent.click(save);

    expect(putBody(fetchMock)).toEqual({ expected_version: 2, focus: "Circles and volume", objectives: [{ id: OBJECTIVE, text: "Identify parts of a circle" }] });
  });

  it("shows a subject as read only to someone who does not write it", async () => {
    mockApi(routes(false));
    render(ReportPage);
    await userEvent.click(await screen.findByRole("button", { name: "Mathematics" }));
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByLabelText("Learning Focus")).toBeDisabled();
    expect(dialog.queryByRole("button", { name: "Save" })).toBeNull();
    expect(dialog.queryByRole("button", { name: "Add Objective" })).toBeNull();
  });

  it("lets the teacher of a subject mark a student at a level for each objective", async () => {
    const fetchMock = mockApi({ ...routes(true), [classReportStudentSubjectPath(CLASS_ID, MONTH, ANA, MATH)]: [ok(student(true))] });
    render(ReportPage);
    await userEvent.click(within(await screen.findByRole("row", { name: /Ana Lestari/ })).getByRole("button", { name: "In Progress" }));
    const dialog = within(await screen.findByRole("dialog"));

    await userEvent.click(await dialog.findByRole("radio", { name: "Thriving" }));
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));

    expect(putBody(fetchMock)).toEqual({ expected_version: 0, highlight: "", levels: { [OBJECTIVE]: 3 } });
  });

  it("lets the homeroom teacher write the rest of the student", async () => {
    const fetchMock = mockApi({ ...routes(true), [classReportStudentPath(CLASS_ID, MONTH, ANA)]: [ok(student(true))] });
    render(ReportPage);
    await userEvent.click(within(await screen.findByRole("row", { name: /Ana Lestari/ })).getByRole("button", { name: "Not Started" }));
    const dialog = within(await screen.findByRole("dialog"));

    await userEvent.type(await dialog.findByLabelText("Areas of Growth"), "Reads more");
    await userEvent.click(dialog.getByRole("button", { name: "Save" }));

    expect(putBody(fetchMock)).toMatchObject({ expected_version: 0, areas_of_growth: "Reads more" });
  });
});
