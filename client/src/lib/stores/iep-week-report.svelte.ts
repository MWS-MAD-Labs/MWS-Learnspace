import { deleteReport, fetchStudentReports, generateReport } from "#lib/api/iep-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepReportQuery } from "#lib/constants/api.ts";
import { IepGoalListText, IepReportText, ToastMessage } from "#lib/constants/copy.ts";
import { IepReportType } from "#lib/constants/iep.ts";
import type { IepReport, IepReportItem } from "#lib/validation/iep-report.ts";
import { confirm } from "./confirm.svelte.ts";
import { toast } from "./toast.svelte.ts";

// The weekly reports of a student, for the weekly evidence page: the report of the week on show, and building it.
export class IepWeekReportState {
  reports = $state<IepReportItem[]>([]);
  loaded = $state(false);
  saving = $state(false);

  constructor(readonly studentId: string) {}

  async load() {
    const result = await fetchStudentReports(this.studentId, { [IepReportQuery.REPORT_TYPE]: IepReportType.WEEKLY, [IepReportQuery.SIZE]: "100" });
    this.reports = result.status === LoadStatus.OK ? result.data.items : [];
    this.loaded = true;
  }

  itemOf(week: string): IepReportItem | null {
    return this.reports.find((item) => item.period_start === week) ?? null;
  }

  // Returns the report when it was built, so the page can open it.
  async generate(week: string): Promise<IepReport | null> {
    if (this.saving) return null;
    this.saving = true;
    const result = await generateReport(this.studentId, { report_type: IepReportType.WEEKLY, period_start: week, expected_version: this.itemOf(week)?.version ?? 0 });
    this.saving = false;
    switch (result.status) {
      case LoadStatus.OK:
        toast.success(IepReportText.GENERATED);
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

  // Removes the report of a week built by mistake, after asking. The server refuses one that was reviewed or published.
  async remove(week: string) {
    const report = this.itemOf(week);
    if (!report || this.saving) return;
    const sure = await confirm.ask({ title: IepGoalListText.DELETE_REPORT, message: IepGoalListText.DELETE_REPORT_MESSAGE, confirmLabel: IepGoalListText.DELETE_REPORT });
    if (!sure) return;
    this.saving = true;
    const result = await deleteReport(report.id);
    this.saving = false;
    if (result.status === LoadStatus.OK) toast.success(IepGoalListText.REPORT_DELETED);
    else if (result.status === LoadStatus.INVALID || result.status === LoadStatus.CONFLICT) toast.error(result.message);
    else if (result.status !== LoadStatus.REDIRECTING) toast.error(ToastMessage.FAILED);
    await this.load();
  }
}

