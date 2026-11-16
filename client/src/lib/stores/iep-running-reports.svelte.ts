import { fetchReport, fetchStudentReports, submitReport } from "#lib/api/iep-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepReportQuery } from "#lib/constants/api.ts";
import { IepRunningText, ToastMessage } from "#lib/constants/copy.ts";
import { IepReportType } from "#lib/constants/iep.ts";
import { runningSlots, type RunningSlot } from "#lib/utils/iep-running.ts";
import type { IepReport, IepReportItem } from "#lib/validation/iep-report.ts";
import { toast } from "./toast.svelte.ts";

// Every report of a school year at most: weekly ones, four a month, and the summaries.
const REPORTS_SIZE = "100";

// State of the reports kept up for the week looked at: the week, its month, its semester. They are made by the system as the
// weeks are submitted and approved; the SE Teacher only sends them for review once their days are over.
export class IepRunningReportsState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  items = $state<IepReportItem[]>([]);
  // The whole report of each slot that has one, for its goals and what it allows.
  details = $state<Record<string, IepReport>>({});
  slots = $state<RunningSlot[]>([]);
  saving = $state<string | null>(null);

  constructor(readonly studentId: string) {}

  // Reads the reports and, for those the week belongs to, the whole report. `types` limits which slots are read in full.
  async load(plan: { id: string; period_start: string }, isThisWeek: boolean, types: readonly IepReportType[] | null = null) {
    this.status = LoadStatus.LOADING;
    const list = await fetchStudentReports(this.studentId, { [IepReportQuery.SIZE]: REPORTS_SIZE });
    if (list.status !== LoadStatus.OK) {
      this.status = list.status;
      return;
    }
    this.items = list.data.items;
    this.slots = runningSlots(this.items, plan, isThisWeek);
    const wanted = this.slots.filter((slot) => slot.item && (types === null || types.includes(slot.type)));
    const read = await Promise.all(wanted.map((slot) => fetchReport(slot.item!.id)));
    const details: Record<string, IepReport> = {};
    read.forEach((result, index) => {
      if (result.status === LoadStatus.OK) details[wanted[index]!.item!.id] = result.data;
    });
    this.details = details;
    this.status = LoadStatus.OK;
  }

  detailOf(slot: RunningSlot): IepReport | null {
    return slot.item ? (this.details[slot.item.id] ?? null) : null;
  }

  // Sends a report to the coordinator, with the version the page read; the server refuses it while its days are not over.
  async send(report: IepReport, reload: () => Promise<void>) {
    if (this.saving !== null || !report.can_submit) return;
    this.saving = report.id;
    const result = await submitReport(report.id, { expected_version: report.version, expected_report_version_id: report.current.id });
    this.saving = null;
    if (result.status === LoadStatus.OK) toast.success(IepRunningText.SENT);
    else if (result.status === LoadStatus.INVALID || result.status === LoadStatus.CONFLICT) toast.error(result.message);
    else if (result.status !== LoadStatus.REDIRECTING) toast.error(ToastMessage.FAILED);
    await reload();
  }
}
