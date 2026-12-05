import { fetchReportPeriods, fetchReportQueue } from "#lib/api/iep-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepReportQuery } from "#lib/constants/api.ts";
import type { IepReportType } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { pickPeriod } from "#lib/utils/iep-period-reports.ts";
import type { IepReportItem } from "#lib/validation/iep-report.ts";

// The reports of one kind for one period, a row for each student of the SE teacher: the periods that have reports come first, then the reports of the
// one picked (the one asked for, else the newest). Used by the Narrative tab and by the tabs of each kind of report.
export class IepPeriodReportsState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  periods = $state<{ period_start: string; period_end: string }[]>([]);
  period = $state("");
  items = $state<IepReportItem[]>([]);
  #request = 0;

  constructor(
    readonly type: IepReportType,
    private readonly asked: string | null = null,
  ) {}

  async load() {
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    const periods = await fetchReportPeriods(this.type);
    if (request !== this.#request) return;
    if (periods.status !== LoadStatus.OK) {
      this.status = periods.status;
      return;
    }
    this.periods = periods.data.items;
    this.period = pickPeriod(this.periods, this.asked);
    await this.#reports(request);
  }

  async setPeriod(start: string) {
    this.period = start;
    await this.#reports(++this.#request);
  }

  async #reports(request: number) {
    if (this.period === "") {
      this.items = [];
      this.status = LoadStatus.OK;
      return;
    }
    this.status = LoadStatus.LOADING;
    const result = await fetchReportQueue({
      [IepReportQuery.REPORT_TYPE]: this.type,
      [IepReportQuery.PERIOD_START]: this.period,
      [IepReportQuery.SIZE]: String(LIMITS.IEP_REPORT_SIZE_MAX),
    });
    if (request !== this.#request) return;
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.items = result.data.items;
    this.status = LoadStatus.OK;
  }
}
