import { describe, expect, it } from "bun:test";
import type { MidHealthHistoryRow } from "../model/mid-semester-report-model";
import { growthColumn, growthRows } from "../utils/mid-semester-pdf";

const row = (position: number, kind: "MID_SEMESTER" | "SEMESTER", height: number | null, weight: number | null, current = false): MidHealthHistoryRow => ({ semester_id: `s${position}`, semester_name: `Semester ${position}`, position, kind, height_cm: height, weight_kg: weight, bmi: height && weight ? Math.round((weight / (height / 100) ** 2) * 10) / 10 : null, current });

describe("the table of the health of the school year in the PDF", () => {
  it("has a column for each report and a row for each measure, the change from the last report that kept one, and - where there is none", () => {
    const history = [row(1, "MID_SEMESTER", 148, 39), row(1, "SEMESTER", null, null), row(2, "MID_SEMESTER", 150.5, 38, true), row(2, "SEMESTER", null, null)];
    expect(history.map(growthColumn)).toEqual(["Mid Semester 1", "Semester 1", "Mid Semester 2", "Semester 2"]);
    expect(growthRows(history)).toEqual([
      { label: "Height", cells: ["148 cm", "-", "150.5 cm", "-"] },
      { label: "Weight", cells: ["39 kg", "-", "38 kg", "-"] },
      { label: "BMI", cells: ["17.8", "-", "16.8", "-"] },
      { label: "Height Change", cells: ["-", "-", "+2.5 cm", "-"] },
      { label: "Weight Change", cells: ["-", "-", "-1 kg", "-"] },
    ]);
  });
});
