import { IepAdaptation } from "#lib/constants/iep-program.ts";
import { IepProgramFieldText } from "#lib/constants/copy.ts";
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

export type ScheduleRow = { name: string; days: string; modification: boolean; accommodation: boolean; duration: string; frequency: string; location: string; focus: string };

// A scheduled service as the cells of the table: what was not set is an empty cell.
export const scheduleRows = (services: IepProgramContent["SCHEDULE"]["services"]): ScheduleRow[] =>
  services.map((service) => ({
    name: service.name,
    days: daysLabel(service.days),
    modification: service.modification,
    accommodation: service.accommodation,
    duration: amountLabel(service.duration),
    frequency: rateLabel(service.frequency),
    location: service.location,
    focus: service.focus,
  }));

// The lines of the strategies of a short term goal: "Title: text".
export const strategyLines = (strategies: { title: string; description: string }[]) => strategies.map((strategy) => ({ title: strategy.title, text: strategy.description }));

export const SCHEDULE_COLUMNS = [IepProgramFieldText.SERVICE, IepProgramFieldText.DAYS, IepProgramFieldText.DURATION, IepProgramFieldText.FREQUENCY, IepProgramFieldText.LOCATION, IepProgramFieldText.FOCUS] as const;
