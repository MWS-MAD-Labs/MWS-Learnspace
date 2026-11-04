import { describe, expect, it } from "vitest";
import {
  AttendanceStatusText,
  AttendanceText,
  ButtonLabel,
  ClassTabLabel,
  ClassText,
  NavLabel,
  NavSectionLabel,
  PaginationText,
  RecapText,
  TeacherRoleText,
} from "#lib/constants/copy.ts";

// The rule: labels of buttons, tabs, menu items, dialog titles and badges are Title Case.
const SMALL_WORDS = new Set(["a", "an", "and", "as", "at", "but", "by", "for", "in", "of", "on", "or", "the", "to"]);

const isTitleCase = (text: string) =>
  text
    .replace(/[?.!]$/, "")
    .split(" ")
    .every((word, index) => /^[A-Z0-9]/.test(word) || (index > 0 && SMALL_WORDS.has(word)));

const pick = (source: Record<string, string>, keys: string[]) => keys.map((key) => source[key]!);

const LABELS: Record<string, string[]> = {
  ButtonLabel: Object.values(ButtonLabel),
  ClassTabLabel: pick(ClassTabLabel, ["STUDENTS", "ATTENDANCE", "RECAP"]),
  NavLabel: Object.values(NavLabel),
  NavSectionLabel: Object.values(NavSectionLabel),
  TeacherRoleText: Object.values(TeacherRoleText),
  AttendanceStatusText: Object.values(AttendanceStatusText),
  PaginationText: pick(PaginationText, ["PREVIOUS", "NEXT", "PAGE_SIZE"]),
  ClassText: pick(ClassText, ["BACK"]),
  AttendanceText: pick(AttendanceText, [
    "PREVIOUS_DAY", "NEXT_DAY", "STATUS_PLACEHOLDER", "CLEAR_SELECTION", "SET_STATUS", "MARK_ALL_PRESENT", "REVIEW", "CONTINUE", "BACK", "EXCEPTIONS_TITLE", "SUBMIT", "SUBMIT_TITLE", "SUBMIT_CONFIRM",
    "RELOAD", "DISCARD_TITLE", "DISCARD_CONFIRM", "CORRECTED", "HISTORY", "CORRECT", "CORRECT_TITLE",
    "SAVE_CORRECTION", "RESTORE", "CLOSE",
  ]),
  RecapText: pick(RecapText, ["WEEK", "MONTH", "CUSTOM", "ACADEMIC_YEAR", "PREVIOUS", "NEXT", "MID_SEMESTER", "AFTER_MID_SEMESTER", "EXPORT"]),
};

describe("Title Case", () => {
  it("recognises the rule", () => {
    expect(isTitleCase("Mark Rest Present")).toBe(true);
    expect(isTitleCase("Back to Home")).toBe(true);
    expect(isTitleCase("Submit Attendance?")).toBe(true);
    expect(isTitleCase("Try again")).toBe(false);
    expect(isTitleCase("to Home")).toBe(false);
  });

  it.each(Object.entries(LABELS))("holds for every %s", (_, labels) => {
    expect(labels.length).toBeGreaterThan(0);
    for (const label of labels) expect(isTitleCase(label), `"${label}" is not Title Case`).toBe(true);
  });
});
