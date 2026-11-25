import { fetchReport, fetchStudentReports, setReportNarrative } from "#lib/api/iep-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepReportQuery } from "#lib/constants/api.ts";
import { IepMonthSectionText, ToastMessage } from "#lib/constants/copy.ts";
import { IepReportStatus, IepReportType } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { reportNarrativeSchema, type IepReport, type IepReportItem } from "#lib/validation/iep-report.ts";
import { toast } from "./toast.svelte.ts";

// State of one month of the IEP of a student as a document: the monthly report the system made from the approved weekly reports, with
// what the SE teacher writes over it.
export class IepMonthState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  // The reports of the student, for the weeks of the month to find theirs.
  items = $state<IepReportItem[]>([]);
  report = $state<IepReport | null>(null);
  editing = $state(false);
  narrative = $state("");
  saving = $state(false);
  refusal = $state<string | null>(null);
  #request = 0;

  readonly maxNarrative = LIMITS.IEP_NARRATIVE_MAX;

  constructor(
    readonly studentId: string,
    private readonly mayWrite: () => boolean,
  ) {}

  // The narrative is written while the report has not gone to review.
  get canEdit(): boolean {
    return this.mayWrite() && this.report !== null && (this.report.status === IepReportStatus.GENERATED || this.report.status === IepReportStatus.REVISION_REQUESTED);
  }

  get saved(): string {
    return this.report?.current.snapshot.narrative ?? "";
  }

  // Save is on only when the text differs from what was saved.
  get canSave(): boolean {
    return this.editing && !this.saving && this.narrative.trim() !== this.saved.trim() && reportNarrativeSchema.safeParse(this.narrative).success;
  }

  async load(month: string) {
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    this.editing = false;
    const list = await fetchStudentReports(this.studentId, { [IepReportQuery.SIZE]: "100" });
    if (request !== this.#request) return;
    if (list.status !== LoadStatus.OK) {
      this.status = list.status;
      return;
    }
    this.items = list.data.items;
    const found = list.data.items.find((item) => item.report_type === IepReportType.MONTHLY && item.period_start.startsWith(month));
    const detail = found ? await fetchReport(found.id) : null;
    if (request !== this.#request) return;
    if (detail && detail.status !== LoadStatus.OK) {
      this.status = detail.status;
      return;
    }
    this.report = detail ? detail.data : null;
    this.status = LoadStatus.OK;
  }

  edit() {
    if (!this.canEdit) return;
    this.narrative = this.saved;
    this.refusal = null;
    this.editing = true;
  }

  cancel() {
    this.editing = false;
    this.refusal = null;
  }

  async save() {
    if (!this.report || !this.canSave) return;
    this.saving = true;
    const result = await setReportNarrative(this.report.id, { expected_version: this.report.version, narrative: this.narrative.trim() });
    this.saving = false;
    switch (result.status) {
      case LoadStatus.OK:
        this.report = result.data;
        this.editing = false;
        toast.success(IepMonthSectionText.SAVED);
        return;
      case LoadStatus.INVALID:
      case LoadStatus.CONFLICT:
        this.refusal = result.message;
        toast.error(result.message);
        return;
      case LoadStatus.REDIRECTING:
        return;
      default:
        toast.error(ToastMessage.FAILED);
    }
  }
}
