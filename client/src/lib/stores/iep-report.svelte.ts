import type { ChangeResult } from "#lib/api/change-result.ts";
import { decideReport, setReportNarrative, fetchGuardianPreview, resendReportNotices, fetchReport, fetchReportPublications, publishReport, setReportDelivery, submitReport } from "#lib/api/iep-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepDeliveryText, IepPublishText, IepReportFormText, IepReportText, ToastMessage } from "#lib/constants/copy.ts";
import { IepDeliveryAction, IepReviewCommand } from "#lib/constants/iep.ts";
import { schoolToday } from "./attendance-day.svelte.ts";
import { addDays } from "#lib/utils/school-date.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { stageOfStatus } from "#lib/utils/iep-report.ts";
import { reportNarrativeSchema } from "#lib/validation/iep-report.ts";
import type { GuardianPreview, IepPublicationList, IepReport } from "#lib/validation/iep-report.ts";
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

  async publish() {
    if (!this.report?.can_publish || this.saving) return;
    const sure = await confirm.ask({ title: IepPublishText.CONFIRM_TITLE, message: IepPublishText.CONFIRM_MESSAGE, confirmLabel: IepPublishText.PUBLISH });
    if (!sure) return;
    this.saving = true;
    const result = await publishReport(this.reportId, this.#reviewed());
    this.saving = false;
    if (await this.#settle(result, IepPublishText.DONE)) await this.#loadPublications();
  }

  // ---- The narrative of a month or a semester

  narrative = $state("");
  editingNarrative = $state(false);
  readonly maxNarrative = LIMITS.IEP_NARRATIVE_MAX;

  get savedNarrative(): string {
    return this.report?.current.snapshot.narrative ?? "";
  }

  // Save is on only when the text differs from what was saved and the limits hold.
  get canSaveNarrative(): boolean {
    return this.editingNarrative && !this.saving && this.narrative.trim() !== this.savedNarrative.trim() && reportNarrativeSchema.safeParse(this.narrative).success;
  }

  editNarrative() {
    if (!this.report?.can_edit_narrative) return;
    this.narrative = this.savedNarrative;
    this.editingNarrative = true;
  }

  cancelNarrative() {
    this.editingNarrative = false;
    this.narrative = this.savedNarrative;
  }

  async saveNarrative() {
    if (!this.report || !this.canSaveNarrative) return;
    this.saving = true;
    const result = await setReportNarrative(this.reportId, { expected_version: this.report.version, narrative: this.narrative.trim() });
    this.saving = false;
    if (await this.#settle(result, IepReportText.NARRATIVE_SAVED)) this.editingNarrative = false;
  }

  async resendEmail() {
    if (!this.report?.can_resend || this.saving) return;
    this.saving = true;
    const result = await resendReportNotices(this.reportId);
    this.saving = false;
    if (await this.#settle(result, IepDeliveryText.RESEND_DONE)) await this.#loadPublications();
  }

  // ---- Delivery to the guardians

  // What the guardians will read, looked at by the staff before it goes.
  preview = $state<GuardianPreview | null>(null);
  previewFailed = $state(false);

  async loadPreview() {
    this.previewFailed = false;
    this.preview = null;
    const result = await fetchGuardianPreview(this.reportId);
    if (result.status === LoadStatus.OK) this.preview = result.data;
    else this.previewFailed = true;
  }

  scheduling = $state(false);
  sendOn = $state("");

  async sendNow() {
    if (!this.report?.delivery?.can_manage || this.saving) return;
    const sure = await confirm.ask({ title: IepPublishText.CONFIRM_TITLE, message: IepPublishText.CONFIRM_MESSAGE, confirmLabel: IepDeliveryText.SEND_NOW });
    if (!sure) return;
    this.saving = true;
    const result = await setReportDelivery(this.reportId, { expected_version: this.report.version, action: IepDeliveryAction.SEND_NOW });
    this.saving = false;
    if (await this.#settle(result, IepDeliveryText.SENT_DONE)) await this.#loadPublications();
  }

  async hold() {
    if (!this.report?.delivery?.can_manage || this.saving) return;
    this.saving = true;
    const result = await setReportDelivery(this.reportId, { expected_version: this.report.version, action: IepDeliveryAction.HOLD });
    this.saving = false;
    await this.#settle(result, IepDeliveryText.HELD_DONE);
  }

  openSchedule() {
    this.sendOn = this.report?.delivery?.send_on ?? schoolToday();
    this.refusal = null;
    this.scheduling = true;
  }

  closeSchedule() {
    this.scheduling = false;
  }

  // The day is today or later, and no later than the server holds.
  readonly maxSendOn = $derived(addDays(schoolToday(), LIMITS.IEP_DELIVERY_DAYS_MAX));
  get canSchedule(): boolean {
    return this.sendOn >= schoolToday() && this.sendOn <= this.maxSendOn && !this.saving;
  }

  async schedule() {
    if (!this.report?.delivery?.can_manage || !this.canSchedule) return;
    this.saving = true;
    const result = await setReportDelivery(this.reportId, { expected_version: this.report.version, action: IepDeliveryAction.SCHEDULE, send_on: this.sendOn });
    this.saving = false;
    if (await this.#settle(result, IepDeliveryText.SCHEDULED_DONE)) this.closeSchedule();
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
