import { fetchAcademicYears } from "#lib/api/academic-api.ts";
import { fetchEvidenceWeeks } from "#lib/api/iep-evidence-api.ts";
import { fetchStudentReports, generateReport } from "#lib/api/iep-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepReportQuery } from "#lib/constants/api.ts";
import { IepReportText, ToastMessage } from "#lib/constants/copy.ts";
import { IepEvidenceState, IepReportType } from "#lib/constants/iep.ts";
import { DEFAULT_PAGE_SIZE, type PageSize } from "#lib/constants/ui.ts";
import { auditSlice } from "#lib/utils/audit.ts";
import { reportBlocksGenerate, reportPeriodKey, reportPeriodOptions } from "#lib/utils/iep-report.ts";
import type { AcademicYear } from "#lib/validation/academic.ts";
import type { IepReport, IepReportList } from "#lib/validation/iep-report.ts";
import { toast } from "./toast.svelte.ts";

// State of /iep/students/[id]/reports: the reports of a student, paged by the server, and the dialog that builds one.
export class IepReportsState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  data = $state<IepReportList | null>(null);
  page = $state(1);
  pageSize = $state<PageSize>(DEFAULT_PAGE_SIZE);
  year = $state<AcademicYear | null>(null);
  // The Mondays of the weeks that were submitted, or null while that is not known: then every started period is offered.
  mondays = $state<string[] | null>(null);
  // The periods that already have a report that blocks building it again, as reportPeriodKey values.
  taken = $state<string[]>([]);
  // The type of report the list shows, and the one Generate builds.
  listType = $state<IepReportType>(IepReportType.WEEKLY);
  generating = $state(false);
  type = $state<IepReportType>(IepReportType.WEEKLY);
  period = $state("");
  saving = $state(false);
  refusal = $state<string | null>(null);
  #request = 0;

  readonly slice = $derived(this.data ? auditSlice(this.data.paging, this.data.items.length) : null);
  readonly canGenerate = $derived(this.period !== "" && !this.saving);

  constructor(
    readonly studentId: string,
    private readonly today: () => string,
    initialType: IepReportType = IepReportType.WEEKLY,
  ) {
    this.listType = initialType;
    this.type = initialType;
  }

  // Read when needed, because the day comes from the constructor.
  get periods() {
    return this.#open(this.type);
  }

  // Started periods with evidence, leaving out the ones that already have a report in the way.
  #open(type: IepReportType) {
    return reportPeriodOptions(type, this.year, this.today(), this.mondays).filter((option) => !this.taken.includes(reportPeriodKey(type, option.value)));
  }

  // Of this type, every period with evidence already has a report in the way.
  get allTaken() {
    return reportPeriodOptions(this.type, this.year, this.today(), this.mondays).length > 0 && this.periods.length === 0;
  }

  // Known to have no submitted week at all.
  get noEvidence() {
    return this.mondays !== null && this.mondays.length === 0;
  }

  async load() {
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    const result = await fetchStudentReports(this.studentId, { [IepReportQuery.REPORT_TYPE]: this.listType, [IepReportQuery.PAGE]: String(this.page), [IepReportQuery.SIZE]: this.pageSize });
    if (request !== this.#request) return;
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.data = result.data;
    this.status = LoadStatus.OK;
  }

  // Shows the list of another type of report, from its first page.
  setListType(type: IepReportType) {
    this.listType = type;
    this.page = 1;
    return this.load();
  }

  goTo(page: number) {
    this.page = page;
    return this.load();
  }

  setPageSize(size: PageSize) {
    this.pageSize = size;
    this.page = 1;
    return this.load();
  }

  // ---- Generate

  async openGenerate() {
    this.refusal = null;
    this.generating = true;
    const [years, weeks, reports] = await Promise.all([
      this.year ? null : fetchAcademicYears(),
      fetchEvidenceWeeks(this.studentId),
      fetchStudentReports(this.studentId, { [IepReportQuery.SIZE]: "100" }),
    ]);
    this.taken = reports.status === LoadStatus.OK ? reports.data.items.filter(reportBlocksGenerate).map((item) => reportPeriodKey(item.report_type, item.period_start)) : [];
    if (years?.status === LoadStatus.OK) this.year = years.data.find((year) => year.is_active) ?? null;
    this.mondays = weeks.status === LoadStatus.OK ? weeks.data.items.filter((item) => item.state === IepEvidenceState.SUBMITTED).map((item) => item.week_starting) : null;
    this.setType(this.listType);
  }

  closeGenerate() {
    this.generating = false;
  }

  setType(type: IepReportType) {
    this.type = type;
    this.period = this.#open(type)[0]?.value ?? "";
    this.refusal = null;
  }

  setPeriod(period: string) {
    this.period = period;
    this.refusal = null;
  }

  // The version of the report of this period when there is one, found on the page or asked for by type.
  async #versionOf(): Promise<number> {
    const onPage = this.data?.items.find((item) => item.report_type === this.type && item.period_start === this.period);
    if (onPage) return onPage.version;
    if (!this.data || this.data.paging.total <= this.data.items.length) return 0;
    const all = await fetchStudentReports(this.studentId, { [IepReportQuery.REPORT_TYPE]: this.type, [IepReportQuery.SIZE]: "100" });
    return all.status === LoadStatus.OK ? (all.data.items.find((item) => item.period_start === this.period)?.version ?? 0) : 0;
  }

  // Returns the report when it was built, so the page can open it.
  async generate(): Promise<IepReport | null> {
    if (!this.canGenerate) return null;
    this.saving = true;
    const expected = await this.#versionOf();
    const result = await generateReport(this.studentId, { report_type: this.type, period_start: this.period, expected_version: expected });
    this.saving = false;
    switch (result.status) {
      case LoadStatus.OK:
        this.closeGenerate();
        toast.success(expected === 0 ? IepReportText.GENERATED : IepReportText.GENERATED_AGAIN);
        await this.load();
        return result.data;
      case LoadStatus.INVALID:
      case LoadStatus.CONFLICT:
        this.refusal = result.message;
        return null;
      case LoadStatus.REDIRECTING:
        return null;
      default:
        toast.error(ToastMessage.FAILED);
        return null;
    }
  }

}
