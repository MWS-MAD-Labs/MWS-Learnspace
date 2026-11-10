import type { ChangeResult } from "#lib/api/change-result.ts";
import { decideReport, deleteReport, fetchReport, fetchReportPublications, generateReport, publishReport, submitReport } from "#lib/api/iep-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepGoalListText, IepPublishText, IepReportFormText, IepReportText, ToastMessage } from "#lib/constants/copy.ts";
import { IepReportStatus, IepReviewCommand } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { stageOfStatus } from "#lib/utils/iep-report.ts";
import type { IepPublicationList, IepReport } from "#lib/validation/iep-report.ts";
import { confirm } from "./confirm.svelte.ts";
import { toast } from "./toast.svelte.ts";

// State of /iep/reports/[id]: one report, and what its viewer may do with it.
export class IepReportState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  report = $state<IepReport | null>(null);
  saving = $state(false);
  asking = $state(false);
  comment = $state("");
  commentTouched = $state(false);
  refusal = $state<string | null>(null);
  publications = $state<IepPublicationList["items"]>([]);

  readonly stage = $derived(this.report ? stageOfStatus(this.report.status) : null);
  readonly commentError = $derived(this.commentTouched && this.comment.trim() === "" ? IepReportFormText.COMMENT_REQUIRED : undefined);
  readonly canRequestRevision = $derived(this.comment.trim() !== "" && !this.saving);
  readonly maxComment = LIMITS.IEP_REPORT_COMMENT_MAX;

  constructor(readonly reportId: string) {}

  async load() {
    this.status = LoadStatus.LOADING;
    const result = await fetchReport(this.reportId);
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.report = result.data;
    this.status = LoadStatus.OK;
    await this.#loadPublications();
  }

  // Who has read what was shared. A failure here leaves the list empty; the report itself still shows.
  async #loadPublications() {
    if (!this.report?.publication) {
      this.publications = [];
      return;
    }
    const result = await fetchReportPublications(this.reportId);
    this.publications = result.status === LoadStatus.OK ? result.data.items : [];
  }

  // What came back from a change: the new report, a message, or a report to reload.
  async #settle(result: ChangeResult<IepReport>, success: string): Promise<boolean> {
    switch (result.status) {
      case LoadStatus.OK:
        this.report = result.data;
        toast.success(success);
        return true;
      case LoadStatus.INVALID:
        this.refusal = result.message;
        toast.error(result.message);
        return false;
      case LoadStatus.CONFLICT:
        // Someone else changed it first, or the evidence moved: show the report as it is now.
        toast.error(result.message || IepReportText.STALE_MESSAGE);
        await this.load();
        return false;
      case LoadStatus.REDIRECTING:
        return false;
      case LoadStatus.FORBIDDEN:
      case LoadStatus.NOT_FOUND:
        await this.load();
        return false;
      default:
        toast.error(ToastMessage.FAILED);
        return false;
    }
  }

  #reviewed() {
    return { expected_version: this.report!.version, expected_report_version_id: this.report!.current.id };
  }

  async submit() {
    if (!this.report?.can_submit || this.saving) return;
    this.saving = true;
    const result = await submitReport(this.reportId, this.#reviewed());
    this.saving = false;
    await this.#settle(result, IepReportText.SUBMITTED_DONE);
  }

  async generateAgain() {
    const report = this.report;
    if (!report?.can_generate || this.saving) return;
    this.saving = true;
    const result = await generateReport(report.student.id, { report_type: report.report_type, period_start: report.period_start, expected_version: report.version });
    this.saving = false;
    await this.#settle(result, IepReportText.GENERATED_AGAIN);
  }

  async publish() {
    if (!this.report?.can_publish || this.saving) return;
    const sure = await confirm.ask({ title: IepPublishText.CONFIRM_TITLE, message: IepPublishText.CONFIRM_MESSAGE, confirmLabel: IepPublishText.PUBLISH });
    if (!sure) return;
    this.saving = true;
    const result = await publishReport(this.reportId, this.#reviewed());
    this.saving = false;
    if (await this.#settle(result, IepPublishText.DONE)) await this.#loadPublications();
  }

  // Removes a report built by mistake, after asking. True when it is gone, so the page can leave it.
  async remove(): Promise<boolean> {
    if (!this.report || this.report.status !== IepReportStatus.GENERATED || this.saving) return false;
    const sure = await confirm.ask({ title: IepGoalListText.DELETE_REPORT, message: IepGoalListText.DELETE_REPORT_MESSAGE, confirmLabel: IepGoalListText.DELETE_REPORT });
    if (!sure) return false;
    this.saving = true;
    const result = await deleteReport(this.reportId);
    this.saving = false;
    if (result.status === LoadStatus.OK) {
      toast.success(IepGoalListText.REPORT_DELETED);
      return true;
    }
    if (result.status === LoadStatus.INVALID || result.status === LoadStatus.CONFLICT) toast.error(result.message);
    else if (result.status !== LoadStatus.REDIRECTING) toast.error(ToastMessage.FAILED);
    return false;
  }

  async approve() {
    const report = this.report;
    const stage = this.stage;
    if (!report?.can_review || !stage || this.saving) return;
    const sure = await confirm.ask({ title: IepReportFormText.APPROVE_TITLE, message: IepReportFormText.APPROVE_MESSAGE, confirmLabel: IepReportText.APPROVE });
    if (!sure) return;
    this.saving = true;
    const result = await decideReport(this.reportId, stage, { command: IepReviewCommand.APPROVE, ...this.#reviewed() });
    this.saving = false;
    await this.#settle(result, IepReportText.APPROVED_DONE);
  }

  // ---- Revision

  openRevision() {
    this.asking = true;
    this.comment = "";
    this.commentTouched = false;
    this.refusal = null;
  }

  closeRevision() {
    this.asking = false;
  }

  setComment(value: string) {
    this.comment = value.slice(0, LIMITS.IEP_REPORT_COMMENT_MAX);
    this.commentTouched = true;
    this.refusal = null;
  }

  async requestRevision() {
    this.commentTouched = true;
    const stage = this.stage;
    if (!this.report?.can_review || !stage || this.comment.trim() === "" || this.saving) return;
    this.saving = true;
    const result = await decideReport(this.reportId, stage, { command: IepReviewCommand.REQUEST_REVISION, comment: this.comment.trim(), ...this.#reviewed() });
    this.saving = false;
    if (await this.#settle(result, IepReportText.REVISION_DONE)) this.closeRevision();
  }
}
