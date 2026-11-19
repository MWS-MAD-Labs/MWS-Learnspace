import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Gender } from "#lib/constants/academic.ts";
import { classRosterPath } from "#lib/constants/api.ts";
import { ClassText, PaginationText, RosterText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { CLASS_ID, mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { paging, rosterStudent } from "./roster-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));
vi.mock("$app/state", () => ({ page: { params: { id: CLASS_ID } } }));

const { default: ClassStudentsPage } = await import("../routes/(app)/classes/[id]/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const TODAY = "2026-11-16";
const CLASS_USER = [Permission.USE];
const MTSS_USER = [Permission.USE, Permission.MTSS_READ];

const list = (items: unknown[], size = 10) => ok({ items, paging: paging(items.length, 1, size) });
// The parameters in the order the store writes them: search, gender, status, sort, order, page, size. A class sends no class_id.
const ORDER = ["search", "gender", "status", "sort", "order", "page", "size"] as const;
const rosterPath = (params: Partial<Record<(typeof ORDER)[number], string>> = {}) => {
  const all: Partial<Record<(typeof ORDER)[number], string>> = { status: "ACTIVE", page: "1", size: "10", ...params };
  return classRosterPath(CLASS_ID, Object.fromEntries(ORDER.filter((key) => all[key] !== undefined).map((key) => [key, all[key]!])));
};
const urls = (fetch: ReturnType<typeof vi.fn>) => (fetch.mock.calls as unknown as [unknown][]).map(([url]) => String(url));
const heads = () => within(screen.getByRole("table", { name: RosterText.STUDENTS_CAPTION })).getAllByRole("columnheader").map((head) => head.textContent?.trim());
const rows = () => within(screen.getByRole("table", { name: RosterText.STUDENTS_CAPTION })).getAllByRole("row").slice(1);
const cellsOf = (row: HTMLElement) => within(row).getAllByRole("cell").map((cell) => cell.textContent?.trim());

const open = (routes: Parameters<typeof mockApi>[0] = {}, permissions = CLASS_USER) => {
  const fetch = mockApi({ [rosterPath()]: [list([rosterStudent()])], ...routes });
  session.user = validMe({ permissions });
  render(ClassStudentsPage);
  return fetch;
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${TODAY}T03:00:00Z`));
});

afterEach(() => {
  session.user = null;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the students of a class", () => {
  it("lists the fields of the roster, without Duration for someone who may not read MTSS", async () => {
    open();

    await screen.findByRole("table", { name: RosterText.STUDENTS_CAPTION });
    expect(heads()).toEqual(["Full Name", "NIS", "Grade", "Gender", "Status", "SE Teacher"]);
    expect(cellsOf(rows()[0]!)).toEqual(["Ana Putri", "2401", "Grade 3", "Female", "Active", "Sari Dewi"]);
  });

  it("adds how long each student has had an open case for someone who may read MTSS, and a dash without one", async () => {
    open(
      { [rosterPath()]: [list([rosterStudent({ open_since: "2026-08-10T02:00:00.000Z" }), rosterStudent({ id: "5d000000-0000-4000-8000-000000000002", full_name: "Bima", open_since: null })])] },
      MTSS_USER,
    );

    await screen.findByRole("table", { name: RosterText.STUDENTS_CAPTION });
    expect(heads().at(-1)).toBe("Duration");
    expect(cellsOf(rows()[0]!).at(-1)).toBe("3 months");
    expect(cellsOf(rows()[1]!).at(-1)).toBe(ClassText.EMPTY_VALUE);
    expect(screen.queryByText("Not in MTSS")).not.toBeInTheDocument();
  });

  it("says You for the special education teacher who asked, and a count that opens a list for several", async () => {
    open({
      [rosterPath()]: [
        list([
          rosterStudent({ se_teachers: [{ person_id: "p-me", name: "Me Myself", is_you: true }] }),
          rosterStudent({ id: "5d000000-0000-4000-8000-000000000002", full_name: "Bima", se_teachers: [{ person_id: "p-a", name: "Ayu", is_you: false }, { person_id: "p-b", name: "Bayu", is_you: false }] }),
          rosterStudent({ id: "5d000000-0000-4000-8000-000000000003", full_name: "Citra", se_teachers: [] }),
        ]),
      ],
    });

    await screen.findByRole("table", { name: RosterText.STUDENTS_CAPTION });
    const [first, second, third] = rows();
    expect(cellsOf(first!)[5]).toBe("You");
    expect(screen.queryByText("Me Myself")).not.toBeInTheDocument();
    expect(cellsOf(second!)[5]).toBe(`2 ${RosterText.SE_TEACHERS_MANY}`);
    expect(cellsOf(third!)[5]).toBe(ClassText.EMPTY_VALUE);
    await userEvent.click(within(second!).getByRole("button", { name: /2 teachers/ }));
    expect(await screen.findByText("Ayu")).toBeInTheDocument();
    expect(screen.getByText("Bayu")).toBeInTheDocument();
  });

  it("asks the server for each filter, and starts again from the first page", async () => {
    const fetch = open({
      [rosterPath({ gender: Gender.MALE })]: [list([])],
      [rosterPath({ gender: Gender.MALE, status: "INACTIVE" })]: [list([])],
    });
    await screen.findByRole("table", { name: RosterText.STUDENTS_CAPTION });

    await userEvent.click(screen.getByRole("button", { name: new RegExp(RosterText.GENDER_FILTER) }));
    await userEvent.click(screen.getByRole("option", { name: "Male" }));
    expect(await screen.findByText(RosterText.EMPTY_STUDENTS_FILTERED)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: new RegExp(RosterText.STATUS_FILTER) }));
    await userEvent.click(screen.getByRole("option", { name: "Inactive" }));

    await vi.waitFor(() => expect(urls(fetch)).toContain(rosterPath({ gender: Gender.MALE, status: "INACTIVE" })));
  });

  it("goes to the next page, and back to the first when a filter changes", async () => {
    const full = ok({ items: [rosterStudent()], paging: paging(25, 1, 10) });
    const second = ok({ items: [rosterStudent({ full_name: "Citra" })], paging: paging(25, 2, 10) });
    const fetch = open({
      [rosterPath()]: [full],
      [rosterPath({ page: "2" })]: [second],
      [rosterPath({ gender: Gender.MALE })]: [list([])],
    });
    await screen.findByRole("table", { name: RosterText.STUDENTS_CAPTION });

    await userEvent.click(screen.getByRole("button", { name: PaginationText.NEXT }));
    expect(await screen.findByText("Citra")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: new RegExp(RosterText.GENDER_FILTER) }));
    await userEvent.click(screen.getByRole("option", { name: "Male" }));

    await vi.waitFor(() => expect(urls(fetch)).toContain(rosterPath({ gender: Gender.MALE })));
    expect(urls(fetch).some((url) => url.includes("gender=MALE") && url.includes("page=2"))).toBe(false);
  });

  it("searches when the search is sent, and again without the text when it is cleared", async () => {
    const fetch = open({ [rosterPath({ search: "ana" })]: [list([rosterStudent()])] });
    await screen.findByRole("table", { name: RosterText.STUDENTS_CAPTION });
    const before = urls(fetch).length;

    await userEvent.type(screen.getByPlaceholderText(RosterText.SEARCH_STUDENTS_PLACEHOLDER), "ana");
    expect(urls(fetch)).toHaveLength(before);
    await userEvent.click(screen.getByRole("button", { name: RosterText.SEARCH_STUDENTS }));
    await vi.waitFor(() => expect(urls(fetch)).toContain(rosterPath({ search: "ana" })));
    const asked = urls(fetch).length;

    await userEvent.click(screen.getByRole("button", { name: RosterText.SEARCH_CLEAR }));

    await vi.waitFor(() => expect(urls(fetch).length).toBeGreaterThan(asked));
    expect(urls(fetch).at(-1)).toBe(rosterPath());
  });

  it("sorts by NIS ascending, then descending, and only NIS can be sorted", async () => {
    const fetch = open({
      [rosterPath({ sort: "nis", order: "asc" })]: [list([rosterStudent()])],
      [rosterPath({ sort: "nis", order: "desc" })]: [list([rosterStudent()])],
    });
    await screen.findByRole("table", { name: RosterText.STUDENTS_CAPTION });
    expect(within(screen.getByRole("table", { name: RosterText.STUDENTS_CAPTION })).getAllByRole("columnheader").filter((head) => head.getAttribute("aria-sort") !== null)).toHaveLength(1);

    await userEvent.click(screen.getByRole("button", { name: RosterText.COLUMN_NIS }));
    await vi.waitFor(() => expect(urls(fetch)).toContain(rosterPath({ sort: "nis", order: "asc" })));
    await userEvent.click(screen.getByRole("button", { name: RosterText.COLUMN_NIS }));

    await vi.waitFor(() => expect(urls(fetch)).toContain(rosterPath({ sort: "nis", order: "desc" })));
  });

  it("pages ten at a time by default and up to a hundred, and never names a class in the request", async () => {
    const fetch = open({ [rosterPath({ size: "100" })]: [list([rosterStudent()], 100)] });
    await screen.findByRole("table", { name: RosterText.STUDENTS_CAPTION });
    expect(urls(fetch)).toContain(rosterPath());

    await userEvent.click(screen.getByRole("button", { name: /Rows per page|per page/i }));
    await userEvent.click(screen.getByRole("option", { name: "100" }));

    await vi.waitFor(() => expect(urls(fetch)).toContain(rosterPath({ size: "100" })));
    expect(urls(fetch).every((url) => !url.includes("class_id"))).toBe(true);
    expect(screen.queryByLabelText(RosterText.CLASS_FILTER)).not.toBeInTheDocument();
  });

  it("says there is no student when there is none", async () => {
    open({ [rosterPath()]: [list([])] });

    expect(await screen.findByText(RosterText.EMPTY_STUDENTS_TITLE)).toBeInTheDocument();
  });

  it("says so when the class is out of reach or not there", async () => {
    open({ [rosterPath()]: [{ status: 403, body: { errors: "Access denied" } }] });

    expect(await screen.findByText(ClassText.FORBIDDEN_MESSAGE)).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });
});
