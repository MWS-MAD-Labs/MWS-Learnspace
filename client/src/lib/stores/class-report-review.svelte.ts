import { fetchClassReport, resendClassReportNotices, sendClassReportNow } from "#lib/api/class-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { ReportReviewText } from "#lib/constants/class-report.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import type { ApiResult } from "#lib/api/academic-api.ts";
import type { ChangeResult } from "#lib/api/change-result.ts";
import type { ClassReport } from "#lib/validation/class-report.ts";

// What the review needs of a report, whichever report it is.
export type ReviewedReport = Pick<ClassReport, "status" | "version" | "can_resend" | "reviews" | "delivery">;

// How the review reaches the report it is for: the monthly report by its month, the Mid Semester report by its semester. The sending to the guardians is only
// for a report that has one.
export type ReviewDriver = {
  load: (classId: string, key: string) => Promise<ApiResult<ReviewedReport>>;
  sendNow?: (classId: string, key: string, version: number) => Promise<ChangeResult<ReviewedReport>>;
  resend?: (classId: string, key: string) => Promise<ChangeResult<ReviewedReport>>;
};

const monthlyDriver: ReviewDriver = {
  load: (classId, key) => fetchClassReport(classId, key),
  sendNow: (classId, key, version) => sendClassReportNow(classId, key, version),
  resend: (classId, key) => resendClassReportNotices(classId, key),
};

// The approved monthly report of one class and month as it goes to the guardians: sending it now, and the notices again. The pages that show what the report says
// read `changes` and load again when it moves.
export class ClassReportReviewState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  report = $state<ReviewedReport | null>(null);
  saving = $state(false);
  refusal = $state<string | null>(null);
  changes = $state(0);

  classId = "";
  // The month of a monthly report, or the semester of a Mid Semester one.
  month = "";

  constructor(private readonly driver: ReviewDriver = monthlyDriver) {}

  // The report of another class or month is looked at: what was read of the one before is dropped, and the new one is read.
  async point(classId: string, month: string) {
    if (classId === this.classId && month === this.month) return;
    this.classId = classId;
    this.month = month;
    this.report = null;
    this.status = LoadStatus.LOADING;
    await this.load();
  }

  async load() {
    const result = await this.driver.load(this.classId, this.month);
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.report = result.data;
    this.status = LoadStatus.OK;
  }

  // Sending the approved report to the guardians now; it asks first, as the guardians are told by mail.
  async sendNow() {
    const report = this.report;
    if (!report?.delivery?.can_send || !this.driver.sendNow) return;
    const sure = await confirm.ask({ title: ReportReviewText.SEND_NOW_TITLE, message: ReportReviewText.SEND_NOW_MESSAGE, confirmLabel: ReportReviewText.SEND_NOW });
    if (sure) {
      const result = await this.#settleResult(() => this.driver.sendNow!(this.classId, this.month, report.version));
      if (result?.delivery?.notice_failed) toast.error(ReportReviewText.SENT_WITH_FAILURES);
      else if (result?.delivery?.notice_waiting) toast.info(ReportReviewText.SENT_PORTAL_CLOSED);
      else if (result) toast.success(ReportReviewText.SENT_DONE);
    }
  }

  async resend() {
    if (!this.report?.can_resend || !this.driver.resend) return;
    const result = await this.#settleResult(() => this.driver.resend!(this.classId, this.month));
    if (result?.delivery?.notice_failed) toast.error(ReportReviewText.RESENT_WITH_FAILURES);
    else if (result) toast.success(ReportReviewText.RESENT_DONE);
  }

  // A change that went through is the report as it is now; a conflict loads it again; any other refusal says why.
  async #settleResult(run: () => Promise<ChangeResult<ReviewedReport>>): Promise<ReviewedReport | null> {
    this.saving = true;
    this.refusal = null;
    const result = await run();
    this.saving = false;
    if (result.status === LoadStatus.OK) {
      this.report = result.data;
      this.changes += 1;
      return result.data;
    }
    if (result.status === LoadStatus.CONFLICT) {
      toast.error(ReportReviewText.CONFLICT);
      await this.load();
      this.changes += 1;
      return null;
    }
    const message = "message" in result ? result.message : ReportReviewText.REFUSED;
    this.refusal = message;
    toast.error(message);
    return null;
  }
}
