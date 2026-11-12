import { allowIncomplete, deleteReport, fetchReportCoverage, fetchStudentReports, generateReport, revokeIncomplete } from "#lib/api/iep-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepReportQuery } from "#lib/constants/api.ts";
import { IepGoalListText, IepIncompleteText, IepReportText, ToastMessage } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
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
  // The coordinator allows going on before every week was written, and says why.
  allowing = $state<PeriodRow | null>(null);
  reason = $state("");
  reasonTouched = $state(false);
  readonly reasonError = $derived(this.reasonTouched && this.reason.trim() === "" ? IepIncompleteText.REASON_REQUIRED : undefined);
  readonly canAllow = $derived(this.allowing !== null && this.reason.trim() !== "" && this.saving === null);
  readonly maxReason = LIMITS.IEP_REASON_MAX;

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

  openAllow(row: PeriodRow) {
    this.allowing = row;
    this.reason = "";
    this.reasonTouched = false;
  }

  closeAllow() {
    this.allowing = null;
  }

  setReason(value: string) {
    this.reason = value.slice(0, LIMITS.IEP_REASON_MAX);
    this.reasonTouched = true;
  }

  // The coordinator lets the SE Teacher build the report from the weeks that were written, with the reason said.
  async allow() {
    const row = this.allowing;
    this.reasonTouched = true;
    if (!row || !this.canAllow) return;
    this.saving = row.start;
    const result = await allowIncomplete(this.planId, { reason: this.reason.trim() });
    this.saving = null;
    if (result.status === LoadStatus.OK) {
      this.allowing = null;
      toast.success(IepIncompleteText.ALLOWED);
    } else this.#refused(result);
    await this.load();
  }

  // Takes the permission back, after asking.
  async takeBack(row: PeriodRow) {
    if (this.saving !== null) return;
    const sure = await confirm.ask({ title: IepIncompleteText.TAKE_BACK_TITLE, message: IepIncompleteText.TAKE_BACK_MESSAGE, confirmLabel: IepIncompleteText.TAKE_BACK });
    if (!sure) return;
    this.saving = row.start;
    const result = await revokeIncomplete(this.planId);
    this.saving = null;
    if (result.status === LoadStatus.OK) toast.success(IepIncompleteText.TAKEN_BACK);
    else this.#refused(result);
    await this.load();
  }

  #refused(result: { status: LoadStatus; message?: string }) {
    if (result.status === LoadStatus.INVALID || result.status === LoadStatus.CONFLICT) toast.error(result.message ?? ToastMessage.FAILED);
    else if (result.status !== LoadStatus.REDIRECTING) toast.error(ToastMessage.FAILED);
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

