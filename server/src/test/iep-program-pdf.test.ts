import { describe, expect, it } from "bun:test";
import { IepProgramSection, IepTeamRole } from "../constants/iep-program";
import type { IepProgramResponse } from "../model/iep-program-model";
import { emptySections, numberGoals } from "../model/iep-program-model";
import { iepProgramDocument, iepProgramFileName, renderIepProgramPdf } from "../utils/iep-program-pdf";

const sections = emptySections();
const program: IepProgramResponse = {
  id: "p1",
  student: { id: "s1", nis: "2600011", full_name: "Kirana Kusuma", class_id: null },
  class_subjects: [],
  semester: { id: "m1", name: "Semester 1", start_date: "2026-07-01", end_date: "2026-12-19" },
  status: "APPROVED",
  version: 3,
  can_write: false,
  can_manage: false,
  can_review: false,
  review: { phases: [], phase: null, blocked: null },
  can_record_consent: false,
  can_pull_back: false,
  done_sections: [],
  required_sections: [],
  revision_requested: false,
  notes: [],
  profile: { gender: "FEMALE", grade: "Grade 7", unit: "Junior High", parents: [{ name: "Ayah Kirana", relationship: "FATHER" }], birth_date: "2014-03-12", age: { years: 12, months: 8 }, address: "Jl. Merpati", phone: "0812", team: [{ role: IepTeamRole.PARENT, name: "Ayah Kirana", relationship: "FATHER" }] },
  content: {
    ...sections,
    [IepProgramSection.GOALS]: numberGoals({
      goals: [{ id: "g1", area: "Area Membaca", statement: "Reads a text alone", short_goals: [{ id: "sg1", statement: "Reads a page alone", strategies: [{ title: "Read aloud", description: "Every day" }] }] }],
      learning: [],
    } as never),
    [IepProgramSection.SERVICES]: { ...sections.SERVICES, subjects: [{ subject_id: null, subject: "English", adaptation: "MODIFICATION" }], non_academic: { duration: { from: 10, to: 30, unit: "MINUTES" }, frequency: null, location: "Room 2", items: [] } },
  } as IepProgramResponse["content"],
  submitted_at: null,
  approved_at: "2026-07-02T00:00:00.000Z",
  approved_by: "koordinator-se@dev.local",
  created_by: "x",
  created_at: "2026-07-01T00:00:00.000Z",
  updated_at: "2026-07-01T00:00:00.000Z",
};

describe("the PDF of the IEP of a semester", () => {
  it("has the band of the school, the numbered parts each as a table, and a drawn tick for a choice", () => {
    const document = iepProgramDocument(program);
    const text = JSON.stringify(document);

    for (const word of ["MILLENNIA WORLD SCHOOL", "Individualized Education Program", "1. Student Identity", "5. Annual Goals", "Long Term Goal 1", "Reads a text alone", "Read aloud", "10 to 30 minutes", "Ayah Kirana (Father)"]) expect(text).toContain(word);
    // The goal above was stored with an area, which is no part of a goal any more.
    expect(text).not.toContain("Area Membaca");
    expect(text).toContain('"type":"polyline"');
    expect(text).not.toContain('"text":"X"');
    expect(document.background).toBeTypeOf("function");
  });

  it("names Academic, Non-academic and Accommodations, with every kind of accommodation that has words", async () => {
    const services = program.content.SERVICES;
    const written = { ...program, content: { ...program.content, SERVICES: { ...services, non_academic: { ...services.non_academic, items: [{ item: "Resting", adaptation: null }] }, accommodations: { instructional: ["Chunking"], environment: ["Quiet corner"], assessment: [] } } } } as IepProgramResponse;
    const text = JSON.stringify(iepProgramDocument(written));

    for (const word of ["A. Academic", "B. Non-academic", "Resting", '"Accommodations"', '"Instructional"', "Chunking", '"Environment"', "Quiet corner"]) expect(text).toContain(word);
    expect(text).not.toContain('"Assessment"');
    expect(new TextDecoder().decode((await renderIepProgramPdf(written)).slice(0, 5))).toBe("%PDF-");
  });

  it("has the learning expectations after the goals once there are words for them", async () => {
    const learning = [{ expectation: "Works more and more alone", strategies: ["Short written instructions"], assessments: [] }];
    const written = { ...program, content: { ...program.content, GOALS: { ...program.content.GOALS, learning } } } as IepProgramResponse;
    const text = JSON.stringify(iepProgramDocument(written));

    for (const word of ["Learning Expectations", "Learning Strategies", "Assessment Methods", "Works more and more alone", "Short written instructions"]) expect(text).toContain(word);
    expect(JSON.stringify(iepProgramDocument(program))).not.toContain("Learning Expectations");
    expect(new TextDecoder().decode((await renderIepProgramPdf(written)).slice(0, 5))).toBe("%PDF-");
  });

  it("moves a heading with nothing but its own title after it to the next page", () => {
    const breaks = iepProgramDocument(program).pageBreakBefore as unknown as (node: { headlineLevel?: number }, queries: { getFollowingNodesOnPage: () => unknown[] }) => boolean;
    const after = (count: number) => ({ getFollowingNodesOnPage: () => Array.from({ length: count }) });

    expect([breaks({ headlineLevel: 1 }, after(1)), breaks({ headlineLevel: 1 }, after(2)), breaks({}, after(0))]).toEqual([true, false, false]);
  });

  it("has the other evidence in the row of the evaluation methods", () => {
    const measures = (methods: string[], other: string) => JSON.stringify(iepProgramDocument({ ...program, content: { ...program.content, MEASURES: { methods, other, communication: [] } } }));

    expect(measures(["Portfolio"], "Reading journal")).toMatch(/Evaluation Methods.*Portfolio.*Other Evidence.*Reading journal/);
    expect(measures(["Portfolio"], "")).not.toContain("Other Evidence");
  });

  it("writes a file with the name of the student and the semester, and a real PDF", async () => {
    expect(iepProgramFileName(program)).toBe("Kirana Kusuma - IEP Semester 1.pdf");
    const bytes = await renderIepProgramPdf(program);

    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
  });
});
