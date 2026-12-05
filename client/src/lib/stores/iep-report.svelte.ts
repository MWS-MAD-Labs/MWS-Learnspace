import type { ChangeResult } from "#lib/api/change-result.ts";
import { fetchGuardianPreview, resendReportNotices, fetchReport, fetchReportPublications, publishReport, setReportDelivery } from "#lib/api/iep-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepDeliveryText, IepPublishText, IepReportText, ToastMessage } from "#lib/constants/copy.ts";
import { IepDeliveryAction } from "#lib/constants/iep.ts";
import type { GuardianPreview, IepPublicationList, IepReport } from "#lib/validation/iep-report.ts";
import { confirm } from "./confirm.svelte.ts";
import { toast } from "./toast.svelte.ts";

// State of one report: what it holds and what its viewer may do with it (publish, resend, send now). Its narrative and its review are on the
// narrative page (iep-report-narrative.svelte.ts).
export class IepReportState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  report = $state<IepReport | null>(null);
  saving = $state(false);
  publications = $state<IepPublicationList["items"]>([]);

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

  async publish() {
    if (!this.report?.can_publish || this.saving) return;
    const sure = await confirm.ask({ title: IepPublishText.CONFIRM_TITLE, message: IepPublishText.CONFIRM_MESSAGE, confirmLabel: IepPublishText.PUBLISH });
    if (!sure) return;
    this.saving = true;
    const result = await publishReport(this.reportId, this.#reviewed());
    this.saving = false;
    if (await this.#settle(result, IepPublishText.DONE)) await this.#loadPublications();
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
}
