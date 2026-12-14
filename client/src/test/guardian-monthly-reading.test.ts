import { describe, expect, it } from "vitest";
import { ClassReportStatus, ReportScale } from "#lib/constants/class-report.ts";
import { GuardianReadingSection } from "#lib/constants/guardian.ts";
import { Gender } from "#lib/constants/academic.ts";
import { freshByChild, splitByAge } from "#lib/utils/guardian.ts";
import { activeSection, LevelTone, monthlyReading, readingSections, sectionOfHash } from "#lib/utils/guardian-monthly.ts";
import type { ReportSheet } from "#lib/validation/class-report.ts";

const O1 = "0b000000-0000-4000-8000-000000000001";
const O2 = "0b000000-0000-4000-8000-000000000002";
const O3 = "0b000000-0000-4000-8000-000000000003";
const sheet = (over: Partial<ReportSheet> = {}): ReportSheet => ({
  student: { id: "a0000000-0000-4000-8000-000000000001", full_name: "Ana Lestari", nick_name: "Ana", gender: Gender.FEMALE },
  class: { id: "c0000000-0000-4000-8000-000000000001", name: "Grade 1 Alpha" },
  month: "2026-12",
  status: ClassReportStatus.APPROVED,
  focus_general: "We explored festivals\naround the world.\n\nThe class made lanterns.",
  subjects: [
    { subject: { id: "5a000000-0000-4000-8000-000000000001", name: "Mathematics" }, scale: ReportScale.EXPLORING, focus: "", objectives: [{ id: O1, text: "Counts to 20" }, { id: O2, text: "Measures\nlengths" }], highlight: "Good with circles.", levels: { [O1]: 3, [O2]: 1 } },
    { subject: { id: "5a000000-0000-4000-8000-000000000002", name: "Art" }, scale: ReportScale.BEGINNER, focus: "", objectives: [{ id: O3, text: "Draws a face" }], highlight: "", levels: {} },
  ],
  areas_of_growth: "Reads more.",
  goals_next_month: "",
  classroom_support: "Support.",
  parental_support: "Home.",
  closing: " Well done, Ana! ",
  photos: [{ id: "b1000000-0000-4000-8000-000000000002", name: "b.jpg", is_main: false }, { id: "b1000000-0000-4000-8000-000000000001", name: "a.jpg", is_main: true }],
  ...over,
});

describe("the monthly report as a family reads it", () => {
  const point = (reading: ReturnType<typeof monthlyReading>, id: GuardianReadingSection) => reading.points.find((entry) => entry.id === id)?.paragraphs;

  it("joins the lines of a pasted focus into paragraphs", () => {
    expect(point(monthlyReading(sheet()), GuardianReadingSection.FOCUS)).toEqual(["We explored festivals around the world.", "The class made lanterns."]);
  });

  it("names each subject's focus when the month has no general focus", () => {
    const reading = monthlyReading(sheet({ focus_general: "", subjects: [{ ...sheet().subjects[0]!, focus: "Circles." }] }));
    expect(point(reading, GuardianReadingSection.FOCUS)).toEqual(["Mathematics: Circles."]);
  });

  it("has the highlights of the student, then what a subject wrote on its own", () => {
    expect(point(monthlyReading(sheet({ highlights: "Ana led\nthe song." })), GuardianReadingSection.HIGHLIGHTS)).toEqual(["Ana led the song.", "Mathematics: Good with circles."]);
    expect(point(monthlyReading(sheet()), GuardianReadingSection.HIGHLIGHTS)).toEqual(["Mathematics: Good with circles."]);
  });

  it("has each part of the narrative in order, its own title, and leaves out a part with no words", () => {
    const reading = monthlyReading(sheet({ highlights: "Ana led the song." }));
    expect(reading.points.map((entry) => entry.title)).toEqual(["Learning Focus", "Highlights", "Areas of Growth", "Classroom Support", "Parental Support", "Positive Note"]);
    expect(point(reading, GuardianReadingSection.CLOSING)).toEqual(["Well done, Ana!"]);
  });

  it("numbers the objectives of each subject and names the level reached, with its tone", () => {
    const [exploring, beginner] = monthlyReading(sheet()).scales;
    expect(exploring!.levels.map((level) => level.label)).toEqual(["1 Exploring", "2 Emerging", "3 Thriving"]);
    expect(exploring!.subjects[0]!.objectives).toEqual([
      { id: O1, number: 1, text: "Counts to 20", level: { label: "3 Thriving", tone: LevelTone.THIRD } },
      { id: O2, number: 2, text: "Measures lengths", level: { label: "1 Exploring", tone: LevelTone.FIRST } },
    ]);
    expect(beginner!.subjects[0]!.objectives[0]!.level).toBeNull();
  });

  it("puts the main photo first", () => {
    expect(monthlyReading(sheet()).photos.map((photo) => photo.name)).toEqual(["a.jpg", "b.jpg"]);
  });

  it("has a tab for every part the page has, and for the photos only where they can be shown", () => {
    const reading = monthlyReading(sheet());
    expect(readingSections(reading, true).map((section) => section.id)).toEqual([
      GuardianReadingSection.FOCUS,
      GuardianReadingSection.HIGHLIGHTS,
      GuardianReadingSection.AREAS_OF_GROWTH,
      GuardianReadingSection.CLASSROOM_SUPPORT,
      GuardianReadingSection.PARENTAL_SUPPORT,
      GuardianReadingSection.CLOSING,
      GuardianReadingSection.OBJECTIVES,
      GuardianReadingSection.PHOTOS,
    ]);
    expect(readingSections(reading, false).map((section) => section.id)).not.toContain(GuardianReadingSection.PHOTOS);
    const bare = monthlyReading(sheet({ focus_general: "", subjects: [], areas_of_growth: "", classroom_support: "", parental_support: "", closing: "", photos: [] }));
    expect(readingSections(bare, true)).toEqual([]);
  });
});

describe("the tab of the part being read", () => {
  const tops = [
    { id: GuardianReadingSection.FOCUS, top: -400 },
    { id: GuardianReadingSection.HIGHLIGHTS, top: 80 },
    { id: GuardianReadingSection.OBJECTIVES, top: 600 },
  ];

  it("is the last part whose top has passed the line, the first before any has, and the last at the end of the page", () => {
    expect(activeSection(tops, 120, false)).toBe(GuardianReadingSection.HIGHLIGHTS);
    expect(activeSection(tops.map((entry) => ({ ...entry, top: entry.top + 1000 })), 120, false)).toBe(GuardianReadingSection.FOCUS);
    expect(activeSection(tops, 120, true)).toBe(GuardianReadingSection.OBJECTIVES);
    expect(activeSection([], 120, false)).toBeNull();
  });

  it("is the part a link names, if the page has it", () => {
    const links = readingSections(monthlyReading(sheet()), true);
    expect(sectionOfHash("#learning-objectives", links)).toBe(GuardianReadingSection.OBJECTIVES);
    expect(sectionOfHash("#goals-next-month", links)).toBeNull();
    expect(sectionOfHash("", links)).toBeNull();
  });
});

describe("the new reports of each child", () => {
  it("counts what is not read, for each child and for all", () => {
    const item = (id: string, read: string | null) => ({ student: { id }, acknowledged_at: read });
    expect(freshByChild([item("a", null), item("a", null), item("b", "2026-12-01"), item("b", null)])).toEqual({ "": 3, a: 2, b: 1 });
    expect(freshByChild([])).toEqual({ "": 0 });
  });
});

describe("the reports of the last months and the ones before", () => {
  it("keeps the reports shared in the last three months on top, and the older under Earlier, each side in its order", () => {
    const at = (id: number, published_at: string) => ({ id, published_at });
    const split = splitByAge([at(1, "2026-12-01T03:00:00.000Z"), at(2, "2026-09-14T03:00:00.000Z"), at(3, "2026-09-13T03:00:00.000Z"), at(4, "2026-03-01T03:00:00.000Z")], "2026-12-14");
    expect(split.latest.map((row) => row.id)).toEqual([1, 2]);
    expect(split.earlier.map((row) => row.id)).toEqual([3, 4]);
  });
});
