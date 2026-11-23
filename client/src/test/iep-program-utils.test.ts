import { describe, expect, it } from "vitest";
import { IepCatalogKind, IepProgramCommand, IepProgramSection, IepProgramStatus } from "#lib/constants/iep-program.ts";
import { SECTION_TITLE, ageLabel, canEditSection, catalogOptions, currentSemesterId, emptyGoal, isProgramComplete, isSectionValid, payloadOf, programCommands, sectionFilled, sectionNumber } from "#lib/utils/iep-program.ts";
import type { AcademicYear } from "#lib/validation/academic.ts";
import { CATALOG, catalogItem, completeContent, emptyContent, iepProgram } from "./iep-program-fixtures.ts";

const semester = (id: string, start: string, end: string) => ({ id, name: id, position: 1, start_date: start, end_date: end, half_end_date: null });
const year = (...semesters: ReturnType<typeof semester>[]): AcademicYear => ({ id: "a1b10000-0000-4000-8000-000000000001", name: "2026/2027", start_date: "2026-07-01", end_date: null, is_active: true, semesters });

describe("the sections of the IEP of a semester", () => {
  it("are numbered from their order, one to nine, and each has a title", () => {
    expect(Object.values(IepProgramSection).map(sectionNumber)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(Object.values(IepProgramSection).map((section) => SECTION_TITLE[section]).every((title) => title.length > 0)).toBe(true);
  });
});

describe("the semester an IEP is started for", () => {
  const s1 = semester("e1000000-0000-4000-8000-000000000001", "2026-07-01", "2026-12-19");
  const s2 = semester("e2000000-0000-4000-8000-000000000002", "2027-01-04", "2027-06-18");

  it("is the one that holds today, else the next that begins, else the last that ended", () => {
    expect(currentSemesterId([year(s1, s2)], "2026-11-23")).toBe(s1.id);
    expect(currentSemesterId([year(s1, s2)], "2026-12-25")).toBe(s2.id);
    expect(currentSemesterId([year(s1, s2)], "2027-08-01")).toBe(s2.id);
    expect(currentSemesterId([year()], "2026-11-23")).toBeNull();
  });
});

describe("what an IEP needs to be sent", () => {
  it("is the reason for the IEP and a long term goal with a short term goal", () => {
    expect(isProgramComplete(emptyContent())).toBe(false);
    expect(isProgramComplete(completeContent())).toBe(true);
    const noShort = completeContent();
    noShort.GOALS.goals[0]!.short_goals = [];
    expect(isProgramComplete(noShort)).toBe(false);
  });
});

describe("what a person can do with the IEP", () => {
  it("lets the SE teacher send a draft, and the coordinator approve or send back what waits and reopen what was approved", () => {
    expect(programCommands(iepProgram()).map((offer) => offer.command)).toEqual([IepProgramCommand.SUBMIT]);
    expect(programCommands(iepProgram({ status: IepProgramStatus.IN_REVIEW, can_write: false, can_manage: true })).map((offer) => [offer.command, offer.needsReason])).toEqual([
      [IepProgramCommand.APPROVE, false],
      [IepProgramCommand.RETURN, true],
    ]);
    expect(programCommands(iepProgram({ status: IepProgramStatus.APPROVED, can_write: false, can_manage: true })).map((offer) => [offer.command, offer.needsReason])).toEqual([[IepProgramCommand.REOPEN, true]]);
  });

  it("gives a reader nothing, and nothing to the coordinator while it is a draft", () => {
    expect(programCommands(iepProgram({ can_write: false }))).toEqual([]);
    expect(programCommands(iepProgram({ can_write: false, can_manage: true }))).toEqual([]);
    expect(programCommands(iepProgram({ status: IepProgramStatus.IN_REVIEW, can_write: false }))).toEqual([]);
    expect(programCommands(iepProgram({ status: IepProgramStatus.APPROVED, can_write: false }))).toEqual([]);
  });

  it("edits the sections in the draft, and the consent once the IEP has left it", () => {
    const draft = iepProgram();
    expect(canEditSection(draft, IepProgramSection.GOALS)).toBe(true);
    expect(canEditSection(draft, IepProgramSection.CONSENT)).toBe(false);
    const sent = iepProgram({ status: IepProgramStatus.IN_REVIEW, can_write: false, can_record_consent: true });
    expect(canEditSection(sent, IepProgramSection.GOALS)).toBe(false);
    expect(canEditSection(sent, IepProgramSection.CONSENT)).toBe(true);
  });
});

describe("the sections that hold something", () => {
  it("are told from the empty ones for the index", () => {
    const sections = Object.values(IepProgramSection);
    expect(sections.filter((section) => sectionFilled(section, emptyContent()))).toEqual([]);
    expect(sections.filter((section) => sectionFilled(section, completeContent()))).toEqual([IepProgramSection.IDENTITY, IepProgramSection.GOALS]);
    const content = emptyContent();
    content.SERVICES.accommodations.environment = ["Quiet room"];
    content.MEASURES.other = "Journal";
    content.CONSENT.decision = "AGREE" as never;
    expect(sections.filter((section) => sectionFilled(section, content))).toEqual([IepProgramSection.SERVICES, IepProgramSection.MEASURES, IepProgramSection.CONSENT]);
  });

  it("writes an age as years and months", () => {
    expect(ageLabel({ years: 14, months: 8 })).toBe("14 years 8 months");
  });
});

describe("a list the IEP chooses from", () => {
  it("offers the items that are on, and keeps a label the IEP holds that was taken off, marked", () => {
    const items = [...CATALOG, catalogItem(IepCatalogKind.PERFORMANCE_AREA, "Area Lama", { is_active: false })].filter((item) => item.kind === IepCatalogKind.PERFORMANCE_AREA);

    const options = catalogOptions(items, ["Area Lama", "area membaca"]);

    expect(options.map((option) => [option.label, option.retired])).toEqual([["Area Membaca", false], ["Area Kognitif", false], ["Area Lama", true]]);
  });
});

describe("what is sent for a section", () => {
  it("leaves out the numbers the server counts, and checks the section the way the server does", () => {
    const content = completeContent();
    const payload = payloadOf(IepProgramSection.GOALS, content.GOALS) as { goals: Record<string, unknown>[] };

    expect(payload.goals[0]).not.toHaveProperty("number");
    expect(isSectionValid(IepProgramSection.GOALS, content.GOALS)).toBe(true);
    const blank = completeContent();
    blank.GOALS.goals.push(emptyGoal("Area Membaca"));
    expect(isSectionValid(IepProgramSection.GOALS, blank.GOALS)).toBe(false);
    expect(isSectionValid(IepProgramSection.HOME, { points: ["Practise"] })).toBe(true);
    expect(isSectionValid(IepProgramSection.HOME, { points: ["x".repeat(4001)] })).toBe(false);
  });
});
