import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Gender } from "#lib/constants/academic.ts";
import { mtssClassPath, mtssClassesPath } from "#lib/constants/api.ts";
import { MtssText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { Route } from "#lib/constants/routes.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { CLASS_ID, OTHER_CLASS_ID, classDetail, klass, paging, student } from "./mtss-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
const goto = vi.fn();
vi.mock("$app/navigation", () => ({ goto: (...args: unknown[]) => goto(...args) }));
vi.mock("$app/state", () => ({ page: { params: { id: "7c000000-0000-4000-8000-000000000001" }, url: new URL("http://localhost/mtss") } }));

const { default: MtssPage } = await import("../routes/(app)/mtss/+page.svelte");
const { default: ClassPage } = await import("../routes/(app)/mtss/classes/[id]/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const READER = [Permission.USE, Permission.MTSS_READ];
const MANAGER = [...READER, Permission.MTSS_MANAGE];
const TODAY = "2026-11-16";

const list = <T>(items: T[], size = 10) => ok({ items, paging: paging(items.length, 1, size) });
const classesPath = mtssClassesPath({ page: "1", size: "100" });
// The order of the parameters is the order the store writes them.
// The parameters in the order the store writes them: class_id, search, gender, status, sort, order, page, size.
const PARAM_ORDER = ["class_id", "search", "gender", "status", "sort", "order", "page", "size"] as const;
type Param = (typeof PARAM_ORDER)[number];
const studentsOf = (params: Partial<Record<Param, string>> = {}) => {
  const all: Partial<Record<Param, string>> = { status: "ACTIVE", page: "1", size: "10", ...params };
  return `/api/mtss/students?${PARAM_ORDER.filter((key) => all[key] !== undefined).map((key) => `${key}=${all[key]}`).join("&")}`;
};
const teacherStudents = (classId?: string) => studentsOf(classId ? { class_id: classId } : {});
const urls = (fetch: ReturnType<typeof vi.fn>) => (fetch.mock.calls as unknown as [unknown][]).map(([url]) => String(url));
const rows = (name: string) => within(screen.getByRole("table", { name })).getAllByRole("row").slice(1);
const cellsOf = (row: HTMLElement) => within(row).getAllByRole("cell").map((cell) => cell.textContent?.trim());

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${TODAY}T03:00:00Z`));
});

afterEach(() => {
  session.user = null;
  goto.mockReset();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("/mtss for a teacher", () => {
  const open = (routes: Parameters<typeof mockApi>[0] = {}, permissions = READER) => {
    const fetch = mockApi({
      [classesPath]: [list([klass()], 100)],
      [mtssClassPath(CLASS_ID)]: [ok(classDetail())],
      [teacherStudents(CLASS_ID)]: [list([student()])],
      ...routes,
    });
    session.user = validMe({ permissions });
    render(MtssPage);
    return fetch;
  };

  it("opens on the students of the class, with the fields of the roster and no tabs", async () => {
    open();

    await screen.findByRole("table", { name: MtssText.STUDENTS_CAPTION });
    expect(within(screen.getByRole("table", { name: MtssText.STUDENTS_CAPTION })).getAllByRole("columnheader").map((head) => head.textContent?.trim())).toEqual([
      "Full Name",
      "NIS",
      "Grade",
      "Gender",
      "Status",
      "SE Teacher",
      "Duration",
    ]);
    expect(cellsOf(rows(MtssText.STUDENTS_CAPTION)[0]!)).toEqual(["Ana Putri", "2401", "Grade 3", "Female", "Active", "Sari Dewi", "-"]);
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    expect(screen.queryByRole("table", { name: MtssText.CLASSES_CAPTION })).not.toBeInTheDocument();
  });

  const teacherRows = () => within(screen.getByRole("table", { name: MtssText.TEACHERS_CAPTION })).getAllByRole("row").slice(1).map((row) => within(row).getAllByRole("cell").map((cell) => cell.textContent?.trim()));
  const manyTeachers = (count: number) =>
    Array.from({ length: count }, (_, index) => ({ person_id: `p-${index}`, name: `Teacher ${String(index).padStart(2, "0")}`, role: "SUBJECT_TEACHER" as never, subject: `Subject ${index}` }));

  it("shows the teachers of the class as a table, homeroom first, with the subject of each", async () => {
    open();

    expect(await screen.findByRole("heading", { name: "Teachers (2)" })).toBeInTheDocument();
    await screen.findByRole("table", { name: MtssText.TEACHERS_CAPTION });
    expect(within(screen.getByRole("table", { name: MtssText.TEACHERS_CAPTION })).getAllByRole("columnheader").map((head) => head.textContent?.trim())).toEqual(["Teacher", "Role", "Subject"]);
    expect(teacherRows()).toEqual([
      ["Budi Hartono", "Homeroom", "-"],
      ["Rina Wulan", "Subject Teacher", "Mathematics"],
    ]);
    expect(screen.queryByLabelText(MtssText.CLASS_FILTER)).not.toBeInTheDocument();
  });

  it("puts the homeroom teacher first even when the server sends the subject teachers first", async () => {
    const subject = { person_id: "p-s", name: "Aaron", role: "SUBJECT_TEACHER" as never, subject: "Art" };
    const home = { person_id: "p-h", name: "Zed", role: "HOMEROOM" as never, subject: null };
    const support = { person_id: "p-p", name: "Mia", role: "SUPPORTING_HOMEROOM" as never, subject: null };
    open({ [mtssClassPath(CLASS_ID)]: [ok(classDetail({ teachers: [subject, support, home] }))] });
    await screen.findByRole("table", { name: MtssText.TEACHERS_CAPTION });

    expect(teacherRows().map((row) => row[0])).toEqual(["Zed", "Mia", "Aaron"]);
  });

  it("offers neither search nor paging to a class whose teachers fit one page", async () => {
    open({ [mtssClassPath(CLASS_ID)]: [ok(classDetail({ teachers: manyTeachers(8) }))] });

    expect(await screen.findByRole("heading", { name: "Teachers (8)" })).toBeInTheDocument();
    expect(teacherRows()).toHaveLength(8);
    expect(screen.queryByPlaceholderText(MtssText.SEARCH_TEACHERS_PLACEHOLDER)).not.toBeInTheDocument();
  });

  it("pages and searches the teachers of a class with more than ten", async () => {
    open({ [mtssClassPath(CLASS_ID)]: [ok(classDetail({ teachers: manyTeachers(12) }))] });
    await screen.findByRole("heading", { name: "Teachers (12)" });
    expect(teacherRows()).toHaveLength(10);

    await userEvent.type(screen.getByPlaceholderText(MtssText.SEARCH_TEACHERS_PLACEHOLDER), "Teacher 11");

    expect(teacherRows()).toEqual([["Teacher 11", "Subject Teacher", "Subject 11"]]);
    await userEvent.clear(screen.getByPlaceholderText(MtssText.SEARCH_TEACHERS_PLACEHOLDER));
    await userEvent.type(screen.getByPlaceholderText(MtssText.SEARCH_TEACHERS_PLACEHOLDER), "nobody");
    expect(await screen.findByText(MtssText.TEACHERS_NO_MATCH)).toBeInTheDocument();
  });

  it("sorts the teachers by name when the column is clicked", async () => {
    open();
    await screen.findByRole("table", { name: MtssText.TEACHERS_CAPTION });

    await userEvent.click(screen.getByRole("button", { name: MtssText.COLUMN_TEACHER }));
    await userEvent.click(screen.getByRole("button", { name: MtssText.COLUMN_TEACHER }));

    expect(teacherRows().map((row) => row[0])).toEqual(["Rina Wulan", "Budi Hartono"]);
  });

  it("says You for the special education teacher who asked, and a count for several", async () => {
    open({
      [teacherStudents(CLASS_ID)]: [
        list([
          student({ se_teachers: [{ person_id: "p-me", name: "Me Myself", is_you: true }] }),
          student({ id: "5d000000-0000-4000-8000-000000000002", full_name: "Bima", se_teachers: [{ person_id: "p-a", name: "Ayu", is_you: false }, { person_id: "p-b", name: "Bayu", is_you: false }] }),
        ]),
      ],
    });

    await screen.findByRole("table", { name: MtssText.STUDENTS_CAPTION });
    const [first, second] = rows(MtssText.STUDENTS_CAPTION);
    expect(cellsOf(first!)[5]).toBe("You");
    expect(screen.queryByText("Me Myself")).not.toBeInTheDocument();
    expect(cellsOf(second!)[5]).toBe(`2 ${MtssText.SE_TEACHERS_MANY}`);
    await userEvent.click(within(second!).getByRole("button", { name: /2 teachers/ }));
    expect(await screen.findByText("Ayu")).toBeInTheDocument();
    expect(screen.getByText("Bayu")).toBeInTheDocument();
  });

  it("says how long a student has been in MTSS, from the day the case opened", async () => {
    open({ [teacherStudents(CLASS_ID)]: [list([student({ open_since: "2026-08-10T02:00:00.000Z" }), student({ id: "5d000000-0000-4000-8000-000000000002", full_name: "Bima", open_since: "2026-11-14T02:00:00.000Z" })])] });

    await screen.findByRole("table", { name: MtssText.STUDENTS_CAPTION });
    const [first, second] = rows(MtssText.STUDENTS_CAPTION);
    expect(cellsOf(first!)[6]).toBe("3 months");
    expect(cellsOf(second!)[6]).toBe("2 days");
    expect(screen.queryByText("Not in MTSS")).not.toBeInTheDocument();
  });

  it("lets a teacher of several classes pick one, and then shows that class and its teachers", async () => {
    const second = klass({ id: OTHER_CLASS_ID, name: "Class 3B" });
    const fetch = open({
      [classesPath]: [list([klass(), second], 100)],
      [teacherStudents()]: [list([student()])],
      [teacherStudents(OTHER_CLASS_ID)]: [list([student({ full_name: "Citra" })])],
      [mtssClassPath(OTHER_CLASS_ID)]: [ok(classDetail({ id: OTHER_CLASS_ID, name: "Class 3B", teachers: [{ person_id: "p-x", name: "Xena Pratama", role: "HOMEROOM" as never, subject: null }] }))],
    });
    await screen.findByRole("table", { name: MtssText.STUDENTS_CAPTION });
    expect(screen.queryByText("Budi Hartono")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: new RegExp(MtssText.CLASS_FILTER) }));
    await userEvent.click(screen.getByRole("option", { name: "Class 3B" }));

    expect(await screen.findByText("Citra")).toBeInTheDocument();
    expect(await screen.findByText("Xena Pratama")).toBeInTheDocument();
    expect(urls(fetch)).toContain(teacherStudents(OTHER_CLASS_ID));
  });

  it("asks the server for each filter, and starts again from the first page", async () => {
    const fetch = open({
      [studentsOf({ class_id: CLASS_ID, gender: Gender.MALE })]: [list([])],
      [studentsOf({ class_id: CLASS_ID, gender: Gender.MALE, status: "INACTIVE" })]: [list([])],
    });
    await screen.findByRole("table", { name: MtssText.STUDENTS_CAPTION });

    await userEvent.click(screen.getByRole("button", { name: new RegExp(MtssText.GENDER_FILTER) }));
    await userEvent.click(screen.getByRole("option", { name: "Male" }));
    expect(await screen.findByText(MtssText.EMPTY_STUDENTS_FILTERED)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: new RegExp(MtssText.STATUS_FILTER) }));
    await userEvent.click(screen.getByRole("option", { name: "Inactive" }));

    await vi.waitFor(() => expect(urls(fetch)).toContain(studentsOf({ class_id: CLASS_ID, gender: Gender.MALE, status: "INACTIVE" })));
  });

  it("searches when the search is sent, and again without the text when it is cleared", async () => {
    const fetch = open({ [studentsOf({ class_id: CLASS_ID, search: "ana" })]: [list([student()])] });
    await screen.findByRole("table", { name: MtssText.STUDENTS_CAPTION });
    const before = urls(fetch).length;

    await userEvent.type(screen.getByPlaceholderText(MtssText.SEARCH_STUDENTS_PLACEHOLDER), "ana");
    expect(urls(fetch)).toHaveLength(before);
    await userEvent.click(screen.getByRole("button", { name: MtssText.SEARCH_STUDENTS }));
    await vi.waitFor(() => expect(urls(fetch)).toContain(studentsOf({ class_id: CLASS_ID, search: "ana" })));
    const asked = urls(fetch).length;

    await userEvent.click(screen.getByRole("button", { name: MtssText.SEARCH_CLEAR }));

    await vi.waitFor(() => expect(urls(fetch).length).toBeGreaterThan(asked));
    expect(urls(fetch).at(-1)).toBe(teacherStudents(CLASS_ID));
  });

  it("sorts by NIS ascending, then descending, and only NIS can be sorted", async () => {
    const fetch = open({
      [studentsOf({ class_id: CLASS_ID, sort: "nis", order: "asc" })]: [list([student()])],
      [studentsOf({ class_id: CLASS_ID, sort: "nis", order: "desc" })]: [list([student()])],
    });
    await screen.findByRole("table", { name: MtssText.STUDENTS_CAPTION });
    expect(within(screen.getByRole("table", { name: MtssText.STUDENTS_CAPTION })).getAllByRole("columnheader").filter((head) => head.getAttribute("aria-sort") !== null)).toHaveLength(1);

    await userEvent.click(screen.getByRole("button", { name: MtssText.COLUMN_NIS }));
    await vi.waitFor(() => expect(urls(fetch)).toContain(studentsOf({ class_id: CLASS_ID, sort: "nis", order: "asc" })));
    await userEvent.click(screen.getByRole("button", { name: MtssText.COLUMN_NIS }));

    await vi.waitFor(() => expect(urls(fetch)).toContain(studentsOf({ class_id: CLASS_ID, sort: "nis", order: "desc" })));
  });

  it("pages ten at a time by default and up to a hundred", async () => {
    const fetch = open({ [studentsOf({ class_id: CLASS_ID, size: "100" })]: [list([student()], 100)] });
    await screen.findByRole("table", { name: MtssText.STUDENTS_CAPTION });
    expect(urls(fetch)).toContain(teacherStudents(CLASS_ID));

    await userEvent.click(screen.getByRole("button", { name: /Rows per page|per page/i }));
    await userEvent.click(screen.getByRole("option", { name: "100" }));

    await vi.waitFor(() => expect(urls(fetch)).toContain(studentsOf({ class_id: CLASS_ID, size: "100" })));
  });

  it("says there is no student when there is none", async () => {
    open({ [teacherStudents(CLASS_ID)]: [list([])] });

    expect(await screen.findByText(MtssText.EMPTY_STUDENTS_TITLE)).toBeInTheDocument();
  });
});

describe("/mtss for a manager", () => {
  const open = (routes: Parameters<typeof mockApi>[0] = {}) => {
    const fetch = mockApi({ [mtssClassesPath({ page: "1", size: "10" })]: [list([klass()])], ...routes });
    session.user = validMe({ permissions: MANAGER });
    render(MtssPage);
    return fetch;
  };

  it("opens on the classes, each a link to its students, with the count and the homeroom teacher", async () => {
    const fetch = open();

    await screen.findByRole("table", { name: MtssText.CLASSES_CAPTION });
    expect(cellsOf(rows(MtssText.CLASSES_CAPTION)[0]!)).toEqual(["Class 3A", "Grade 3", "24", "Budi Hartono"]);
    expect(screen.getByRole("link", { name: "Class 3A" })).toHaveAttribute("href", expect.stringContaining(`/mtss/classes/${CLASS_ID}`));
    expect(screen.queryByRole("table", { name: MtssText.STUDENTS_CAPTION })).not.toBeInTheDocument();
    expect(urls(fetch).some((url) => url.includes("/api/mtss/students"))).toBe(false);
  });

  it("shows several homeroom teachers as a count that opens a list", async () => {
    open({ [mtssClassesPath({ page: "1", size: "10" })]: [list([klass({ homeroom: [{ person_id: "a", name: "Ayu" }, { person_id: "b", name: "Bayu" }] })])] });

    await userEvent.click(await screen.findByRole("button", { name: /2 teachers/ }));

    expect(await screen.findByText("Bayu")).toBeInTheDocument();
  });

  it("searches the classes by name", async () => {
    const fetch = open({ [mtssClassesPath({ search: "3b", page: "1", size: "10" })]: [list([])] });
    await screen.findByRole("table", { name: MtssText.CLASSES_CAPTION });

    await userEvent.type(screen.getByPlaceholderText(MtssText.SEARCH_CLASSES_PLACEHOLDER), "3b");
    await userEvent.click(screen.getByRole("button", { name: MtssText.SEARCH_CLASSES }));

    expect(await screen.findByText(MtssText.EMPTY_CLASSES_FILTERED)).toBeInTheDocument();
    expect(urls(fetch)).toContain(mtssClassesPath({ search: "3b", page: "1", size: "10" }));
  });
});

describe("/mtss for someone who may not read MTSS", () => {
  it("goes home and asks for nothing", () => {
    const fetch = mockApi({});
    session.user = validMe({ permissions: [Permission.USE] });
    render(MtssPage);

    expect(goto).toHaveBeenCalledWith(Route.HOME, { replaceState: true });
    expect(fetch).not.toHaveBeenCalled();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });
});

describe("a class of the roster", () => {
  const open = (routes: Parameters<typeof mockApi>[0] = {}, permissions = MANAGER) => {
    const fetch = mockApi({ [mtssClassPath(CLASS_ID)]: [ok(classDetail())], [teacherStudents(CLASS_ID)]: [list([student()])], ...routes });
    session.user = validMe({ permissions });
    render(ClassPage);
    return fetch;
  };

  it("shows the class, its teachers and its students", async () => {
    open();

    expect(await screen.findByRole("heading", { level: 1, name: "Class 3A" })).toBeInTheDocument();
    expect(screen.getByText("Rina Wulan")).toBeInTheDocument();
    await screen.findByRole("table", { name: MtssText.STUDENTS_CAPTION });
    expect(cellsOf(rows(MtssText.STUDENTS_CAPTION)[0]!)[0]).toBe("Ana Putri");
    expect(screen.getByRole("link", { name: MtssText.BACK })).toHaveAttribute("href", Route.MTSS);
  });

  it("does not offer the class filter inside a class", async () => {
    open();
    await screen.findByRole("table", { name: MtssText.STUDENTS_CAPTION });

    expect(screen.queryByLabelText(MtssText.CLASS_FILTER)).not.toBeInTheDocument();
  });

  it("says when the class is not there or is not the person's", async () => {
    open({ [mtssClassPath(CLASS_ID)]: [{ status: 404, body: { errors: "Class not found" } }] });
    expect(await screen.findByText(MtssText.NOT_FOUND_MESSAGE)).toBeInTheDocument();
  });

  it("says so when the class is out of reach, without asking for its students", async () => {
    const fetch = open({ [mtssClassPath(CLASS_ID)]: [{ status: 403, body: { errors: "Access denied" } }] });

    expect(await screen.findByText(MtssText.FORBIDDEN_MESSAGE)).toBeInTheDocument();
    expect(urls(fetch).some((url) => url.includes("/api/mtss/students"))).toBe(false);
  });
});
