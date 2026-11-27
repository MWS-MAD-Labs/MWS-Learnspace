import { fetchReport, fetchStudentReports, setReportNarrative } from "#lib/api/iep-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepReportQuery } from "#lib/constants/api.ts";
import { IepMidText, ToastMessage } from "#lib/constants/copy.ts";
import { IepReportType } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { cleanPoints, draftRecommendations, samePoints } from "#lib/utils/iep-narrative.ts";
import { draftGoalNote, midGoalRows } from "#lib/utils/iep-mid.ts";
import { reportWeekNotes } from "#lib/utils/iep-report.ts";
import { goalNoteSchema, reportRecommendationsSchema, type IepReport, type IepReportItem } from "#lib/validation/iep-report.ts";
import { mayReplace } from "./iep-draft-confirm.ts";
import { toast } from "./toast.svelte.ts";

// What is being written in the mid semester report: the note of one goal, or the recommendations for the parents.
export type MidPart = { kind: "goal"; goalId: string } | { kind: "recommendations" };

// State of the mid semester of a student as a document: the report the system made from the months, and what the SE teacher writes over it.
export class IepMidSemesterState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  // The reports of the student, for the months to find theirs.
  items = $state<IepReportItem[]>([]);
  report = $state<IepReport | null>(null);
  part = $state<MidPart | null>(null);
  note = $state("");
  recommendations = $state<string[]>([]);
  saving = $state(false);
  refusal = $state<string | null>(null);
  #request = 0;

  readonly maxNote = LIMITS.IEP_GOAL_NOTE_MAX;
  readonly maxRecommendation = LIMITS.IEP_RECOMMENDATION_MAX;

  constructor(readonly studentId: string) {}

  get editing(): boolean {
    return this.part !== null;
  }

  // The notes are written while the report has not gone to review, by the one who writes the IEP.
  get canEdit(): boolean {
    return this.report?.can_edit_narrative === true;
  }

  noteOf(goalId: string): string {
    return this.report?.current.snapshot.goal_notes?.find((item) => item.goal_id === goalId)?.text ?? "";
  }

  get savedRecommendations(): string[] {
    return this.report?.current.snapshot.recommendations ?? [];
  }

  isWriting(goalId: string): boolean {
    return this.part?.kind === "goal" && this.part.goalId === goalId;
  }

  // Save is on only when what is written differs from what was saved and the limits hold.
  get canSave(): boolean {
    if (!this.part || this.saving) return false;
    if (this.part.kind === "goal") return this.note.trim() !== this.noteOf(this.part.goalId).trim() && goalNoteSchema.safeParse(this.note).success;
    return !samePoints(this.recommendations, this.savedRecommendations) && reportRecommendationsSchema.safeParse(cleanPoints(this.recommendations)).success;
  }

  // `reportId` is the report chosen in the card beside the page; without one the latest report of the middle of the semester is read.
  async load(reportId: string | null = null) {
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    this.part = null;
    const list = await fetchStudentReports(this.studentId, { [IepReportQuery.SIZE]: "100" });
    if (request !== this.#request) return;
    if (list.status !== LoadStatus.OK) {
      this.status = list.status;
      return;
    }
    this.items = list.data.items;
    const mids = list.data.items.filter((item) => item.report_type === IepReportType.MID_SEMESTER).sort((a, b) => b.period_start.localeCompare(a.period_start));
    const found = mids.find((item) => item.id === reportId) ?? mids[0];
    const detail = found ? await fetchReport(found.id) : null;
    if (request !== this.#request) return;
    if (detail && detail.status !== LoadStatus.OK) {
      this.status = detail.status;
      return;
    }
    this.report = detail ? detail.data : null;
    this.status = LoadStatus.OK;
  }

  edit(part: MidPart) {
    if (!this.canEdit) return;
    this.part = part;
    this.refusal = null;
    if (part.kind === "goal") this.note = this.noteOf(part.goalId);
    else this.recommendations = [...this.savedRecommendations];
  }

  cancel() {
    this.part = null;
    this.refusal = null;
  }

  // A first draft from how the goal went over the months, which asks before it replaces what is written.
  async draftNote() {
    const snapshot = this.report?.current.snapshot;
    if (!snapshot || this.part?.kind !== "goal") return;
    const goalId = this.part.goalId;
    const row = midGoalRows(snapshot).find((item) => item.id === goalId);
    if (!row || !(await mayReplace(this.note.trim() !== ""))) return;
    this.note = draftGoalNote(row).slice(0, this.maxNote);
  }

  async fillRecommendations() {
    const snapshot = this.report?.current.snapshot;
    if (!snapshot || !(await mayReplace(cleanPoints(this.recommendations).length > 0))) return;
    this.recommendations = draftRecommendations(reportWeekNotes(snapshot));
  }

  async save() {
    if (!this.report || !this.part || !this.canSave) return;
    const snapshot = this.report.current.snapshot;
    const goalId = this.part.kind === "goal" ? this.part.goalId : null;
    // Everything the report holds is sent with the one thing that changed, so nothing else is lost.
    const notes = (snapshot.goal_notes ?? []).filter((item) => item.goal_id !== goalId);
    const text = this.note.trim();
    const goal_notes = goalId && text !== "" ? [...notes, { goal_id: goalId, text }] : notes;
    const recommendations = this.part.kind === "recommendations" ? cleanPoints(this.recommendations) : (snapshot.recommendations ?? []);
    this.saving = true;
    const result = await setReportNarrative(this.report.id, { expected_version: this.report.version, narrative: snapshot.narrative ?? "", recommendations, goal_notes });
    this.saving = false;
    switch (result.status) {
      case LoadStatus.OK:
        this.report = result.data;
        this.part = null;
        toast.success(IepMidText.SAVED);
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
