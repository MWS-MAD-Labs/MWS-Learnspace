import { ReportScale } from "#lib/constants/class-report.ts";
import { levelNamesOf } from "#lib/utils/scale-levels.ts";
import type { ReportSheet } from "#lib/validation/class-report.ts";

export type SheetTable = { scale: ReportScale; levels: readonly string[]; subjects: { name: string; objectives: { id: string; text: string; level: number | null }[] }[] };

// The tables of objectives of the sheet, one for each scale, the scale of the first levels first, as the school has it. A subject with no objective
// written has no row, and a scale with no subject has no table.
export function sheetTables(sheet: ReportSheet): SheetTable[] {
  return [ReportScale.EXPLORING, ReportScale.BEGINNER].flatMap((scale): SheetTable[] => {
    const entries = sheet.subjects.filter((entry) => entry.scale === scale && entry.objectives.length > 0);
    const subjects = entries.map((entry) => ({ name: entry.subject.name, objectives: entry.objectives.map((objective) => ({ id: objective.id, text: objective.text, level: entry.levels[objective.id] ?? null })) }));
    return subjects.length === 0 ? [] : [{ scale, levels: levelNamesOf(entries[0]!), subjects }];
  });
}
