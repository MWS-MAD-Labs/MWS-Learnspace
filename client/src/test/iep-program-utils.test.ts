import { ReviewBlock } from "#lib/constants/class-narrative.ts";
import { describe, expect, it } from "vitest";
import { IepAdaptation, IepCatalogKind, IepProgramCommand, IepProgramSection, IepProgramStatus } from "#lib/constants/iep-program.ts";
import { SECTION_TITLE, ageLabel, amountLabel, canEditSection, canMarkDone, canReopenSection, daysLabel, catalogOptions, defaultSemester, emptyGoal, isLastRequired, linesToCopy, missingSections, needsFilling, offersDone, progressLabel, rangeError, isSectionValid, parseWhole, payloadOf, headerCommands, programBlockNote, programCommands, programWaitsFor, rateLabel, sectionFilled, sectionNumber, semesterChoices, semesterOptions, supportStated } from "#lib/utils/iep-program.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import type { IepProgramContent } from "#lib/validation/iep-program.ts";
import type { IepProgram } from "#lib/validation/iep-program.ts";
import { CATALOG, REQUIRED, catalogItem, completeContent, emptyContent, iepProgram, profile, programList, startedContent } from "./iep-program-fixtures.ts";

describe("the sections of the IEP of a semester", () => {
  it("are numbered from their order, one to nine, and each has a title", () => {
    expect(Object.values(IepProgramSection).map(sectionNumber)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(Object.values(IepProgramSection).map((section) => SECTION_TITLE[section]).every((title) => title.length > 0)).toBe(true);
  });
});

describe("the semesters a Plan IEP is opened for", () => {
  const s1 = { id: "e1000000-0000-4000-8000-000000000001", name: "Semester 1", start_date: "2026-07-01", end_date: "2026-12-19" };
  const s2 = { id: "e2000000-0000-4000-8000-000000000002", name: "Semester 2", start_date: "2027-01-04", end_date: "2027-06-18" };
  const written = { ...programList().items[0]!, semester: s1, status: IepProgramStatus.APPROVED };
  const choices = semesterChoices(programList({ items: [written], startable: [s2] }));

  it("are those that have one and those it can be started for, oldest first, each with its state and dates", () => {
    expect(semesterOptions(choices)).toEqual([
      { value: s1.id, label: "Semester 1", detail: "Approved · 2026-07-01 to 2026-12-19" },
      { value: s2.id, label: "Semester 2", detail: "Not Started · 2027-01-04 to 2027-06-18" },
    ]);
  });

  it("opens the one that holds today, else the last that has a Plan IEP, else the first to start", () => {
    expect(defaultSemester(choices, "2026-11-23")?.id).toBe(s1.id);
    expect(defaultSemester(choices, "2027-01-04")?.id).toBe(s2.id);
    expect(defaultSemester(choices, "2026-12-25")?.id).toBe(s1.id);
    expect(defaultSemester(semesterChoices(programList({ items: [], startable: [s2] })), "2026-12-25")?.id).toBe(s2.id);
    expect(defaultSemester([], "2026-12-25")).toBeNull();
  });
});

describe("what an IEP needs to be sent", () => {
  const program = (content = completeContent()) => iepProgram({ content });

  it("is every section but the team and the consent, and a short term goal under every long term goal", () => {
    expect(missingSections(program())).toEqual([]);
    expect(missingSections(program(emptyContent()))).toEqual([IepProgramSection.IDENTITY, IepProgramSection.PERFORMANCE, IepProgramSection.SERVICES, IepProgramSection.GOALS, IepProgramSection.SCHEDULE, IepProgramSection.MEASURES, IepProgramSection.HOME]);
    const noShort = completeContent();
    noShort.GOALS.goals[0]!.short_goals = [];
    expect(missingSections(program(noShort))).toEqual([IepProgramSection.GOALS]);
    const second = completeContent();
    second.GOALS.goals.push({ ...second.GOALS.goals[0]!, id: "e3c30000-0000-4000-8000-000000000009", short_goals: [] });
    expect(missingSections(program(second))).toEqual([IepProgramSection.GOALS]);
  });

  it("marks an empty section on the card only for someone who may write the draft", () => {
    expect(needsFilling(iepProgram({ content: emptyContent() }), IepProgramSection.HOME)).toBe(true);
    expect(needsFilling(iepProgram({ content: emptyContent() }), IepProgramSection.CONSENT)).toBe(false);
    expect(needsFilling(iepProgram({ content: completeContent() }), IepProgramSection.HOME)).toBe(false);
    expect(needsFilling(iepProgram({ content: emptyContent(), can_write: false }), IepProgramSection.HOME)).toBe(false);
    expect(needsFilling(iepProgram({ content: emptyContent(), status: IepProgramStatus.IN_REVIEW }), IepProgramSection.HOME)).toBe(false);
  });

  it("names each section that is empty, one at a time, and leaves the consent and the team out", () => {
    const cleared: [IepProgramSection, () => IepProgramContent][] = [
      [IepProgramSection.IDENTITY, () => ({ ...completeContent(), IDENTITY: emptyContent().IDENTITY })],
      [IepProgramSection.PERFORMANCE, () => ({ ...completeContent(), PERFORMANCE: emptyContent().PERFORMANCE })],
      [IepProgramSection.SERVICES, () => ({ ...completeContent(), SERVICES: emptyContent().SERVICES })],
      [IepProgramSection.SCHEDULE, () => ({ ...completeContent(), SCHEDULE: emptyContent().SCHEDULE })],
      [IepProgramSection.MEASURES, () => ({ ...completeContent(), MEASURES: emptyContent().MEASURES })],
      [IepProgramSection.HOME, () => ({ ...completeContent(), HOME: emptyContent().HOME })],
    ];
    for (const [section, content] of cleared) expect([section, missingSections(program(content()))]).toEqual([section, [section]]);
    expect(missingSections(program({ ...completeContent(), CONSENT: emptyContent().CONSENT }))).toEqual([]);
  });
});

describe("what a person can do with the IEP", () => {
  it("offers the SE teacher to pull back what waits, and to send again only once every section is still done", () => {
    const names = (program: IepProgram) => programCommands(program).map((offer) => offer.command);
    const waiting = { status: IepProgramStatus.IN_REVIEW, can_write: false, can_pull_back: true };
    expect(names(iepProgram(waiting))).toEqual([IepProgramCommand.PULL_BACK]);
    expect(headerCommands(iepProgram({ ...waiting, can_manage: true })).map((offer) => offer.command)).toEqual([IepProgramCommand.PULL_BACK]);
    expect(names(iepProgram({ ...waiting, can_manage: true }))).toEqual([IepProgramCommand.APPROVE, IepProgramCommand.REQUEST_REVISION, IepProgramCommand.PULL_BACK]);
    expect(names(iepProgram({ done_sections: REQUIRED }))).toEqual([IepProgramCommand.SUBMIT]);
    expect(names(iepProgram({ done_sections: REQUIRED.slice(1) }))).toEqual([]);
    expect(names(iepProgram({ status: IepProgramStatus.APPROVED, can_write: false, done_sections: REQUIRED }))).toEqual([]);
  });

  it("leaves the SE teacher no command in the header, since the last section marked Done sends the draft, and lets the coordinator approve or send back what waits and reopen what was approved", () => {
    expect(programCommands(iepProgram())).toEqual([]);
    expect(programCommands(iepProgram({ status: IepProgramStatus.IN_REVIEW, can_write: false, can_manage: true })).map((offer) => [offer.command, offer.needsReason])).toEqual([
      [IepProgramCommand.APPROVE, false],
      [IepProgramCommand.REQUEST_REVISION, false],
    ]);
    expect(programCommands(iepProgram({ status: IepProgramStatus.APPROVED, can_write: false, can_manage: true })).map((offer) => [offer.command, offer.needsReason])).toEqual([[IepProgramCommand.REOPEN, true]]);
  });

  it("gives the two decisions to whoever holds the phase, and to no other coordinator or reviewer", () => {
    const person = (id: number, name: string, approved = false) => ({ id: `6c000000-0000-4000-8000-00000000000${id}`, name, approved });
    const phases = [{ position: 0, name: "Editor Review", reviewers: [person(1, "Rahma", true), person(2, "Tio")] }, { position: 1, name: "Principal Sign-off", reviewers: [person(3, "Bima")] }];
    const waiting = (over: Partial<IepProgram> = {}) => iepProgram({ status: IepProgramStatus.IN_REVIEW, can_write: false, review: { phases, phase: 0, blocked: null }, ...over });

    // The coordinator who already approved, or reviews in another phase.
    expect(programCommands(waiting({ can_manage: true, can_review: false }))).toEqual([]);
    // The principal at the sign-off, without managing the IEP.
    expect(programCommands(waiting({ can_review: true, review: { phases, phase: 1, blocked: null } })).map((offer) => offer.command)).toEqual([IepProgramCommand.APPROVE, IepProgramCommand.REQUEST_REVISION]);

    expect(programWaitsFor(waiting())).toBe("Waiting for Editor Review (1 of 2 approved)");
    expect(programWaitsFor(waiting({ review: { phases, phase: 1, blocked: null } }))).toBe("Waiting for Principal Sign-off");
    expect([programWaitsFor(iepProgram()), programBlockNote(waiting())]).toEqual([null, null]);
    expect(programBlockNote(waiting({ review: { phases, phase: 1, blocked: ReviewBlock.NO_SIGN_OFF } }))).toMatch(/^Nobody is set to sign off the Plan IEP yet/);
  });

  it("offers Done on a required section still open, on only once it is filled, and tells the last one apart", () => {
    const filled = iepProgram({ content: completeContent() });
    expect(offersDone(iepProgram(), IepProgramSection.IDENTITY)).toBe(true);
    expect(canMarkDone(iepProgram(), IepProgramSection.IDENTITY)).toBe(false);
    expect(canMarkDone(filled, IepProgramSection.IDENTITY)).toBe(true);
    expect([IepProgramSection.TEAM, IepProgramSection.CONSENT].map((key) => offersDone(filled, key))).toEqual([false, false]);
    expect(offersDone(iepProgram({ can_write: false }), IepProgramSection.IDENTITY)).toBe(false);

    const sixDone = iepProgram({ content: completeContent(), done_sections: REQUIRED.filter((key) => key !== IepProgramSection.HOME) });
    expect(isLastRequired(sixDone, IepProgramSection.HOME)).toBe(true);
    expect(isLastRequired(filled, IepProgramSection.HOME)).toBe(false);
    expect(progressLabel(sixDone)).toBe("6 of 7 Required Sections Done");
    // A done section is read only until it is reopened.
    expect(canEditSection(sixDone, IepProgramSection.IDENTITY)).toBe(false);
    expect(canReopenSection(sixDone, IepProgramSection.IDENTITY)).toBe(true);
    expect(canReopenSection(sixDone, IepProgramSection.HOME)).toBe(false);
  });

  it("gives a reader nothing, and nothing to the coordinator while it is a draft", () => {
    expect(programCommands(iepProgram({ can_write: false }))).toEqual([]);
    expect(programCommands(iepProgram({ can_write: false, done_sections: REQUIRED }))).toEqual([]);
    expect(programCommands(iepProgram({ can_write: false, can_manage: true }))).toEqual([]);
    expect(programCommands(iepProgram({ status: IepProgramStatus.IN_REVIEW, can_write: false }))).toEqual([]);
    expect(programCommands(iepProgram({ status: IepProgramStatus.APPROVED, can_write: false }))).toEqual([]);
  });

  it("edits the sections in the draft, and the consent once the IEP has left it", () => {
    const draft = iepProgram();
    expect(canEditSection(draft, IepProgramSection.GOALS)).toBe(true);
    expect(canEditSection(draft, IepProgramSection.CONSENT)).toBe(false);
    // The team is read from Central: no one writes it.
    expect(canEditSection(draft, IepProgramSection.TEAM)).toBe(false);
    expect(canEditSection(iepProgram({ can_manage: true, can_record_consent: true }), IepProgramSection.TEAM)).toBe(false);
    const sent = iepProgram({ status: IepProgramStatus.IN_REVIEW, can_write: false, can_record_consent: true });
    expect(canEditSection(sent, IepProgramSection.GOALS)).toBe(false);
    expect(canEditSection(sent, IepProgramSection.CONSENT)).toBe(true);
  });
});

describe("the sections that hold something", () => {
  const filled = (program: ReturnType<typeof iepProgram>) => Object.values(IepProgramSection).filter((section) => sectionFilled(section, program));
  const named = profile({ team: profile().team.map((member) => ({ ...member, name: member.name ?? "Hana Nuzula" })) });

  it("are told from the empty ones for the index, and the team is filled once every role has someone in Central", () => {
    expect(filled(iepProgram())).toEqual([]);
    expect(filled(iepProgram({ content: startedContent() }))).toEqual([IepProgramSection.IDENTITY, IepProgramSection.GOALS]);
    expect(filled(iepProgram({ profile: named }))).toEqual([IepProgramSection.TEAM]);
    const content = emptyContent();
    content.SERVICES.accommodations.environment = ["Quiet room"];
    content.MEASURES.other = "Journal";
    content.CONSENT.decision = "AGREE" as never;
    expect(filled(iepProgram({ content }))).toEqual([IepProgramSection.SERVICES, IepProgramSection.MEASURES, IepProgramSection.CONSENT]);
  });

  it("writes an age as years and months", () => {
    expect(ageLabel({ years: 14, months: 8 })).toBe("14 years 8 months");
  });
});

describe("how long and how often, in words", () => {
  it("writes a duration as a number or a range with its unit, singular for one", () => {
    expect(amountLabel({ from: 10, to: 30, unit: "MINUTES" as never })).toBe("10 to 30 minutes");
    expect(amountLabel({ from: 1, to: null, unit: "HOURS" as never })).toBe("1 hour");
    expect(amountLabel({ from: 2, to: null, unit: "DAYS" as never })).toBe("2 days");
    expect(amountLabel(null)).toBe("");
  });

  it("writes a frequency as times per period, and per a number of periods", () => {
    expect(rateLabel({ times_from: 2, times_to: 3, every: 1, per: "WEEK" as never })).toBe("2 to 3 times per week");
    expect(rateLabel({ times_from: 1, times_to: null, every: 2, per: "WEEK" as never })).toBe("1 time per 2 weeks");
    expect(rateLabel({ times_from: 5, times_to: null, every: 1, per: "DAY" as never })).toBe("5 times per day");
    expect(rateLabel(null)).toBe("");
  });

  it("reads a whole number from what was typed, and nothing else", () => {
    expect([parseWhole("12"), parseWhole(" 3 "), parseWhole(""), parseWhole("0"), parseWhole("1.5"), parseWhole("abc")]).toEqual([12, 3, null, null, null, null]);
  });

  it("checks a duration and a frequency the way the server does, the second number not below the first", () => {
    const services = (duration: unknown, frequency: unknown) => ({ subjects: [], non_academic: { duration, frequency, location: "", items: [] }, accommodations: { instructional: [], environment: [], assessment: [] } });

    expect(isSectionValid(IepProgramSection.SERVICES, services({ from: 10, to: 30, unit: "MINUTES" }, { times_from: 2, times_to: 3, every: 1, per: "WEEK" }) as never)).toBe(true);
    expect(isSectionValid(IepProgramSection.SERVICES, services({ from: 30, to: 10, unit: "MINUTES" }, null) as never)).toBe(false);
    expect(isSectionValid(IepProgramSection.SERVICES, services(null, { times_from: 3, times_to: 2, every: 1, per: "WEEK" }) as never)).toBe(false);
    expect(isSectionValid(IepProgramSection.SERVICES, services(null, null) as never)).toBe(true);
  });
});

describe("the second number of a range", () => {
  it("is refused only when it is less than the first", () => {
    expect(rangeError(30, 20)).toBe("Cannot be less than the first number");
    expect(rangeError(30, 30)).toBeUndefined();
    expect(rangeError(30, 40)).toBeUndefined();
    expect(rangeError(30, null)).toBeUndefined();
    expect(rangeError(undefined, 5)).toBeUndefined();
  });
});

describe("the days of a service in words", () => {
  const days = (...names: string[]) => names as never;

  it("says every day for one, to for three or more in a row, and the days one after the other for the rest", () => {
    expect(daysLabel(days())).toBe("");
    expect(daysLabel(days("FRIDAY"))).toBe("Every Friday");
    expect(daysLabel(days("MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"))).toBe("Monday to Friday");
    expect(daysLabel(days("TUESDAY", "WEDNESDAY", "THURSDAY"))).toBe("Tuesday to Thursday");
    expect(daysLabel(days("MONDAY", "TUESDAY"))).toBe("Monday, Tuesday");
    expect(daysLabel(days("MONDAY", "WEDNESDAY"))).toBe("Monday, Wednesday");
    expect(daysLabel(days("MONDAY", "TUESDAY", "THURSDAY"))).toBe("Monday, Tuesday, Thursday");
  });

  it("goes by the order of the week, not the order the days were pressed", () => {
    expect(daysLabel(days("FRIDAY", "MONDAY", "WEDNESDAY", "THURSDAY", "TUESDAY"))).toBe("Monday to Friday");
  });

  it("writes a duration and a frequency that are the timetable's in words", () => {
    expect(amountLabel("TIMETABLE" as never)).toBe("As in the school timetable");
    expect(rateLabel("TIMETABLE" as never)).toBe("As in the school timetable");
  });
});

describe("what a scheduled service points at in Services", () => {
  const stated = emptyContent().SERVICES;
  stated.subjects = [
    { subject_id: null, subject: "Math", adaptation: IepAdaptation.MODIFICATION },
    { subject_id: null, subject: "Science", adaptation: IepAdaptation.ACCOMMODATION },
    { subject_id: null, subject: "Music", adaptation: IepAdaptation.OPTION },
    { subject_id: null, subject: "Art", adaptation: null },
  ];
  stated.non_academic.items = [{ item: "Resting", adaptation: IepAdaptation.ACCOMMODATION }];
  stated.accommodations.assessment = ["More time"];
  const read = (kind: IepAdaptation.MODIFICATION | IepAdaptation.ACCOMMODATION) => supportStated(stated, kind).flatMap((group) => group.items.map((item) => item.label));

  it("is what is marked with it, and for an accommodation its lists too; an option and an unmarked row are neither", () => {
    expect(read(IepAdaptation.MODIFICATION)).toEqual(["Math"]);
    expect(read(IepAdaptation.ACCOMMODATION)).toEqual(["Science", "Resting", "More time"]);
  });
});

describe("the lines copied from one list to another", () => {
  it("are those it does not have yet, as many as still fit", () => {
    expect(linesToCopy(["Planner", "Chunking"], ["planner "])).toEqual(["Chunking"]);
    const almost = Array.from({ length: LIMITS.IEP_PROGRAM_ITEMS_MAX - 1 }, (_, index) => `Line ${index}`);
    expect(linesToCopy(["Planner", "Chunking"], almost)).toEqual(["Planner"]);
    expect(linesToCopy(["Planner"], [...almost, "Last"])).toEqual([]);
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
    blank.GOALS.goals.push(emptyGoal());
    expect(isSectionValid(IepProgramSection.GOALS, blank.GOALS)).toBe(false);
    expect(isSectionValid(IepProgramSection.HOME, { items: [{ title: "Focus", text: "Practise" }] })).toBe(true);
    expect(isSectionValid(IepProgramSection.HOME, { items: [{ title: "Focus", text: "x".repeat(4001) }] })).toBe(false);
    for (const title of ["", "  "]) expect(isSectionValid(IepProgramSection.HOME, { items: [{ title, text: "Practise" }] })).toBe(false);
  });
});
