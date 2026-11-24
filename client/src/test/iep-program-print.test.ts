import { cleanup, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { iepCatalogPath, iepProgramPath, iepStudentProgramsPath } from "#lib/constants/api.ts";
import { IepPrintText, IepProgramFieldText } from "#lib/constants/copy.ts";
import { IepProgramStatus } from "#lib/constants/iep-program.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { adaptationRows, scheduleRows } from "#lib/utils/iep-program-print.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { IEP_STUDENT_ID } from "./iep-fixtures.ts";
import { CATALOG, PROGRAM_ID, completeContent, iepProgram, programList } from "./iep-program-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn(), afterNavigate: () => undefined }));
vi.mock("$app/state", () => ({ page: { params: { id: "5d2c0000-0000-4000-8000-000000000001" }, url: new URL("http://app.test/iep/students/x/program/print") } }));

const { default: PrintPage } = await import("../routes/(app)/iep/students/[id]/program/print/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const LIST = iepStudentProgramsPath(IEP_STUDENT_ID);
const open = (program = iepProgram({ content: completeContent() })) => {
  session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ] });
  mockApi({ [LIST]: [ok(programList())], [iepCatalogPath()]: [ok({ items: CATALOG })], [iepProgramPath(PROGRAM_ID)]: [ok(program)] });
  render(PrintPage);
};

beforeEach(() => vi.useRealTimers());
afterEach(() => {
  session.user = null;
  cleanup();
});

describe("the IEP of the semester laid out for paper", () => {
  it("puts a mark in the column of each choice, and none where nothing was chosen", () => {
    expect(adaptationRows([{ name: "Matematika", adaptation: "ACCOMMODATION" as never }, { name: "Science", adaptation: null }])).toEqual([
      { name: "Matematika", modification: false, accommodation: true, option: false },
      { name: "Science", modification: false, accommodation: false, option: false },
    ]);
  });

  it("writes the cells of a scheduled service, an empty cell for what was not set", () => {
    const [row] = scheduleRows([{ name: "One on one", days: ["MONDAY", "TUESDAY", "WEDNESDAY"] as never, modification: true, accommodation: false, duration: { from: 30, to: 40, unit: "MINUTES" as never }, frequency: null, location: "", focus: "Reading" }]);
    expect(row).toEqual({ name: "One on one", days: "Monday to Wednesday", modification: true, accommodation: false, duration: "30 to 40 minutes", frequency: "", location: "", focus: "Reading" });
  });
});

describe("/iep/students/[id]/program/print", () => {
  it("holds the nine sections one after the other with their numbers, and the signatures at the end", async () => {
    open();

    await screen.findByRole("heading", { level: 1, name: "Alya Putri" });
    const headings = screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent);
    expect(headings).toEqual(["1Student Identity", "2IEP Team", "3Performance Areas", "4Services, Modifications and Accommodations", "5Annual Goals", "6Service Schedule", "7Measuring Progress", "8Partnership and Support at Home", "9Parent Consent"]);
    const signed = Array.from(document.querySelectorAll(".sign")).map((sign) => sign.textContent);
    expect(signed).toHaveLength(2);
    expect(signed[0]).toContain(IepPrintText.PARENT);
    expect(signed[1]).toContain(IepPrintText.COORDINATOR);
  });

  it("reads the goals with their numbers and strategies, the schedule as a table, and the home items with the heading in bold", async () => {
    open();
    await screen.findByRole("heading", { level: 1, name: "Alya Putri" });

    expect(screen.getByText("Reads a page alone")).toBeInTheDocument();
    expect(screen.getByText("Read aloud").tagName).toBe("STRONG");
    const schedule = within(screen.getByRole("columnheader", { name: IepProgramFieldText.SERVICE }).closest("table")!);
    expect(schedule.getByRole("rowheader", { name: /One on one/ })).toBeInTheDocument();
    expect(screen.getByText("Focus").tagName).toBe("STRONG");
  });

  it("says in the head of the document that it is a draft, and does not for an approved one", async () => {
    open(iepProgram({ content: completeContent(), status: IepProgramStatus.DRAFT }));
    await screen.findByRole("heading", { level: 1, name: "Alya Putri" });
    expect(document.querySelector(".status")?.textContent).toBe("Draft");
    cleanup();

    open(iepProgram({ content: completeContent(), status: IepProgramStatus.APPROVED, approved_by: "koordinator@sekolah.test", approved_at: "2026-11-20T03:00:00.000Z" }));
    await screen.findByRole("heading", { level: 1, name: "Alya Putri" });
    expect(document.querySelector(".status")?.textContent).toBe("Approved");
    expect(document.querySelector(".meta")?.textContent).toContain("koordinator@sekolah.test on 2026-11-20");
  });

  it("prints with the print dialog", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => undefined);
    open();
    await screen.findByRole("heading", { level: 1, name: "Alya Putri" });

    await userEvent.click(screen.getByRole("button", { name: IepPrintText.PRINT }));

    expect(print).toHaveBeenCalledTimes(1);
  });
});
