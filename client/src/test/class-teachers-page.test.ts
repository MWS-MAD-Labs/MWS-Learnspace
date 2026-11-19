import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TeacherRole } from "#lib/constants/academic.ts";
import { classTeachersPath } from "#lib/constants/api.ts";
import { ClassText, RosterText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { CLASS_ID, mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { classTeacher } from "./roster-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));
vi.mock("$app/state", () => ({ page: { params: { id: CLASS_ID } } }));

const { default: TeachersPage } = await import("../routes/(app)/classes/[id]/teachers/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const open = (reply: Parameters<typeof mockApi>[0][string]) => {
  mockApi({ [classTeachersPath(CLASS_ID)]: reply });
  session.user = validMe({ permissions: [Permission.USE] });
  render(TeachersPage);
};
const heads = () => within(screen.getByRole("table", { name: RosterText.TEACHERS_CAPTION })).getAllByRole("columnheader").map((head) => head.textContent?.trim());
const rows = () =>
  within(screen.getByRole("table", { name: RosterText.TEACHERS_CAPTION }))
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getAllByRole("cell").map((cell) => cell.textContent?.trim()));
const many = (count: number) =>
  Array.from({ length: count }, (_, index) => classTeacher({ person_id: `p-${index}`, name: `Teacher ${String(index).padStart(2, "0")}`, role: TeacherRole.SUBJECT_TEACHER, subject: `Subject ${index}` }));

afterEach(() => {
  session.user = null;
  vi.unstubAllGlobals();
});

describe("the teachers of a class", () => {
  it("shows them as a table, homeroom first, with the subject of each", async () => {
    open([ok([classTeacher({ person_id: "p-math", name: "Rina Wulan", role: TeacherRole.SUBJECT_TEACHER, subject: "Mathematics" }), classTeacher()])]);

    expect(await screen.findByRole("heading", { name: "Teachers (2)" })).toBeInTheDocument();
    await screen.findByRole("table", { name: RosterText.TEACHERS_CAPTION });
    expect(heads()).toEqual(["Teacher", "Role", "Subject"]);
    expect(rows()).toEqual([
      ["Budi Hartono", "Homeroom", "-"],
      ["Rina Wulan", "Subject Teacher", "Mathematics"],
    ]);
  });

  it("puts the homeroom teacher first even when the server sends the subject teachers first", async () => {
    open([
      ok([
        classTeacher({ person_id: "p-s", name: "Aaron", role: TeacherRole.SUBJECT_TEACHER, subject: "Art" }),
        classTeacher({ person_id: "p-p", name: "Mia", role: TeacherRole.SUPPORTING_HOMEROOM }),
        classTeacher({ person_id: "p-h", name: "Zed" }),
      ]),
    ]);
    await screen.findByRole("table", { name: RosterText.TEACHERS_CAPTION });

    expect(rows().map((row) => row[0])).toEqual(["Zed", "Mia", "Aaron"]);
  });

  it("offers neither search nor paging to a class whose teachers fit one page", async () => {
    open([ok(many(8))]);

    expect(await screen.findByRole("heading", { name: "Teachers (8)" })).toBeInTheDocument();
    expect(rows()).toHaveLength(8);
    expect(screen.queryByPlaceholderText(RosterText.SEARCH_TEACHERS_PLACEHOLDER)).not.toBeInTheDocument();
  });

  it("pages and searches a class with more than ten", async () => {
    open([ok(many(12))]);
    await screen.findByRole("heading", { name: "Teachers (12)" });
    expect(rows()).toHaveLength(10);

    await userEvent.type(screen.getByPlaceholderText(RosterText.SEARCH_TEACHERS_PLACEHOLDER), "Teacher 11");

    expect(rows()).toEqual([["Teacher 11", "Subject Teacher", "Subject 11"]]);
    await userEvent.clear(screen.getByPlaceholderText(RosterText.SEARCH_TEACHERS_PLACEHOLDER));
    await userEvent.type(screen.getByPlaceholderText(RosterText.SEARCH_TEACHERS_PLACEHOLDER), "nobody");
    expect(await screen.findByText(RosterText.TEACHERS_NO_MATCH)).toBeInTheDocument();
  });

  it("sorts by name when the column is clicked", async () => {
    open([ok([classTeacher(), classTeacher({ person_id: "p-math", name: "Rina Wulan", role: TeacherRole.SUBJECT_TEACHER, subject: "Mathematics" })])]);
    await screen.findByRole("table", { name: RosterText.TEACHERS_CAPTION });

    await userEvent.click(screen.getByRole("button", { name: RosterText.COLUMN_TEACHER }));
    await userEvent.click(screen.getByRole("button", { name: RosterText.COLUMN_TEACHER }));

    expect(rows().map((row) => row[0])).toEqual(["Rina Wulan", "Budi Hartono"]);
  });

  it("says when no teacher is registered", async () => {
    open([ok([])]);

    expect(await screen.findByText(RosterText.TEACHERS_NONE)).toBeInTheDocument();
  });

  it("says so when the class is out of reach or not there", async () => {
    open([{ status: 403, body: { errors: "Access denied" } }]);
    expect(await screen.findByText(ClassText.FORBIDDEN_MESSAGE)).toBeInTheDocument();
  });
});
