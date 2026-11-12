import { deleteReport, fetchReportCoverage, fetchStudentReports, generateReport } from "#lib/api/iep-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepReportQuery } from "#lib/constants/api.ts";
import { IepGoalListText, IepReportText, ToastMessage } from "#lib/constants/copy.ts";
import type { PeriodRow } from "#lib/utils/iep-plan-report.ts";
import type { IepReport } from "#lib/validation/iep-report.ts";
import { confirm } from "./confirm.svelte.ts";
import { toast } from "./toast.svelte.ts";

const REPORTS_SIZE = "100";

// State of the Report tab: the one plan being looked at, what its weeks ask for, and its report.
export class IepPlanReportState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  rows = $state<PeriodRow[]>([]);
  // Set while the plan is being built, so its button shows it works.
  saving = $state<string | null>(null);

  constructor(
    readonly planId: string,
    readonly studentId: string,
    readonly label: string,
  ) {}

  async load() {
    this.status = LoadStatus.LOADING;
    const [reports, coverage] = await Promise.all([
      fetchStudentReports(this.studentId, { [IepReportQuery.SIZE]: REPORTS_SIZE }),
      fetchReportCoverage(this.planId),
    ]);
    if (reports.status !== LoadStatus.OK) {
      this.status = reports.status;
      return;
    }
    this.rows = [{ start: this.planId, label: this.label, coverage: coverage.status === LoadStatus.OK ? coverage.data : null, report: reports.data.items.find((item) => item.plan_id === this.planId) ?? null }];
    this.status = LoadStatus.OK;
  }

  // Returns the report when it was built, so the page can open it.
  async generate(row: PeriodRow): Promise<IepReport | null> {
    if (this.saving !== null) return null;
    this.saving = row.start;
    const result = await generateReport(this.planId, { expected_version: row.report?.version ?? 0 });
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

