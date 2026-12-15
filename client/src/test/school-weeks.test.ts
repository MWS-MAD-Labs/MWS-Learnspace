import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MockInstance } from "vitest";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { ApiPath, iepSemesterWeeksPath, iepWeekPath } from "#lib/constants/api.ts";
import { ClassText, SchoolWeekText } from "#lib/constants/copy.ts";
import { NAV_SECTIONS } from "#lib/constants/navigation.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { hasWeekErrors, openingSemester, toWeekForm, weekCell, weekFormErrors } from "#lib/utils/iep-weeks.ts";
import { visibleNavSections } from "#lib/utils/navigation.ts";
import type { IepCalendarWeek } from "#lib/validation/iep.ts";
import { mockApi, ok, validAcademicYear } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

const { default: SchoolWeeksPage } = await import("../routes/(app)/school-weeks/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const FIRST = "5e3a0000-0000-4000-8000-000000000001";
const SECOND = "5e3a0000-0000-4000-8000-000000000002";
const COORDINATOR = [Permission.USE, Permission.IEP_READ, Permission.IEP_MANAGE, Permission.IEP_CALENDAR];
const week = (over: Partial<IepCalendarWeek> = {}): IepCalendarWeek => ({
  id: "6a000000-0000-4000-8000-000000000001",
  semester_id: FIRST,
  month: "2026-11",
  week_number: 1,
  start_date: "2026-11-01",
  end_date: "2026-11-08",
  days: 8,
  closing: [],
  edited: false,
  locked: false,
  started: true,
  ...over,
});
const WEEK_2 = week({ id: "6a000000-0000-4000-8000-000000000002", week_number: 2, start_date: "2026-11-09", end_date: "2026-11-15", days: 7 });
const WEEK_4 = week({ id: "6a000000-0000-4000-8000-000000000004", week_number: 4, start_date: "2026-11-23", end_date: "2026-11-30", days: 8, closing: ["MONTH", "MID_SEMESTER"], started: false });
const DEC_1 = week({ id: "6a000000-0000-4000-8000-000000000005", month: "2026-12", week_number: 1, start_date: "2026-12-01", end_date: "2026-12-09", days: 9, started: false });
const DEC_2 = week({ id: "6a000000-0000-4000-8000-000000000006", month: "2026-12", week_number: 2, start_date: "2026-12-10", end_date: "2026-12-30", days: 21, started: false });
const list = (items: IepCalendarWeek[]) => ok({ items });

const open = async (routes: Parameters<typeof mockApi>[0] = {}, permissions: string[] = COORDINATOR) => {
  const fetch = mockApi({ [ApiPath.ACADEMIC_YEARS]: [ok([validAcademicYear()])], [iepSemesterWeeksPath(FIRST)]: [list([week(), WEEK_2, WEEK_4, DEC_1, DEC_2])], ...routes });
  session.user = validMe({ permissions });
  render(SchoolWeeksPage);
  return fetch;
};
const rows = () => within(screen.getByRole("table", { name: SchoolWeekText.CAPTION })).getAllByRole("row").slice(1);
const cells = (row: HTMLElement) => within(row).getAllByRole("cell").map((cell) => cell.textContent?.trim());
const calls = (fetch: ReturnType<typeof vi.fn>, method: string) => (fetch.mock.calls as unknown as [unknown, RequestInit | undefined][]).filter(([, init]) => init?.method === method);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-16T03:00:00Z"));
});

afterEach(() => {
  session.user = null;
  toast.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the rules of a week form", () => {
  it("wants both days, in order, inside the semester", () => {
    const semester = { start_date: "2026-07-01", end_date: "2026-12-30" };

    expect(hasWeekErrors(weekFormErrors({ start: "2026-11-09", end: "2026-11-15" }, semester))).toBe(false);
    expect(weekFormErrors({ start: "", end: "2026-11-15" }, semester).dates).toBe(SchoolWeekText.ERROR_DATES);
    expect(weekFormErrors({ start: "2026-11-16", end: "2026-11-15" }, semester).dates).toBe(SchoolWeekText.ERROR_ORDER);
    expect(weekFormErrors({ start: "2026-06-30", end: "2026-07-05" }, semester).dates).toBe(SchoolWeekText.ERROR_OUTSIDE);
    expect(weekFormErrors({ start: "2026-12-28", end: "2026-12-31" }, semester).dates).toBe(SchoolWeekText.ERROR_OUTSIDE);
    expect(weekFormErrors({ start: "2026-11-16", end: "2026-11-20" }, semester, "2026-11-16").dates).toBe(SchoolWeekText.ERROR_PAST);
    expect(hasWeekErrors(weekFormErrors({ start: "2026-11-17", end: "2026-11-20" }, semester, "2026-11-16"))).toBe(false);
  });

  it("opens on the semester that holds today, else the first", () => {
    const semesters = validAcademicYear().semesters;
    expect(openingSemester(semesters, "2027-02-01")?.id).toBe(SECOND);
    expect(openingSemester(semesters, "2026-11-16")?.id).toBe(FIRST);
    expect(openingSemester(semesters, "2025-01-01")?.id).toBe(FIRST);
    expect(openingSemester([], "2026-11-16")).toBeNull();
  });

  it("names a week and its dates, and starts the form from them", () => {
    expect(weekCell(WEEK_4, "week")).toBe("Week 4");
    expect(weekCell(WEEK_4, "dates")).toBe("23 to 30 Nov");
    expect(weekCell({ ...WEEK_4, start_date: "2026-12-28", end_date: "2027-01-03" }, "dates")).toBe("28 Dec to 3 Jan");
    expect(weekCell(WEEK_4, "days")).toBe("8");
    expect(toWeekForm(WEEK_4)).toEqual({ id: WEEK_4.id, title: "Week 4, November 2026", start: "2026-11-23", end: "2026-11-30" });
  });
});

describe("the menu", () => {
  it("has School Weeks only for those who hold the calendar permission", () => {
    const labels = (permissions: Permission[]) => visibleNavSections(permissions, NAV_SECTIONS).flatMap((section) => section.items.map((item) => item.label));

    expect(labels([Permission.USE, Permission.IEP_READ, Permission.IEP_CALENDAR])).toContain("School Weeks");
    expect(labels([Permission.USE, Permission.IEP_READ, Permission.IEP_MANAGE])).not.toContain("School Weeks");
  });
});

describe("/school-weeks", () => {
  // Changing the dates asks first; these tests answer yes.
  let ask: MockInstance<typeof confirm.ask>;
  beforeEach(() => {
    ask = vi.spyOn(confirm, "ask").mockResolvedValue(true);
  });
  afterEach(() => ask.mockRestore());

  it("lists the weeks of the semester that holds today, with their dates and what each closes", async () => {
    await open();

    await screen.findByRole("table", { name: SchoolWeekText.CAPTION });
    expect(cells(rows()[0]!).slice(0, 4)).toEqual(["November", "Week 1", "1 to 8 Nov", "8"]);
    expect(cells(rows()[1]!).slice(1, 3)).toEqual(["Week 2", "9 to 15 Nov"]);
    expect(cells(rows()[1]!)[0]).toBe("");
    expect(screen.getByText(/^5 weeks · \d+ close/)).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "School Days" })).toHaveClass("align-right");
    expect(cells(rows()[2]!)[3]).toBe("8");
    expect(within(rows()[2]!).getByRole("button", { name: `2 ${SchoolWeekText.CLOSES_MANY}` })).toBeInTheDocument();
    expect(cells(rows()[0]!)[4]).toBe(ClassText.EMPTY_VALUE);
  });

  it("changes the dates of a week, sending only the two days, and shows the new dates", async () => {
    const moved = week({ ...DEC_1, start_date: "2026-12-02", end_date: "2026-12-09", days: 8, started: false, edited: true });
    const next = week({ ...DEC_2, start_date: "2026-12-10", started: false });
    const fetch = await open({ [iepWeekPath(DEC_1.id)]: [ok(moved)], [iepSemesterWeeksPath(FIRST)]: [list([week(), WEEK_2, WEEK_4, DEC_1, DEC_2]), list([week(), WEEK_2, WEEK_4, moved, next])] });
    await screen.findByRole("table", { name: SchoolWeekText.CAPTION });

    await userEvent.click(screen.getByRole("button", { name: `${SchoolWeekText.EDIT}: Week 1, December 2026` }));
    const save = screen.getByRole("button", { name: SchoolWeekText.SAVE });
    expect(save).toBeDisabled();
    await userEvent.clear(screen.getByLabelText(SchoolWeekText.START_LABEL));
    await userEvent.type(screen.getByLabelText(SchoolWeekText.START_LABEL), "2026-12-02");
    expect(save).toBeEnabled();
    // It says the week beside it moves too; no sends nothing.
    ask.mockResolvedValueOnce(false);
    await userEvent.click(save);
    expect(ask).toHaveBeenLastCalledWith(expect.objectContaining({ title: SchoolWeekText.SAVE_TITLE, message: SchoolWeekText.SAVE_MESSAGE }));
    expect(calls(fetch, "PUT")).toHaveLength(0);
    await userEvent.click(save);

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(JSON.parse(String(calls(fetch, "PUT")[0]![1]!.body))).toEqual({ start_date: "2026-12-02", end_date: "2026-12-09" });
    expect(await screen.findByText("2 to 9 Dec")).toBeInTheDocument();
    expect(screen.getByText(SchoolWeekText.EDITED)).toBeInTheDocument();
    expect(toast.items.map((item) => item.message)).toContain(SchoolWeekText.SAVED);
  });

  it("keeps Save off when the end comes before the start, and says why", async () => {
    await open();
    await screen.findByRole("table", { name: SchoolWeekText.CAPTION });

    await userEvent.click(screen.getByRole("button", { name: `${SchoolWeekText.EDIT}: Week 1, December 2026` }));
    await userEvent.clear(screen.getByLabelText(SchoolWeekText.END_LABEL));
    await userEvent.type(screen.getByLabelText(SchoolWeekText.END_LABEL), "2026-12-01");
    await userEvent.clear(screen.getByLabelText(SchoolWeekText.START_LABEL));
    await userEvent.type(screen.getByLabelText(SchoolWeekText.START_LABEL), "2026-12-03");

    expect(screen.getByText(SchoolWeekText.ERROR_ORDER)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: SchoolWeekText.SAVE })).toBeDisabled();
  });

  it("shows the reason of the server when it refuses, and keeps the form open", async () => {
    await open({ [iepWeekPath(DEC_1.id)]: [{ status: 409, body: { errors: "The week beside it has started or is locked, so its day stays" } }], [iepSemesterWeeksPath(FIRST)]: [list([week(), WEEK_2, WEEK_4, DEC_1, DEC_2]), list([week(), WEEK_2, WEEK_4, DEC_1, DEC_2])] });
    await screen.findByRole("table", { name: SchoolWeekText.CAPTION });

    await userEvent.click(screen.getByRole("button", { name: `${SchoolWeekText.EDIT}: Week 1, December 2026` }));
    await userEvent.clear(screen.getByLabelText(SchoolWeekText.END_LABEL));
    await userEvent.type(screen.getByLabelText(SchoolWeekText.END_LABEL), "2026-12-12");
    await userEvent.click(screen.getByRole("button", { name: SchoolWeekText.SAVE }));

    expect(await screen.findByRole("alert")).toHaveTextContent("The week beside it has started or is locked, so its day stays");
    expect(screen.getByLabelText(SchoolWeekText.END_LABEL)).toBeInTheDocument();
  });

  it("marks a locked week and gives it no way to be changed", async () => {
    await open({ [iepSemesterWeeksPath(FIRST)]: [list([week({ locked: true }), WEEK_2, DEC_1, DEC_2])] });

    await screen.findByRole("table", { name: SchoolWeekText.CAPTION });
    expect(within(rows()[0]!).getByText(SchoolWeekText.LOCKED)).toBeInTheDocument();
    expect(within(rows()[0]!).getByRole("button", { name: new RegExp(`^${SchoolWeekText.LOCKED_HINT}`) })).toBeDisabled();
  });

  it("marks a week that has started and gives it no way to be changed, while the weeks to come can be", async () => {
    await open();

    await screen.findByRole("table", { name: SchoolWeekText.CAPTION });
    expect(within(rows()[1]!).getByText(SchoolWeekText.STARTED)).toBeInTheDocument();
    expect(within(rows()[1]!).getByRole("button", { name: new RegExp(`^${SchoolWeekText.STARTED_HINT}`) })).toBeDisabled();
    expect(within(rows()[3]!).getByRole("button", { name: /Edit Dates: Week 1/ })).toBeEnabled();
  });

  it("holds the first day of the semester and its last day, and asks for a first day after today", async () => {
    await open();
    await screen.findByRole("table", { name: SchoolWeekText.CAPTION });

    await userEvent.click(screen.getByRole("button", { name: `${SchoolWeekText.EDIT}: Week 2, December 2026` }));

    expect(screen.getByLabelText(SchoolWeekText.END_LABEL)).toBeDisabled();
    expect(screen.getByLabelText(SchoolWeekText.START_LABEL)).toBeEnabled();
    expect(screen.getByLabelText(SchoolWeekText.START_LABEL)).toHaveAttribute("min", "2026-11-17");
  });

  it("reads the weeks of another semester when it is chosen", async () => {
    const other = week({ id: "6a000000-0000-4000-8000-000000000009", semester_id: SECOND, month: "2027-01", start_date: "2027-01-01", end_date: "2027-01-10" });
    const fetch = await open({ [iepSemesterWeeksPath(SECOND)]: [list([other])] });
    await screen.findByRole("table", { name: SchoolWeekText.CAPTION });

    await userEvent.click(screen.getByRole("radio", { name: "Semester 2" }));

    expect(await screen.findByText("January")).toBeInTheDocument();
    expect((fetch.mock.calls as unknown as [unknown][]).some(([url]) => String(url).includes(`semester_id=${SECOND}`))).toBe(true);
  });

  it("is only for the coordinator who holds the permission: the others see no access and no request is made", async () => {
    const fetch = await open({}, [Permission.USE, Permission.IEP_READ, Permission.IEP_MANAGE]);

    expect(await screen.findByText(ClassText.FORBIDDEN_TITLE)).toBeInTheDocument();
    expect((fetch.mock.calls as unknown as [unknown][]).some(([url]) => String(url).includes("/api/iep/weeks"))).toBe(false);
  });
});
