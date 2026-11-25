import { cleanup, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { iepCatalogPath, iepProgramPath, iepStudentProgramsPath } from "#lib/constants/api.ts";
import { IepPrintText, IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";
import { IepProgramStatus } from "#lib/constants/iep-program.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { SCHOOL_LETTERHEAD, SCHOOL_LOGO_PATH } from "#lib/constants/school.ts";
import { adaptationRows, scheduleLines } from "#lib/utils/iep-program-print.ts";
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

  it("writes a scheduled service as lines in the order of the document, with no line for what was not set", () => {
    const lines = scheduleLines({ name: "One on one", days: ["MONDAY", "TUESDAY", "WEDNESDAY"] as never, modification: true, accommodation: false, duration: { from: 30, to: 40, unit: "MINUTES" as never }, frequency: "TIMETABLE" as never, location: "", focus: "Reading" });
    expect(lines).toEqual([
      { label: "Days", value: "Monday to Wednesday" },
      { label: "Modification", value: "As stated in Services" },
      { label: "Duration", value: "30 to 40 minutes" },
      { label: "Frequency", value: "As in the school timetable" },
      { label: "Focus of the Session", value: "Reading" },
    ]);
  });
});

describe("/iep/students/[id]/program/print", () => {
  it("holds the nine sections one after the other with their numbers, and the signatures at the end", async () => {
    open();

    await screen.findByRole("heading", { level: 1, name: IepPrintText.TITLE.toUpperCase() });
    const headings = within(document.querySelector("article.document") as HTMLElement).getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent);
    expect(headings).toEqual(["1Student Identity", "2IEP Team", "3Performance Areas", "4Services, Modifications and Accommodations", "5Annual Goals", "6Service Schedule", "7Measuring Progress", "8Partnership and Support at Home", "9Parent Consent"]);
    const signed = Array.from(document.querySelectorAll(".sign")).map((sign) => sign.textContent);
    expect(signed).toHaveLength(2);
    expect(signed[0]).toContain(IepPrintText.PARENT);
    expect(signed[1]).toContain(IepPrintText.COORDINATOR);
  });

  it("reads the goals with their numbers, and a strategy as its title in bold with the words under it and no colon", async () => {
    open();
    await screen.findByRole("heading", { level: 1, name: IepPrintText.TITLE.toUpperCase() });

    expect(screen.getByText("Reads a page alone")).toBeInTheDocument();
    const title = screen.getByText("Read aloud");
    expect(title.tagName).toBe("STRONG");
    expect(title.nextElementSibling?.textContent).toBe("Reads aloud with the teacher");
    expect(title.parentElement?.textContent).toBe("Read aloudReads aloud with the teacher");
  });

  it("reads each scheduled service as a block of lines under its name, not a table", async () => {
    const content = completeContent();
    content.SCHEDULE.services = [{ name: "One on one", days: ["FRIDAY" as never], modification: true, accommodation: true, duration: null, frequency: null, location: "Resource room", focus: "Reading" }];
    open(iepProgram({ content }));
    await screen.findByRole("heading", { level: 1, name: IepPrintText.TITLE.toUpperCase() });

    const block = within(screen.getByRole("heading", { level: 3, name: "One on one" }).parentElement!);
    expect(block.queryByRole("table")).toBeNull();
    expect(block.getAllByRole("term").map((term) => term.textContent)).toEqual(["Days", "Modification", "Accommodation", "Location", "Focus of the Session"]);
  });

  it("reads Measuring Progress as a table with the title of each of the three on the left and its words on the right, a dash for the empty one", async () => {
    open();
    await screen.findByRole("heading", { level: 1, name: IepPrintText.TITLE.toUpperCase() });

    const table = within(screen.getByRole("rowheader", { name: IepProgramFieldText.METHODS }).closest("table")!);
    expect(table.getAllByRole("rowheader").map((cell) => cell.textContent)).toEqual([IepProgramFieldText.METHODS, IepProgramFieldText.OTHER, IepProgramFieldText.COMMUNICATION]);
    expect(table.queryAllByRole("columnheader")).toEqual([]);
    expect(table.getAllByRole("row").map((row) => within(row).getByRole("cell").textContent)).toEqual(["-", "Portfolio", "-"]);
  });

  it("reads the home items with the heading in bold", async () => {
    open();
    await screen.findByRole("heading", { level: 1, name: IepPrintText.TITLE.toUpperCase() });

    expect(screen.getByText("Focus").tagName).toBe("STRONG");
  });

  const fact = (label: string) => screen.getByRole("rowheader", { name: label }).nextElementSibling?.textContent;

  it("opens with the title and a table of facts, as the report of the week does, and nothing is said twice", async () => {
    open(iepProgram({ content: completeContent(), status: IepProgramStatus.DRAFT }));
    await screen.findByRole("heading", { level: 1, name: IepPrintText.TITLE.toUpperCase() });

    expect(fact(IepPrintText.STUDENT_NAME)).toBe("Alya Putri");
    expect(fact(IepProgramFieldText.NIS)).toBe("2600009");
    expect(fact(IepPrintText.STATUS)).toBe("Draft");
    expect(document.querySelector(".cover")).toBeNull();
    // The identity does not repeat the name and the NIS the table has.
    const identity = within(screen.getByRole("heading", { level: 2, name: /Student Identity/ }).closest("section")!);
    expect(identity.queryByText(IepProgramFieldText.NAME)).toBeNull();
    expect(identity.queryByText(IepProgramFieldText.NIS)).toBeNull();
  });

  it("says who approved it and when, for an approved one", async () => {
    open(iepProgram({ content: completeContent(), status: IepProgramStatus.APPROVED, approved_by: "koordinator@sekolah.test", approved_at: "2026-11-20T03:00:00.000Z" }));
    await screen.findByRole("heading", { level: 1, name: IepPrintText.TITLE.toUpperCase() });

    expect(fact(IepPrintText.STATUS)).toBe("Approved");
    expect(fact(IepProgramText.APPROVED_BY)).toBe("koordinator@sekolah.test on 2026-11-20");
  });

  it("has beside the sheet what it is, Print and Back, and the other semesters to move to", async () => {
    const other = { id: "99999999-9999-4999-8999-999999999999", semester: { id: "88888888-8888-4888-8888-888888888888", name: "Semester 1 2025/2026", start_date: "2025-07-01", end_date: "2025-12-19" }, status: IepProgramStatus.APPROVED, version: 1, updated_at: "2026-01-02T03:00:00.000Z" };
    const list = programList();
    session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ] });
    mockApi({ [LIST]: [ok({ ...list, items: [...list.items, other] })], [iepCatalogPath()]: [ok({ items: CATALOG })], [iepProgramPath(PROGRAM_ID)]: [ok(iepProgram({ content: completeContent() }))] });
    render(PrintPage);

    const switcher = within(await screen.findByRole("region", { name: IepPrintText.SEMESTERS }));
    expect(switcher.getAllByRole("button").length).toBe(2);
    expect(switcher.getAllByRole("button").filter((button) => button.getAttribute("aria-current") === "true")).toHaveLength(1);
    await userEvent.click(switcher.getByRole("button", { name: /Semester 1 2025\/2026/ }));
    expect(vi.mocked((await import("$app/navigation")).goto)).toHaveBeenLastCalledWith(`/iep/students/${IEP_STUDENT_ID}/program/print?program=99999999-9999-4999-8999-999999999999`);
    expect(screen.getByRole("button", { name: IepPrintText.PRINT })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: IepPrintText.BACK_PROGRAM })).toBeInTheDocument();
  });

  it("prints with the print dialog", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => undefined);
    open();
    await screen.findByRole("heading", { level: 1, name: IepPrintText.TITLE.toUpperCase() });

    await userEvent.click(screen.getByRole("button", { name: IepPrintText.PRINT }));

    expect(print).toHaveBeenCalledTimes(1);
  });

  it("carries the letterhead of the school above and its footer below, like the sheets of the reports", async () => {
    open();

    expect(await screen.findByText(SCHOOL_LETTERHEAD.NAME.toUpperCase())).toBeInTheDocument();
    expect(screen.getByRole("img", { name: SCHOOL_LETTERHEAD.NAME }).getAttribute("src")).toBe(SCHOOL_LOGO_PATH);
    expect(screen.getByText(`${SCHOOL_LETTERHEAD.NAME} | ${SCHOOL_LETTERHEAD.WEBSITE}`)).toBeInTheDocument();
    expect(screen.getByText(IepPrintText.FOOTER_STAFF)).toBeInTheDocument();
  });
});
