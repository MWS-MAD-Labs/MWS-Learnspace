import { IepAdaptation } from "#lib/constants/iep-program.ts";
import { IepPrintText, IepProgramFieldText } from "#lib/constants/copy.ts";
import { amountLabel, daysLabel, rateLabel } from "#lib/utils/iep-program.ts";
import type { IepProgramContent } from "#lib/validation/iep-program.ts";

export type AdaptationRow = { name: string; modification: boolean; accommodation: boolean; option: boolean };

// A row of the services table with its one mark in its own column.
export const adaptationRows = (rows: { name: string; adaptation: IepAdaptation | null }[]): AdaptationRow[] =>
  rows.map((row) => ({
    name: row.name,
    modification: row.adaptation === IepAdaptation.MODIFICATION,
    accommodation: row.adaptation === IepAdaptation.ACCOMMODATION,
    option: row.adaptation === IepAdaptation.OPTION,
  }));

export type ScheduleLine = { label: IepProgramFieldText; value: string };

// A scheduled service as the lines of the paper in the order of the document; what was not set has no line.
export function scheduleLines(service: IepProgramContent["SCHEDULE"]["services"][number]): ScheduleLine[] {
  const lines: [IepProgramFieldText, string][] = [
    [IepProgramFieldText.DAYS, daysLabel(service.days)],
    [IepProgramFieldText.MODIFICATION, service.modification ? IepPrintText.AS_STATED : ""],
    [IepProgramFieldText.ACCOMMODATION, service.accommodation ? IepPrintText.AS_STATED : ""],
    [IepProgramFieldText.DURATION, amountLabel(service.duration)],
    [IepProgramFieldText.FREQUENCY, rateLabel(service.frequency)],
    [IepProgramFieldText.LOCATION, service.location],
    [IepProgramFieldText.FOCUS, service.focus],
  ];
  return lines.filter(([, value]) => value !== "").map(([label, value]) => ({ label, value }));
}
