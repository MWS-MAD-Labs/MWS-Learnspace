import { fetchAcademicYears } from "#lib/api/academic-api.ts";
import { deleteReport, fetchReportCoverage, fetchStudentReports, generateReport } from "#lib/api/iep-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepReportQuery } from "#lib/constants/api.ts";
import { IepGoalListText, IepIncompleteText, IepReportText, ToastMessage } from "#lib/constants/copy.ts";
import type { IepReportType } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import type { PeriodRow } from "#lib/utils/iep-period.ts";
import { reportPeriodOptions } from "#lib/utils/iep-report.ts";
import type { AcademicYear } from "#lib/validation/academic.ts";
import type { IepReport } from "#lib/validation/iep-report.ts";
import { confirm } from "./confirm.svelte.ts";
import { toast } from "./toast.svelte.ts";

const REPORTS_SIZE = "100";

// State of a monthly or semester tab: the periods that have started, what each asks for, and the report of each.
export class IepPeriodsState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  type = $state<IepReportType>();
  rows = $state<PeriodRow[]>([]);
  // The start of the period being built, so its button shows it works.
  saving = $state<string | null>(null);
  year = $state<AcademicYear | null>(null);
  // The period a coordinator is going on with before every week was written, and why.
  anyway = $state<PeriodRow | null>(null);
  reason = $state("");
  reasonTouched = $state(false);
  readonly reasonError = $derived(this.reasonTouched && this.reason.trim() === "" ? IepIncompleteText.REASON_REQUIRED : undefined);
  readonly canGoOn = $derived(this.anyway !== null && this.reason.trim() !== "" && this.saving === null);
  readonly maxReason = LIMITS.IEP_REASON_MAX;
  #request = 0;

  constructor(
    readonly studentId: string,
    private readonly today: () => string,
    types: readonly IepReportType[],
  ) {
    this.type = types[0]!;
  }

  async load() {
    const request = ++this.#request;
    const type = this.type!;
    this.status = LoadStatus.LOADING;
    if (!this.year) {
      const years = await fetchAcademicYears();
      if (years.status === LoadStatus.OK) this.year = years.data.find((year) => year.is_active) ?? null;
    }
    const periods = reportPeriodOptions(type, this.year, this.today());
    const [reports, coverages] = await Promise.all([
      fetchStudentReports(this.studentId, { [IepReportQuery.REPORT_TYPE]: type, [IepReportQuery.SIZE]: REPORTS_SIZE }),
      Promise.all(periods.map((period) => fetchReportCoverage(this.studentId, type, period.value))),
    ]);
    if (request !== this.#request) return;
    if (reports.status !== LoadStatus.OK) {
      this.status = reports.status;
      return;
    }
    this.rows = periods.map((period, index) => {
      const coverage = coverages[index]!;
      return {
        start: period.value,
        label: period.label,
        coverage: coverage.status === LoadStatus.OK ? coverage.data : null,
        report: reports.data.items.find((item) => item.period_start === period.value) ?? null,
      };
    });
    this.status = LoadStatus.OK;
  }

  setType(type: IepReportType) {
    this.type = type;
    return this.load();
  }

  openAnyway(row: PeriodRow) {
    this.anyway = row;
    this.reason = "";
    this.reasonTouched = false;
  }

  closeAnyway() {
    this.anyway = null;
  }

  setReason(value: string) {
    this.reason = value.slice(0, LIMITS.IEP_REASON_MAX);
    this.reasonTouched = true;
  }

  // Goes on with the weeks that were written, with the reason said. Returns the report like generate does.
  async generateAnyway(): Promise<IepReport | null> {
    const row = this.anyway;
    this.reasonTouched = true;
    if (!row || !this.canGoOn) return null;
    const report = await this.generate(row, this.reason.trim());
    if (report) this.anyway = null;
    return report;
  }

  // Returns the report when it was built, so the page can open it.
  async generate(row: PeriodRow, incompleteReason?: string): Promise<IepReport | null> {
    if (this.saving !== null) return null;
    this.saving = row.start;
    const result = await generateReport(this.studentId, { report_type: this.type!, period_start: row.start, expected_version: row.report?.version ?? 0, ...(incompleteReason ? { incomplete_reason: incompleteReason } : {}) });
    this.saving = null;
    switch (result.status) {
      case LoadStatus.OK:
        toast.success(row.report ? IepReportText.GENERATED_AGAIN : IepReportText.GENERATED);
        await this.load();
        return result.data;
      case LoadStatus.INVALID:
      case LoadStatus.CONFLICT:
        toast.error(result.message);
        await this.load();
        return null;
      case LoadStatus.REDIRECTING:
        return null;
      default:
        toast.error(ToastMessage.FAILED);
        return null;
    }
  }

  // Removes a report built by mistake, after asking. The server refuses one that was reviewed or published.
  async remove(row: PeriodRow) {
    if (!row.report || this.saving !== null) return;
    const sure = await confirm.ask({ title: IepGoalListText.DELETE_REPORT, message: IepGoalListText.DELETE_REPORT_MESSAGE, confirmLabel: IepGoalListText.DELETE_REPORT });
    if (!sure) return;
    this.saving = row.start;
    const result = await deleteReport(row.report.id);
    this.saving = null;
    if (result.status === LoadStatus.OK) toast.success(IepGoalListText.REPORT_DELETED);
    else if (result.status === LoadStatus.INVALID || result.status === LoadStatus.CONFLICT) toast.error(result.message);
    else if (result.status !== LoadStatus.REDIRECTING) toast.error(ToastMessage.FAILED);
    await this.load();
  }
}

