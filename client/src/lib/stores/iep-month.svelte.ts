import { fetchReport, fetchStudentReports, setReportNarrative } from "#lib/api/iep-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepReportQuery } from "#lib/constants/api.ts";
import { IepMonthSectionText, ToastMessage } from "#lib/constants/copy.ts";
import { IepReportStatus, IepReportType } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { reportNarrativeSchema, reportRecommendationsSchema, type IepReport, type IepReportItem } from "#lib/validation/iep-report.ts";
import { cleanPoints, draftObservation, draftRecommendations, samePoints } from "#lib/utils/iep-narrative.ts";
import { reportWeekNotes } from "#lib/utils/iep-report.ts";
import { mayReplace } from "./iep-draft-confirm.ts";
import { toast } from "./toast.svelte.ts";

// State of one month of the IEP of a student as a document: the monthly report the system made from the approved weekly reports, with
// what the SE teacher writes over it.
export type MonthPart = "narrative" | "recommendations";

export class IepMonthState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  // The reports of the student, for the weeks of the month to find theirs.
  items = $state<IepReportItem[]>([]);
  report = $state<IepReport | null>(null);
  editing = $state(false);
  // Which section is being written: the descriptive observation, or the recommendations for the parents. Both are saved together.
  part = $state<MonthPart>("narrative");
  narrative = $state("");
  recommendations = $state<string[]>([]);
  saving = $state(false);
  refusal = $state<string | null>(null);
  #request = 0;

  readonly maxNarrative = LIMITS.IEP_NARRATIVE_MAX;
  readonly maxRecommendation = LIMITS.IEP_RECOMMENDATION_MAX;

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

  get savedRecommendations(): string[] {
    return this.report?.current.snapshot.recommendations ?? [];
  }

  // Save is on only when the words or the points differ from what was saved and the limits hold.
  get canSave(): boolean {
    const changed = this.narrative.trim() !== this.saved.trim() || !samePoints(this.recommendations, this.savedRecommendations);
    return this.editing && !this.saving && changed && reportNarrativeSchema.safeParse(this.narrative).success && reportRecommendationsSchema.safeParse(cleanPoints(this.recommendations)).success;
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

  edit(part: MonthPart = "narrative") {
    if (!this.canEdit) return;
    this.part = part;
    this.narrative = this.saved;
    this.recommendations = [...this.savedRecommendations];
    this.refusal = null;
    this.editing = true;
  }

  cancel() {
    this.editing = false;
    this.refusal = null;
  }

  // A first draft made from the notes of the weeks of the month, which asks before it replaces what is written.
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

  async save() {
    if (!this.report || !this.canSave) return;
    this.saving = true;
    const result = await setReportNarrative(this.report.id, { expected_version: this.report.version, narrative: this.narrative.trim(), recommendations: cleanPoints(this.recommendations) });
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
