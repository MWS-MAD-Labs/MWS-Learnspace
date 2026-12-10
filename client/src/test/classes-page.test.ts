import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TeacherRole } from "#lib/constants/academic.ts";
import { ApiPath } from "#lib/constants/api.ts";
import { ButtonLabel, ClassTableText, ClassText, DutyHint, ListText, TeacherRoleText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { classAttendanceRoute, classRoute } from "#lib/constants/routes.ts";
import { CLASS_ID, OTHER_CLASS_ID, mockApi, ok, validAcademicYear, validAssignment, validClass, validSupportedStudent } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

const { default: ClassesPage } = await import("../routes/(app)/classes/(overview)/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

function renderAs(permissions: string[]) {
  session.user = validMe({ permissions });
  return render(ClassesPage);
}

const withYears = (routes: Parameters<typeof mockApi>[0]) => ({
  [ApiPath.ACADEMIC_YEARS]: [ok([validAcademicYear({ id: validClass().academic_year_id })])],
  ...routes,
});

describe("/classes", () => {
  afterEach(() => {
    session.user = null;
    vi.unstubAllGlobals();
  });

  it("shows the loader while loading", () => {
    mockApi(withYears({}));
    renderAs([Permission.USE]);
    expect(screen.getByRole("status")).toHaveTextContent(ClassText.LOADING);
  });

  it("shows my classes with their roles and subjects, and no list of all classes", async () => {
    const fetch = mockApi(withYears({
      [ApiPath.MY_SUPPORT_STUDENTS]: [ok([])],
      [ApiPath.MY_TEACHING_ASSIGNMENTS]: [ok([validAssignment({ role: TeacherRole.HOMEROOM, subject: null }), validAssignment()])],
    }));
    renderAs([Permission.USE]);

    const table = await screen.findByRole("table", { name: ClassText.MY_CLASSES });
    expect(within(table).getByRole("link", { name: "Grade 1 Alpha" })).toHaveAttribute("href", classRoute(CLASS_ID));
    expect(within(table).getByRole("button", { name: `2 ${ListText.ASSIGNMENT_MANY}` })).toBeInTheDocument();
    expect(within(table).queryByText(TeacherRoleText.HOMEROOM)).toBeNull();
    await userEvent.click(within(table).getByRole("button", { name: `2 ${ListText.ASSIGNMENT_MANY}` }));
    const list = screen.getByRole("dialog", { name: `${ListText.ASSIGNMENT_LIST}: Grade 1 Alpha` });
    expect(within(list).getByText(TeacherRoleText.HOMEROOM)).toBeInTheDocument();
    expect(within(list).getByText(DutyHint.HOMEROOM)).toBeInTheDocument();
    expect(within(list).getByText("Mathematics")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: ClassText.ALL_CLASSES })).toBeNull();
    expect(fetch.mock.calls.some(([input]) => String(input).endsWith(ApiPath.CLASSES))).toBe(false);
  });

  it("shows one neutral message, and no empty sections, for someone with nothing to see", async () => {
    mockApi(withYears({ [ApiPath.MY_SUPPORT_STUDENTS]: [ok([])], [ApiPath.MY_TEACHING_ASSIGNMENTS]: [ok([])] }));
    renderAs([Permission.USE]);

    expect(await screen.findByText(ClassText.NOTHING_TO_SHOW)).toBeInTheDocument();
    for (const name of [ClassText.MY_CLASSES, ClassText.MY_STUDENTS, ClassText.ALL_CLASSES]) {
      expect(screen.queryByRole("heading", { name })).toBeNull();
    }
  });

  it.each([
    ["read-all", [Permission.USE, Permission.STUDENTS_READ_ALL]],
    ["attendance read", [Permission.USE, Permission.ATTENDANCE_READ]],
    ["attendance manage", [Permission.USE, Permission.ATTENDANCE_READ, Permission.ATTENDANCE_MANAGE]],
    ["MTSS manage", [Permission.USE, Permission.MTSS_READ, Permission.MTSS_MANAGE]],
  ])("shows only All Classes to someone with %s who teaches no class", async (_, permissions) => {
    mockApi(withYears({
      [ApiPath.MY_SUPPORT_STUDENTS]: [ok([])],
      [ApiPath.MY_TEACHING_ASSIGNMENTS]: [ok([])],
      [ApiPath.CLASSES]: [ok([validClass()])],
    }));
    renderAs(permissions);

    expect(await screen.findByRole("table", { name: ClassText.ALL_CLASSES })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: ClassText.ALL_CLASSES })).toBeNull();
    expect(screen.queryByRole("heading", { name: ClassText.MY_CLASSES })).toBeNull();
    expect(screen.queryByText(ClassText.NOTHING_TO_SHOW)).toBeNull();
  });

  it("tells how many students each class has and who its homeroom teachers are, with a count for several", async () => {
    mockApi(withYears({
      [ApiPath.MY_SUPPORT_STUDENTS]: [ok([])],
      [ApiPath.MY_TEACHING_ASSIGNMENTS]: [ok([])],
      [ApiPath.CLASSES]: [
        ok([
          validClass({ student_count: 24, homeroom: [{ person_id: "p-1", name: "Budi Hartono" }] }),
          validClass({ id: OTHER_CLASS_ID, name: "Grade 1 Beta", student_count: 18, homeroom: [{ person_id: "p-2", name: "Ayu" }, { person_id: "p-3", name: "Bayu" }] }),
          validClass({ id: "7c000000-0000-4000-8000-000000000003", name: "Grade 1 Gamma", student_count: 0, homeroom: [] }),
        ]),
      ],
    }));
    renderAs([Permission.USE, Permission.STUDENTS_READ_ALL]);

    const table = await screen.findByRole("table", { name: ClassText.ALL_CLASSES });
    const cells = (name: string) => within(within(table).getByRole("link", { name }).closest("tr") as HTMLElement).getAllByRole("cell").map((cell) => cell.textContent?.trim());
    expect(cells("Grade 1 Alpha")).toEqual(expect.arrayContaining(["24", "Budi Hartono"]));
    expect(cells("Grade 1 Beta")).toEqual(expect.arrayContaining(["18"]));
    expect(cells("Grade 1 Beta").find((text) => text?.startsWith("Ayu"))?.replace(/\s+/g, " ")).toBe("Ayu +1");
    expect(cells("Grade 1 Gamma").slice(-2)).toEqual([ClassText.EMPTY_VALUE, "0"]);
  });

  it("shows My Classes before All Classes to a teacher who may also see every class", async () => {
    mockApi(withYears({
      [ApiPath.MY_SUPPORT_STUDENTS]: [ok([])],
      [ApiPath.MY_TEACHING_ASSIGNMENTS]: [ok([validAssignment()])],
      [ApiPath.CLASSES]: [ok([validClass(), validClass({ id: OTHER_CLASS_ID, name: "Grade 1 Beta" })])],
    }));
    renderAs([Permission.USE, Permission.STUDENTS_READ_ALL]);

    const mine = await screen.findByRole("heading", { name: ClassText.MY_CLASSES });
    const all = screen.getByRole("heading", { name: ClassText.ALL_CLASSES });
    expect(mine.compareDocumentPosition(all) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("lists all classes in a searchable table for read-all", async () => {
    mockApi(withYears({
      [ApiPath.MY_SUPPORT_STUDENTS]: [ok([])],
      [ApiPath.MY_TEACHING_ASSIGNMENTS]: [ok([])],
      [ApiPath.CLASSES]: [ok([validClass(), validClass({ id: OTHER_CLASS_ID, name: "Loose", unit: null })])],
    }));
    renderAs([Permission.USE, Permission.STUDENTS_READ_ALL]);

    const table = await screen.findByRole("table", { name: ClassText.ALL_CLASSES });
    expect(within(table).getByText("Elementary")).toBeInTheDocument();
    expect(within(table).getByText(ClassText.NO_UNIT)).toBeInTheDocument();
    expect(within(table).getByRole("link", { name: "Loose" })).toHaveAttribute("href", classRoute(OTHER_CLASS_ID));
    expect(within(table).queryByRole("button", { name: /Class Actions/ })).toBeNull();
  });

  it("filters All Classes by grade and unit", async () => {
    mockApi(withYears({
      [ApiPath.MY_SUPPORT_STUDENTS]: [ok([])],
      [ApiPath.MY_TEACHING_ASSIGNMENTS]: [ok([])],
      [ApiPath.CLASSES]: [
        ok([
          validClass(),
          validClass({ id: OTHER_CLASS_ID, name: "Grade 7 Beta", grade: { id: "d9e00000-0000-4000-8000-000000000007", name: "Grade 7" }, unit: { id: "b2c40000-0000-4000-8000-000000000007", name: "Secondary" } }),
        ]),
      ],
    }));
    renderAs([Permission.USE, Permission.STUDENTS_READ_ALL]);
    await screen.findByRole("table", { name: ClassText.ALL_CLASSES });

    await userEvent.click(screen.getByRole("button", { name: `${ClassTableText.GRADE} ${ClassTableText.ALL_GRADES}` }));
    await userEvent.click(screen.getByRole("option", { name: "Grade 7" }));

    const table = screen.getByRole("table", { name: ClassText.ALL_CLASSES });
    expect(within(table).getByRole("link", { name: "Grade 7 Beta" })).toBeInTheDocument();
    expect(within(table).queryByRole("link", { name: "Grade 1 Alpha" })).toBeNull();
  });

  it("shows the failure state and tries again", async () => {
    mockApi(withYears({ [ApiPath.MY_SUPPORT_STUDENTS]: [ok([])], [ApiPath.MY_TEACHING_ASSIGNMENTS]: [{ status: 503 }, ok([validAssignment()])] }));
    renderAs([Permission.USE]);

    await userEvent.click(await screen.findByRole("button", { name: ButtonLabel.TRY_AGAIN }));

    expect(await screen.findByRole("link", { name: /Grade 1 Alpha/ })).toBeInTheDocument();
  });

  it("hides My students for someone who supports nobody", async () => {
    mockApi(withYears({ [ApiPath.MY_SUPPORT_STUDENTS]: [ok([])], [ApiPath.MY_TEACHING_ASSIGNMENTS]: [ok([validAssignment()])] }));
    renderAs([Permission.USE]);

    await screen.findByRole("link", { name: /Grade 1 Alpha/ });
    expect(screen.queryByRole("heading", { name: ClassText.MY_STUDENTS })).toBeNull();
  });

  it("lists the students a special education teacher supports, with their class", async () => {
    mockApi(withYears({
      [ApiPath.MY_SUPPORT_STUDENTS]: [ok([validSupportedStudent(), validSupportedStudent({ id: "5d2c0000-0000-4000-8000-000000000008", full_name: "Adi", class: null })])],
      [ApiPath.MY_TEACHING_ASSIGNMENTS]: [ok([])],
    }));
    renderAs([Permission.USE]);

    const section = (await screen.findByRole("heading", { name: ClassText.MY_STUDENTS })).closest("section")!;
    expect(screen.queryByRole("heading", { name: ClassText.MY_CLASSES })).toBeNull();
    expect(screen.queryByText(ClassText.NOTHING_TO_SHOW)).toBeNull();
    const rows = within(within(section).getByRole("table")).getAllByRole("row").slice(1);
    expect(rows.map((row) => within(row).getAllByRole("cell")[1]!.textContent)).toEqual([expect.stringContaining("Adi"), expect.stringContaining("Raka Pratama")]);
    expect(within(section).getByRole("link", { name: "Grade 1 Alpha" })).toHaveAttribute("href", classAttendanceRoute(CLASS_ID));
    expect(within(section).getByText(ClassText.NO_CLASS)).toBeInTheDocument();
  });

  it("shows the failure state when My students cannot load", async () => {
    mockApi(withYears({ [ApiPath.MY_SUPPORT_STUDENTS]: [{ status: 503 }], [ApiPath.MY_TEACHING_ASSIGNMENTS]: [ok([])] }));
    renderAs([Permission.USE]);
    expect(await screen.findByRole("button", { name: ButtonLabel.TRY_AGAIN })).toBeInTheDocument();
  });
});
