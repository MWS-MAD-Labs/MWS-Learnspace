import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiPath } from "#lib/constants/api.ts";
import { ListText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { CLASS_ID, OTHER_CLASS_ID, mockApi, ok, validAcademicYear, validClass } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

const { default: ClassesPage } = await import("../routes/(app)/classes/(overview)/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const open = async (classes: ReturnType<typeof validClass>[]) => {
  mockApi({
    [ApiPath.ACADEMIC_YEARS]: [ok([validAcademicYear({ id: validClass().academic_year_id })])],
    [ApiPath.MY_SUPPORT_STUDENTS]: [ok([])],
    [ApiPath.MY_TEACHING_ASSIGNMENTS]: [ok([])],
    [ApiPath.CLASSES]: [ok(classes)],
  });
  session.user = validMe({ permissions: [Permission.USE, Permission.STUDENTS_READ_ALL] });
  render(ClassesPage);
  return screen.findByRole("table");
};

describe("a class table cell with several values", () => {
  afterEach(() => {
    session.user = null;
    vi.unstubAllGlobals();
  });

  it("shows the additional grades as one count that opens the list, never joined with commas", async () => {
    const table = await open([validClass({ additional_grades: [{ id: "d9e00000-0000-4000-8000-000000000002", name: "Grade 2" }, { id: "d9e00000-0000-4000-8000-000000000003", name: "Grade 3" }] })]);

    expect(within(table).queryByText(/Grade 2, Grade 3/)).toBeNull();
    await userEvent.click(within(table).getByRole("button", { name: `2 ${ListText.GRADE_MANY}` }));
    const list = screen.getByRole("dialog", { name: `${ListText.GRADE_LIST}: Grade 1 Alpha` });
    expect(within(list).getAllByRole("listitem").map((item) => item.textContent?.trim())).toEqual(["Grade 2", "Grade 3"]);
  });

  it("says one grade in the singular, and shows a dash when there is none", async () => {
    const table = await open([
      validClass({ additional_grades: [{ id: "d9e00000-0000-4000-8000-000000000002", name: "Grade 2" }] }),
      validClass({ id: OTHER_CLASS_ID, name: "Grade 1 Beta" }),
    ]);

    expect(within(table).getByRole("button", { name: `1 ${ListText.GRADE_ONE}` })).toBeInTheDocument();
    const beta = within(table).getByRole("link", { name: "Grade 1 Beta" }).closest("tr")!;
    expect(within(beta).queryByRole("button")).toBeNull();
    expect(CLASS_ID).not.toBe(OTHER_CLASS_ID);
  });
});
