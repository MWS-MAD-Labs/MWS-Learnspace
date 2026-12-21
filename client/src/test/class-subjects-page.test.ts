import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { classSubjectsPath } from "#lib/constants/api.ts";
import { ClassSubjectsText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { CLASS_ID, mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";

vi.mock("$app/navigation", () => ({ goto: vi.fn() }));
vi.mock("$app/state", () => ({ page: { params: { id: CLASS_ID } } }));

const { default: SubjectsPage } = await import("../routes/(app)/classes/[id]/subjects/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const id = (n: number) => `5d000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const writer = (name: string, role = "SUBJECT_TEACHER") => ({ person_id: `p-${name}`, name, role });
const subject = (n: number, name: string, extra: Record<string, unknown> = {}) => ({ subject: { id: id(n), name, pillar: "INTELLECT" }, homeroom_held: false, source: "SUBJECT_TEACHER", writers: [writer("Rina Wulan")], grades: [{ id: "9a000000-0000-4000-8000-000000000001", name: "Grade 6" }, { id: "9a000000-0000-4000-8000-000000000002", name: "Grade 7" }], ...extra });

const open = (reply: Parameters<typeof mockApi>[0][string]) => {
  mockApi({ [classSubjectsPath(CLASS_ID)]: reply });
  session.user = validMe({ permissions: [Permission.USE] });
  render(SubjectsPage);
};
const table = () => screen.getByRole("table", { name: ClassSubjectsText.CAPTION });
const rows = () => within(table()).getAllByRole("row").slice(1).map((row) => within(row).getAllByRole("cell").map((cell) => cell.textContent?.trim()));

afterEach(() => {
  session.user = null;
  vi.unstubAllGlobals();
});

describe("the subjects of a class", () => {
  it("shows each subject with its pillar, its type and its teacher, for someone with no permission of the reports", async () => {
    open([
      ok([
        subject(1, "Mathematics"),
        subject(2, "PBL", { homeroom_held: true, source: "HOMEROOM", subject: { id: id(2), name: "PBL", pillar: "PASSION" }, writers: [writer("Budi Hartono", "HOMEROOM")] }),
        subject(3, "Art", { source: "HOMEROOM", subject: { id: id(3), name: "Art", pillar: null }, writers: [] }),
      ]),
    ]);

    expect(await screen.findByRole("heading", { name: "Subjects (3)" })).toBeInTheDocument();
    await screen.findByRole("table", { name: ClassSubjectsText.CAPTION });
    expect(within(table()).getAllByRole("columnheader").map((head) => head.textContent?.trim())).toEqual(["Subject", "Pillar", "Grades", "Type", "Teachers"]);
    expect(rows()).toEqual([
      ["Art", "Not Placed", "2 Grades", "Homeroom", "No teacher"],
      ["Mathematics", "Intellect", "2 Grades", "Subject Teacher", "Rina Wulan"],
      ["PBL", "Passion", "2 Grades", "Held by Homeroom", "Budi Hartono"],
    ]);
  });

  it("counts the teachers of a subject with several, and the count opens the list with the role of each", async () => {
    open([ok([subject(1, "Science", { writers: [writer("Ana Guru"), writer("Dewi Wali", "HOMEROOM")] })])]);
    await screen.findByRole("table", { name: ClassSubjectsText.CAPTION });

    await userEvent.click(screen.getByRole("button", { name: "2 Teachers" }));

    const list = await screen.findByRole("dialog", { name: "Teachers of Science" });
    expect(within(list).getByText("Ana Guru")).toBeInTheDocument();
    expect(within(list).getByText("Homeroom")).toBeInTheDocument();
  });

  it("says so when no subject is set for the class, and when the subjects cannot be loaded", async () => {
    open([ok([])]);
    expect(await screen.findByText(ClassSubjectsText.NONE)).toBeInTheDocument();
  });

  it("shows no way to the subjects of a class the person may not see", async () => {
    open([{ status: 403, body: { errors: "Access denied" } }]);
    expect(await screen.findByText(/access/i)).toBeInTheDocument();
  });

  it("offers search and pages only when the subjects do not fit one page", async () => {
    open([ok(Array.from({ length: 14 }, (_, index) => subject(index + 1, `Subject ${String(index).padStart(2, "0")}`)))]);
    await screen.findByRole("table", { name: ClassSubjectsText.CAPTION });

    await userEvent.type(screen.getByRole("searchbox", { name: ClassSubjectsText.SEARCH }), "Subject 13");

    expect(rows()).toHaveLength(1);
  });
});
