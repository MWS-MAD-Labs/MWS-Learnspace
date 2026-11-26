import type { ChangeResult } from "#lib/api/change-result.ts";
import { decideReport, setReportNarrative, fetchGuardianPreview, resendReportNotices, fetchReport, fetchReportPublications, publishReport, setReportDelivery, submitReport } from "#lib/api/iep-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepDeliveryText, IepPublishText, IepReportFormText, IepReportText, ToastMessage } from "#lib/constants/copy.ts";
import { IepDeliveryAction, IepReviewCommand, type IepRevisionTarget } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { reportWeekNotes, stageOfStatus } from "#lib/utils/iep-report.ts";
import { reportNarrativeSchema, reportRecommendationsSchema } from "#lib/validation/iep-report.ts";
import { cleanPoints, draftObservation, draftRecommendations, samePoints } from "#lib/utils/iep-narrative.ts";
import { mayReplace } from "./iep-draft-confirm.ts";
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
  recommendations = $state<string[]>([]);
  editingNarrative = $state(false);
  readonly maxNarrative = LIMITS.IEP_NARRATIVE_MAX;
  readonly maxRecommendation = LIMITS.IEP_RECOMMENDATION_MAX;
  readonly maxRecommendations = LIMITS.IEP_RECOMMENDATIONS_MAX;

  get savedNarrative(): string {
    return this.report?.current.snapshot.narrative ?? "";
  }

  get savedRecommendations(): string[] {
    return this.report?.current.snapshot.recommendations ?? [];
  }

  // Save is on only when the words or the points differ from what was saved and the limits hold.
  get canSaveNarrative(): boolean {
    const changed = this.narrative.trim() !== this.savedNarrative.trim() || !samePoints(this.recommendations, this.savedRecommendations);
    return this.editingNarrative && !this.saving && changed && reportNarrativeSchema.safeParse(this.narrative).success && reportRecommendationsSchema.safeParse(cleanPoints(this.recommendations)).success;
  }

  editNarrative() {
    if (!this.report?.can_edit_narrative) return;
    this.narrative = this.savedNarrative;
    this.recommendations = [...this.savedRecommendations];
    this.editingNarrative = true;
  }

  cancelNarrative() {
    this.editingNarrative = false;
    this.narrative = this.savedNarrative;
    this.recommendations = [...this.savedRecommendations];
  }

  // A first draft of the words and of the points for the parents, made from the notes of the weeks of the report.
  async draftObservation() {
    const snapshot = this.report?.current.snapshot;
    if (!snapshot || !(await mayReplace(this.narrative.trim() !== ""))) return;
    this.narrative = draftObservation(reportWeekNotes(snapshot));
  }

  async fillRecommendations() {
    const snapshot = this.report?.current.snapshot;
    if (!snapshot || !(await mayReplace(cleanPoints(this.recommendations).length > 0))) return;
    this.recommendations = draftRecommendations(reportWeekNotes(snapshot));
  }

  async saveNarrative() {
    if (!this.report || !this.canSaveNarrative) return;
    this.saving = true;
    const result = await setReportNarrative(this.reportId, { expected_version: this.report.version, narrative: this.narrative.trim(), recommendations: cleanPoints(this.recommendations) });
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

  async sendNow() {
    if (!this.report?.delivery?.can_send || this.saving) return;
    const sure = await confirm.ask({ title: IepPublishText.CONFIRM_TITLE, message: IepPublishText.CONFIRM_MESSAGE, confirmLabel: IepDeliveryText.SEND_NOW });
    if (!sure) return;
    this.saving = true;
    const result = await setReportDelivery(this.reportId, { expected_version: this.report.version, action: IepDeliveryAction.SEND_NOW });
    this.saving = false;
    if (await this.#settle(result, IepDeliveryText.SENT_DONE)) await this.#loadPublications();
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

  // A revision of a weekly report field by field: what to put right in each, and a general note that may stay empty.
  async requestItems(items: { target: IepRevisionTarget; ref?: string; comment: string }[], note: string): Promise<boolean> {
    const stage = this.stage;
    if (!this.report?.can_review || !stage || this.saving) return false;
    this.saving = true;
    const result = await decideReport(this.reportId, stage, { command: IepReviewCommand.REQUEST_REVISION, ...(note === "" ? {} : { comment: note }), items, ...this.#reviewed() });
    this.saving = false;
    return this.#settle(result, IepReportText.REVISION_DONE);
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
