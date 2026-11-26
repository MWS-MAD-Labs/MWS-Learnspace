import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { IepProgramStatus } from "#lib/constants/iep-program.ts";
import Panel from "#lib/components/iep-program/ProgramSemesterPanel.svelte";

const items = [
  { id: "a", semester: { name: "Semester 2", start_date: "2027-01-04", end_date: "2027-06-19" }, status: IepProgramStatus.DRAFT },
  { id: "b", semester: { name: "Semester 1", start_date: "2026-07-01", end_date: "2026-12-19" }, status: IepProgramStatus.APPROVED },
];

describe("the semesters beside the IEP", () => {
  it("lists each semester with where its IEP stands, marks the one looked at, and opens another", async () => {
    const onselect = vi.fn();
    render(Panel, { items, selected: "b", onselect });

    const list = screen.getAllByRole("button");
    expect(list.map((button) => button.textContent?.replace(/\s+/g, " ").trim())).toEqual(["Semester 2 Draft", "Semester 1 Approved"]);
    expect(screen.getByRole("button", { name: /Semester 1/ })).toHaveAttribute("aria-current", "true");
    await userEvent.click(screen.getByRole("button", { name: /Semester 2/ }));
    expect(onselect).toHaveBeenCalledWith("a");
  });
});
