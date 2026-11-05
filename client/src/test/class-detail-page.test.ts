import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Gender } from "#lib/constants/academic.ts";
import { ApiPath, classStudentsPath } from "#lib/constants/api.ts";
import { ButtonLabel, ClassText, GenderText, ListText, PaginationText, StudentColumnLabel } from "#lib/constants/copy.ts";
import { CLASS_ID, mockApi, ok, validClass, validStudent } from "./academic-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));
vi.mock("$app/state", () => ({ page: { params: { id: CLASS_ID } } }));

const { default: ClassDetailPage } = await import("../routes/(app)/classes/[id]/+page.svelte");

const STUDENTS_PATH = classStudentsPath(CLASS_ID);
const studentId = (n: number) => `5d2c0000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const students = [
  validStudent({ id: studentId(1), full_name: "Alya Putri", nick_name: "Alya", support_teachers: [{ name: "Rina" }, { name: "Sari" }] }),
  validStudent({ id: studentId(2), full_name: "Budi Santoso", nick_name: "Budi", nis: null, gender: Gender.MALE, email: "budi@millennia21.id" }),
];

const bodyRows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);
const cellTexts = (row: HTMLElement) => within(row).getAllByRole("cell").map((cell) => cell.textContent?.trim().replace(/\s+/g, " "));
const names = () => bodyRows().map((row) => within(row).getAllByRole("cell")[1]!.querySelector(".name")!.textContent);

function renderWith(list = students) {
  mockApi({ [ApiPath.CLASSES]: [ok([validClass()])], [STUDENTS_PATH]: [ok(list)] });
  return render(ClassDetailPage);
}

describe("/classes/[id]", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows the class and every column of its students", async () => {
    renderWith();

    await screen.findByRole("table");
    expect(screen.queryByText("2 students")).toBeNull();
    expect(within(screen.getByRole("table")).getAllByRole("columnheader").map((header) => header.textContent?.trim())).toEqual([
      StudentColumnLabel.NUMBER,
      StudentColumnLabel.STUDENT,
      StudentColumnLabel.NICK_NAME,
      StudentColumnLabel.NIS,
      StudentColumnLabel.GRADE,
      StudentColumnLabel.GENDER,
      StudentColumnLabel.EMAIL,
      StudentColumnLabel.SE_TEACHER,
    ]);
    expect(bodyRows().map(cellTexts)).toEqual([
      ["1", "Alya Putri", "Alya", "2400123", "Grade 1", GenderText.FEMALE, "alya@millennia21.id", `2 ${ListText.TEACHER_MANY}`],
      ["2", "Budi Santoso", "Budi", ClassText.EMPTY_VALUE, "Grade 1", GenderText.MALE, "budi@millennia21.id", ClassText.NOT_ASSIGNED],
    ]);
  });

  it("opens the support teachers of a student with several, and shows the name of a student with one", async () => {
    renderWith();

    await userEvent.click(await screen.findByRole("button", { name: `2 ${ListText.TEACHER_MANY}` }));

    const list = screen.getByRole("dialog", { name: `${ListText.TEACHER_LIST}: Alya Putri` });
    expect(within(list).getAllByRole("listitem").map((item) => item.textContent?.trim())).toEqual(["Rina", "Sari"]);
  });

  it("filters by name or NIS, ignoring case", async () => {
    renderWith();
    const search = await screen.findByRole("searchbox", { name: ClassText.SEARCH_LABEL });

    await userEvent.type(search, "BUDI");
    expect(names()).toEqual(["Budi Santoso"]);

    await userEvent.click(screen.getByRole("button", { name: ClassText.CLEAR_STUDENT_SEARCH }));
    expect(search).toHaveFocus();
    expect(names()).toEqual(["Alya Putri", "Budi Santoso"]);

    await userEvent.type(search, "2400123");
    expect(names()).toEqual(["Alya Putri"]);

    await userEvent.clear(search);
    await userEvent.type(search, "zzz");
    expect(screen.getByText(ClassText.NO_MATCH)).toBeInTheDocument();
  });

  it("sorts by a column and flips on a second click", async () => {
    renderWith();
    const header = await screen.findByRole("columnheader", { name: new RegExp(StudentColumnLabel.STUDENT) });
    expect(header).toHaveAttribute("aria-sort", "ascending");

    await userEvent.click(within(header).getByRole("button"));

    expect(header).toHaveAttribute("aria-sort", "descending");
    expect(names()).toEqual(["Budi Santoso", "Alya Putri"]);
  });

  it("pages through a long class and numbers rows across pages", async () => {
    const many = Array.from({ length: 30 }, (_, index) =>
      validStudent({ id: studentId(index + 1), full_name: `Student ${String(index + 1).padStart(2, "0")}`, nick_name: `S${index + 1}` }),
    );
    renderWith(many);

    expect(await screen.findByText(`1-10 ${PaginationText.OF} 30`)).toBeInTheDocument();
    expect(bodyRows()).toHaveLength(10);

    await userEvent.click(screen.getByRole("button", { name: PaginationText.NEXT }));

    expect(screen.getByText(`11-20 ${PaginationText.OF} 30`)).toBeInTheDocument();
    expect(cellTexts(bodyRows()[0]!)[0]).toBe("11");
    expect(screen.getByRole("button", { name: PaginationText.NEXT })).not.toBeDisabled();
  });

  it("shows an empty state for a class without students", async () => {
    renderWith([]);
    expect(await screen.findByText(ClassText.NO_STUDENTS)).toBeInTheDocument();
    expect(screen.queryByRole("searchbox")).toBeNull();
  });

  it("tells a teacher of another class they have no access", async () => {
    mockApi({ [ApiPath.CLASSES]: [ok([validClass()])], [STUDENTS_PATH]: [{ status: 403 }] });
    render(ClassDetailPage);

    expect(await screen.findByText(ClassText.FORBIDDEN_MESSAGE)).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("shows not found when the server says so", async () => {
    mockApi({ [STUDENTS_PATH]: [{ status: 404 }] });
    render(ClassDetailPage);
    expect(await screen.findByText(ClassText.NOT_FOUND_MESSAGE)).toBeInTheDocument();
  });

  it("shows the failure state and tries again", async () => {
    mockApi({ [ApiPath.CLASSES]: [ok([validClass()])], [STUDENTS_PATH]: [{ status: 503 }, ok(students)] });
    render(ClassDetailPage);

    await userEvent.click(await screen.findByRole("button", { name: ButtonLabel.TRY_AGAIN }));

    expect(await screen.findByRole("table")).toBeInTheDocument();
  });
});
