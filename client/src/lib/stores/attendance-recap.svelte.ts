import { fetchAttendanceRecap } from "#lib/api/attendance-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { RecapText } from "#lib/constants/copy.ts";
import { downloadTextFile } from "#lib/utils/download.ts";
import { recapCsv, recapFileName } from "#lib/utils/recap-export.ts";
import { RecapDisplay, recapDayColumns, recapTotalsColumns, recapWeekColumns, recapWeekDays } from "#lib/utils/recap.ts";
import { RecapChoice } from "#lib/utils/recap-period.ts";
import type { AttendanceRecap } from "#lib/validation/attendance.ts";
import { RecapPeriodState } from "./recap-period.svelte.ts";
import { holidays } from "./holidays.svelte.ts";

// State of one class's Recap tab: the period picked and the totals for it.
export class AttendanceRecapState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  message = $state<string | null>(null);
  recap = $state<AttendanceRecap | null>(null);
  // The period picked is longer than the allowed range, so only its first part is shown.
  truncated = $state(false);
  readonly classId: string;
  readonly period = new RecapPeriodState(() => this.#fetch());
  #request = 0;

  constructor(classId: string) {
    this.classId = classId;
  }

  readonly display = $derived(
    this.period.choice === RecapChoice.DAY ? RecapDisplay.DAY : this.period.choice === RecapChoice.WEEK ? RecapDisplay.WEEK : RecapDisplay.TOTALS,
  );
  readonly weekDays = $derived(this.display === RecapDisplay.WEEK ? recapWeekDays(this.period.day) : []);
  readonly columns = $derived(this.recap
    ? this.display === RecapDisplay.DAY
      ? recapDayColumns()
      : this.display === RecapDisplay.WEEK
        ? recapWeekColumns(this.weekDays)
        : recapTotalsColumns()
    : []);

  readonly canExport = $derived(this.status === LoadStatus.OK && (this.recap?.students.length ?? 0) > 0);

  unavailableReason(date: string): string | null {
    if (this.recap?.school_days.includes(date)) return null;
    const year = this.period.year;
    if (!year || date < year.start_date || (year.end_date !== null && date > year.end_date)) return RecapText.OUTSIDE_YEAR;
    if (this.period.bounds && date > this.period.bounds.today) return RecapText.FUTURE_DATE;
    const holiday = holidays.nameOn(date);
    return holiday ? `${RecapText.HOLIDAY}: ${holiday}` : null;
  }

  // Exports what is on screen: the period shown, with day columns only when the table has them.
  exportCsv() {
    if (!this.canExport || !this.recap) return;
    downloadTextFile(recapFileName(this.recap), recapCsv(this.recap, { display: this.display, weekDays: this.weekDays }));
  }

  async load() {
    this.status = LoadStatus.LOADING;
    const yearStatus = await this.period.ensureYear();
    if (yearStatus !== LoadStatus.OK) {
      this.status = yearStatus;
      return;
    }
    if (!this.period.year) {
      this.message = RecapText.NO_YEAR;
      this.status = LoadStatus.INVALID;
      return;
    }
    await this.#fetch();
  }

  // Answers that arrive after a newer pick are dropped, so a slow reply never replaces a newer one.
  async #fetch() {
    const period = this.period.resolve();
    if (!period) return;
    const request = ++this.#request;
    if ("problem" in period) {
      this.recap = null;
      this.message = period.problem;
      this.status = LoadStatus.INVALID;
      return;
    }

    this.status = LoadStatus.LOADING;
    const result = await fetchAttendanceRecap(this.classId, period.range.from, period.range.to);
    if (request !== this.#request) return;
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.recap = result.data;
    this.truncated = period.truncated === true;
    this.message = null;
    this.status = LoadStatus.OK;
  }

  reload() {
    return this.load();
  }
}
