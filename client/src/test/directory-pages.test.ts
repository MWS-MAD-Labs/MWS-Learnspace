import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { ApiPath, DirectoryQuery, directoryStudentsPath, directoryTeachersPath } from "#lib/constants/api.ts";
import { DirectoryText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { PageSize } from "#lib/constants/ui.ts";
import { mockApi, ok, validClass } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";

const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto }));
vi.mock("$app/state", () => ({ page: { url: new URL("http://app.test/directory") } }));

const { default: Layout } = await import("../routes/(app)/directory/+layout.svelte");
const { default: StudentsPage } = await import("../routes/(app)/directory/+page.svelte");
const { default: TeachersPage } = await import("../routes/(app)/directory/teachers/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const STUDENTS = directoryStudentsPath({ [DirectoryQuery.PAGE]: "1", [DirectoryQuery.SIZE]: PageSize.SMALL });
const TEACHERS = directoryTeachersPath({ [DirectoryQuery.PAGE]: "1", [DirectoryQuery.SIZE]: PageSize.SMALL });
const paging = (total: number) => ({ page: 1, size: 10, total, total_pages: 1 });

afterEach(() => { session.user = null; goto.mockClear(); vi.unstubAllGlobals(); });

it("redirects a user without directory.read", async () => {
  session.user = validMe({ permissions: [Permission.USE] });
  render(Layout, { children: (() => "") as never });
  await vi.waitFor(() => expect(goto).toHaveBeenCalledWith("/", { replaceState: true }));
});

it("lists students and searches with server-side pagination", async () => {
  const fetch = mockApi({
    [STUDENTS]: [ok({ items: [{ id: "5d2c0000-0000-4000-8000-000000000001", full_name: "Alya", nick_name: "Al", nis: "2401", grade: { id: "5d2c0000-0000-4000-8000-000000000002", name: "Grade 1" }, class: { id: "5d2c0000-0000-4000-8000-000000000003", name: "Grade 1A" }, unit: { id: "5d2c0000-0000-4000-8000-000000000004", name: "Primary" } }], paging: paging(1) })],
    [directoryStudentsPath({ [DirectoryQuery.SEARCH]: "Budi", [DirectoryQuery.PAGE]: "1", [DirectoryQuery.SIZE]: PageSize.SMALL })]: [ok({ items: [], paging: paging(0) })],
  });
  session.user = validMe({ permissions: [Permission.USE, Permission.DIRECTORY_READ] });
  render(StudentsPage);
  expect(await screen.findByRole("table", { name: DirectoryText.STUDENT_CAPTION })).toBeInTheDocument();
  await userEvent.type(screen.getByRole("searchbox", { name: DirectoryText.SEARCH_STUDENTS }), "Budi");
  await userEvent.click(screen.getByRole("button", { name: DirectoryText.SEARCH_STUDENTS }));
  await screen.findByText(DirectoryText.EMPTY_STUDENTS);
  expect(fetch.mock.calls.some(([input]) => String(input).includes("search=Budi"))).toBe(true);
  // The search stays in the bar when nothing matches.
  expect(screen.getByRole("searchbox", { name: DirectoryText.SEARCH_STUDENTS })).toBeInTheDocument();
});

it("filters by a unit taken from the classes, and says how many it found", async () => {
  const UNIT = "5d2c0000-0000-4000-8000-000000000004";
  const fetch = mockApi({
    [ApiPath.CLASSES]: [ok([validClass({ unit: { id: UNIT, name: "Primary" } })])],
    [STUDENTS]: [ok({ items: [], paging: paging(58) })],
    [directoryStudentsPath({ [DirectoryQuery.UNIT]: UNIT, [DirectoryQuery.PAGE]: "1", [DirectoryQuery.SIZE]: PageSize.SMALL })]: [ok({ items: [], paging: paging(12) })],
  });
  session.user = validMe({ permissions: [Permission.USE, Permission.DIRECTORY_READ] });
  render(StudentsPage);
  expect(await screen.findByText("58 students")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: `${DirectoryText.UNIT} ${DirectoryText.ALL_UNITS}` }));
  await userEvent.click(await screen.findByRole("option", { name: "Primary" }));
  expect(await screen.findByText("12 students")).toBeInTheDocument();
  expect(fetch.mock.calls.some(([input]) => String(input).includes(`unit_id=${UNIT}`))).toBe(true);
});

it("lists teachers with counts that open their assignments and units", async () => {
  mockApi({ [TEACHERS]: [ok({ items: [{ person_id: "person-1", name: "Guru SE", email: "guru@school.test", units: [{ id: "5d2c0000-0000-4000-8000-000000000004", name: "Primary" }], assignments: [{ class_name: "Grade 1A", role: "HOMEROOM", subject: null }, { class_name: "Grade 2A", role: "SUBJECT_TEACHER", subject: "English" }], supported_students: 2, waiting: 1, in_progress: 0, overdue: 1, completed: 3 }], paging: paging(1) })] });
  session.user = validMe({ permissions: [Permission.USE, Permission.DIRECTORY_READ] });
  render(TeachersPage);
  const table = await screen.findByRole("table", { name: DirectoryText.TEACHER_CAPTION });
  expect(within(table).getByText("Guru SE")).toBeInTheDocument();
  expect(within(table).queryByRole("columnheader", { name: "Overdue" })).toBeNull();
  await userEvent.click(within(table).getByRole("button", { name: "2" }));
  expect(within(screen.getByRole("dialog", { name: `${DirectoryText.ASSIGNMENT_LIST}: Guru SE` })).getAllByRole("listitem")).toHaveLength(2);
});
