import { decideClassReport, fetchClassReport, fetchReportOverview, resendClassReportNotices, sendClassReportNow, submitClassReport } from "#lib/api/class-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { ClassReportCommand, ReportReviewText } from "#lib/constants/class-report.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { stageOfStatus } from "#lib/utils/class-report.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import type { BarAction } from "#lib/stores/tab-bar.svelte.ts";
import type { ClassReport, ReportOverview } from "#lib/validation/class-report.ts";

// The review of the monthly report of one class and month: what the person may do with it now, and doing it. The pages that show what the report says
// read `changes` and load again when it moves.
export class ClassReportReviewState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  report = $state<ClassReport | null>(null);
  saving = $state(false);
  asking = $state(false);
  comment = $state("");
  refusal = $state<string | null>(null);
  changes = $state(0);
  // The overview behind the list of what is missing, while that list is open.
  notReady = $state<ReportOverview | null>(null);
  readonly maxComment = LIMITS.REPORT_COMMENT_MAX;

  classId = "";
  month = "";

  readonly stage = $derived(this.report ? stageOfStatus(this.report.status) : null);
  readonly commentError = $derived(this.comment.trim().length === 0 ? ReportReviewText.COMMENT_LABEL : undefined);
  get canRequestRevision() {
    return !this.saving && this.comment.trim().length > 0;
  }

  // The report of another class or month is looked at: what was read of the one before is dropped, and the new one is read.
  async point(classId: string, month: string) {
    if (classId === this.classId && month === this.month) return;
    this.classId = classId;
    this.month = month;
    this.report = null;
    this.status = LoadStatus.LOADING;
    this.asking = false;
    await this.load();
  }

  // Why Send is off, said on hover: how many students still have something to write. Nothing when none is counted.
  get notReadyReason(): string | undefined {
    const count = this.report?.not_ready_students ?? 0;
    const how = count === 0 ? "" : count === 1 ? ReportReviewText.NOT_DONE_ONE : `${count} ${ReportReviewText.NOT_DONE_MANY}`;
    return how === "" ? undefined : `${how}. ${ReportReviewText.SEE_MISSING}`;
  }

  // Send to Coordinator for the row of tabs: shown to the one who sends, off until every student is done; none for anyone else.
  get sendAction(): BarAction[] {
    const report = this.report;
    if (!report?.can_send) return [];
    return [{ key: "send-report", label: ReportReviewText.SEND, primary: true, disabled: this.saving, loading: this.saving, title: report.can_submit ? undefined : this.notReadyReason, run: () => void (report.can_submit ? this.submit() : this.openNotReady()) }];
  }

  async load() {
    const result = await fetchClassReport(this.classId, this.month);
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.report = result.data;
    this.status = LoadStatus.OK;
  }

  // Sending a report that is not ready says what is missing instead: who is not done, and in what.
  async openNotReady() {
    const result = await fetchReportOverview(this.classId, this.month);
    if (result.status !== LoadStatus.OK) {
      toast.error(ReportReviewText.NOT_READY_FAILED);
      return;
    }
    this.notReady = result.data;
  }

  closeNotReady() {
    this.notReady = null;
  }

  async submit() {
    const report = this.report;
    if (!report?.can_submit) return;
    const sure = await confirm.ask({ title: ReportReviewText.SEND_TITLE, message: ReportReviewText.SEND_MESSAGE, confirmLabel: ReportReviewText.SEND });
    if (sure) await this.#settle(() => submitClassReport(this.classId, this.month, report.version));
  }

  async approve() {
    const report = this.report;
    if (!report?.can_review || !this.stage) return;
    const stage = this.stage;
    const sure = await confirm.ask({ title: ReportReviewText.APPROVE_TITLE, message: ReportReviewText.APPROVE_MESSAGE, confirmLabel: ReportReviewText.APPROVE });
    if (sure) await this.#settle(() => decideClassReport(this.classId, this.month, stage, { command: ClassReportCommand.APPROVE, comment: "", expected_version: report.version }));
  }

  // Sending the approved report to the guardians now; it asks first, as the guardians are told by mail.
  async sendNow() {
    const report = this.report;
    if (!report?.delivery?.can_send) return;
    const sure = await confirm.ask({ title: ReportReviewText.SEND_NOW_TITLE, message: ReportReviewText.SEND_NOW_MESSAGE, confirmLabel: ReportReviewText.SEND_NOW });
    if (sure && (await this.#settle(() => sendClassReportNow(this.classId, this.month, report.version)))) toast.success(ReportReviewText.SENT_DONE);
  }

  async resend() {
    if (!this.report?.can_resend) return;
    if (await this.#settle(() => resendClassReportNotices(this.classId, this.month))) toast.success(ReportReviewText.RESENT_DONE);
  }

  openRevision() {
    this.comment = "";
    this.refusal = null;
    this.asking = true;
  }

  closeRevision() {
    this.asking = false;
  }

  setComment(value: string) {
    this.comment = value;
  }

  async requestRevision() {
    const report = this.report;
    if (!report?.can_review || !this.stage || !this.canRequestRevision) return;
    const stage = this.stage;
    await this.#settle(() => decideClassReport(this.classId, this.month, stage, { command: ClassReportCommand.REQUEST_REVISION, comment: this.comment.trim(), expected_version: report.version }));
  }

  // A change that went through is the report as it is now; a conflict loads it again; any other refusal says why.
  async #settle(run: () => ReturnType<typeof submitClassReport>): Promise<boolean> {
    this.saving = true;
    this.refusal = null;
    const result = await run();
    this.saving = false;
    if (result.status === LoadStatus.OK) {
      this.report = result.data;
      this.asking = false;
      this.changes += 1;
      return true;
    }
    if (result.status === LoadStatus.CONFLICT) {
      toast.error(ReportReviewText.CONFLICT);
      this.asking = false;
      await this.load();
      this.changes += 1;
      return false;
    }
    const message = "message" in result ? result.message : ReportReviewText.REFUSED;
    this.refusal = message;
    toast.error(message);
    return false;
  }
}
