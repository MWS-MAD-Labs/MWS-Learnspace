import { MidHealthText, PeriodKind } from "#lib/constants/class-report.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { TableAlignment, type TableColumn } from "#lib/constants/ui.ts";
import type { MidHealth, MidHealthHistoryRow } from "#lib/validation/mid-report.ts";

export enum HealthRow {
  HEIGHT = "height",
  WEIGHT = "weight",
  BMI = "bmi",
  HEIGHT_CHANGE = "height_change",
  WEIGHT_CHANGE = "weight_change",
}

const ROW_LABEL: Record<HealthRow, string> = {
  [HealthRow.HEIGHT]: MidHealthText.HEIGHT,
  [HealthRow.WEIGHT]: MidHealthText.WEIGHT,
  [HealthRow.BMI]: MidHealthText.BMI,
  [HealthRow.HEIGHT_CHANGE]: MidHealthText.HEIGHT_CHANGE,
  [HealthRow.WEIGHT_CHANGE]: MidHealthText.WEIGHT_CHANGE,
};

const columnKey = (row: MidHealthHistoryRow) => `${row.semester_id}:${row.kind}`;
export const MEASURE_COLUMN = "measure";

// A column for every report of the school year ("Mid Semester 1", "Semester 1", ...), the one of this report marked.
export function healthColumns(history: readonly MidHealthHistoryRow[]): TableColumn[] {
  return [
    { key: MEASURE_COLUMN, label: MidHealthText.MEASURE },
    ...history.map((row) => ({ key: columnKey(row), label: `${row.kind === PeriodKind.MID_SEMESTER ? MidHealthText.MID_COLUMN : MidHealthText.SEMESTER_COLUMN} ${row.position}`, align: TableAlignment.RIGHT, ...(row.current ? { sublabel: MidHealthText.THIS_REPORT } : {}) })),
  ];
}

const number = (value: number) => (Math.round(value * 10) / 10).toString();
const signed = (value: number, unit: string) => `${value > 0 ? "+" : ""}${number(value)} ${unit}`;

// The change from the last report before it that kept the same measure; none for the first.
function change(history: readonly MidHealthHistoryRow[], index: number, pick: (row: MidHealthHistoryRow) => number | null, unit: string): string {
  const value = pick(history[index]!);
  if (value === null) return "-";
  for (let at = index - 1; at >= 0; at -= 1) {
    const before = pick(history[at]!);
    if (before !== null) return signed(value - before, unit);
  }
  return "-";
}

export type HealthTableRow = { key: HealthRow; label: string; cells: Record<string, string> };

// One row for each measure, one cell for each report: "-" where the report kept none.
export function healthRows(history: readonly MidHealthHistoryRow[]): HealthTableRow[] {
  const valueOf = (row: HealthRow, index: number): string => {
    const entry = history[index]!;
    switch (row) {
      case HealthRow.HEIGHT:
        return entry.height_cm === null ? "-" : `${number(entry.height_cm)} cm`;
      case HealthRow.WEIGHT:
        return entry.weight_kg === null ? "-" : `${number(entry.weight_kg)} kg`;
      case HealthRow.BMI:
        return entry.bmi === null ? "-" : number(entry.bmi);
      case HealthRow.HEIGHT_CHANGE:
        return change(history, index, (item) => item.height_cm, "cm");
      case HealthRow.WEIGHT_CHANGE:
        return change(history, index, (item) => item.weight_kg, "kg");
    }
  };
  return Object.values(HealthRow).map((row) => ({ key: row, label: ROW_LABEL[row], cells: { [MEASURE_COLUMN]: ROW_LABEL[row], ...Object.fromEntries(history.map((entry, index) => [columnKey(entry), valueOf(row, index)])) } }));
}

// The form of the health: the measures as typed, so an empty one is kept as none.
export type HealthDraft = { height: string; weight: string; health_info: string; dietary_habits: string; vaccines: { vaccine_type: string; received: boolean }[] };

export const healthDraftOf = (health: MidHealth): HealthDraft => ({
  height: health.height_cm === null ? "" : String(health.height_cm),
  weight: health.weight_kg === null ? "" : String(health.weight_kg),
  health_info: health.health_info,
  dietary_habits: health.dietary_habits,
  vaccines: health.vaccines.map((vaccine) => ({ ...vaccine })),
});

// What a typed measure is: none when empty, else a number above 0 up to the most; NaN when it is not one.
export function measureOf(value: string, max: number): number | null {
  if (value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 && parsed <= max ? parsed : Number.NaN;
}

export const measureError = (value: string, max: number): string | undefined => (Number.isNaN(measureOf(value, max)) ? `${MidHealthText.MEASURE_ERROR} ${max}` : undefined);

export const healthDraftValid = (draft: HealthDraft): boolean =>
  !measureError(draft.height, LIMITS.HEALTH_HEIGHT_CM_MAX) && !measureError(draft.weight, LIMITS.HEALTH_WEIGHT_KG_MAX) && draft.health_info.length <= LIMITS.REPORT_TEXT_MAX && draft.dietary_habits.length <= LIMITS.REPORT_TEXT_MAX;
