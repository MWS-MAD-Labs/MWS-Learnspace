import { fetchCustomEdits, resetCustomEdit, reviewCustomEdits, reviseCustomEdits, saveCustomEdit } from "#lib/api/class-narrative-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { ClassNarrativeText, NARRATIVE_PART_LABEL, NarrativeKind, NarrativePart } from "#lib/constants/class-narrative.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { editPartsOf, editProblem, needsSubject, subjectIdOf } from "#lib/utils/class-narrative-edits.ts";
import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
import type { CustomEdit } from "#lib/validation/class-narrative.ts";

// The parts written for one student on its own once the narrative is approved: the form to write one, and the ones the editor has not looked at.
export class ClassNarrativeEditsState {
  pending = $state<CustomEdit[]>([]);
  studentId = $state("");
  subjectId = $state("");
  field = $state<NarrativePart | "">("");
  text = $state("");
  reason = $state("");
  working = $state(false);
  // The part the editor is sending back, and why.
  revising = $state<CustomEdit | null>(null);
  comment = $state("");
  refusal = $state<string | null>(null);
  readonly maxComment = LIMITS.REPORT_COMMENT_MAX;
  readonly maxReason = LIMITS.NARRATIVE_CUSTOM_REASON_MAX;

  constructor(
    private readonly classId: string,
    private readonly key: string,
    private readonly narrative: ClassNarrativeState,
  ) {}

  get kind(): NarrativeKind {
    return this.narrative.kind;
  }

  get subjects() {
    return this.narrative.narrative?.subjects ?? [];
  }

  // The parts the chosen subject can be changed in, for the kind of report.
  get parts() {
    return editPartsOf(this.kind, this.subjects.find((subject) => subject.subject_id === this.subjectId));
  }

  get partOptions() {
    return this.parts.map((part) => ({ value: part, label: NARRATIVE_PART_LABEL[part] }));
  }

  // Why Save for Student does nothing yet, or null when it may.
  get problem() {
    return editProblem({ studentId: this.studentId, subjectId: this.subjectId, field: this.field, text: this.text, reason: this.reason, kind: this.kind });
  }

  async load() {
    const result = await fetchCustomEdits(this.classId, this.key, this.kind);
    this.pending = result.status === LoadStatus.OK ? result.data : [];
  }

  pick(subjectId: string) {
    this.subjectId = subjectId;
    if (this.field !== "" && !this.parts.includes(this.field)) this.field = "";
  }

  async save() {
    if (this.problem !== null || this.field === "") return;
    this.working = true;
    const result = await saveCustomEdit(this.classId, this.key, this.studentId, { field: this.field, ...(needsSubject(this.kind, this.field) && this.subjectId !== "" ? { subject_id: this.subjectId } : {}), text: this.text.trim(), reason: this.reason.trim() }, this.kind);
    this.working = false;
    if (result.status !== LoadStatus.OK) return void toast.error("message" in result ? result.message : ClassNarrativeText.FAILED);
    toast.success(ClassNarrativeText.EDIT_SAVED);
    this.text = "";
    this.reason = "";
    await this.load();
  }

  async reset(edit: CustomEdit) {
    if (!(await confirm.ask({ title: ClassNarrativeText.EDIT_RESET_TITLE, message: ClassNarrativeText.EDIT_RESET_MESSAGE, confirmLabel: ClassNarrativeText.EDIT_RESET }))) return;
    const subjectId = subjectIdOf(this.subjects, edit.subject_name);
    const result = await resetCustomEdit(this.classId, this.key, edit.student.id, { field: edit.field, ...(subjectId ? { subject_id: subjectId } : {}) }, this.kind);
    if (result.status !== LoadStatus.OK) return void toast.error("message" in result ? result.message : ClassNarrativeText.FAILED);
    toast.success(ClassNarrativeText.EDIT_RESET_DONE);
    await this.load();
  }

  get canRevise() {
    return !this.working && this.comment.trim().length > 0;
  }

  openRevise(edit: CustomEdit) {
    this.revising = edit;
    this.comment = "";
    this.refusal = null;
  }

  closeRevise() {
    this.revising = null;
  }

  async submitRevise() {
    const edit = this.revising;
    if (!edit || !this.canRevise) return;
    this.working = true;
    const result = await reviseCustomEdits(this.classId, this.key, [edit.id], this.comment.trim(), this.kind);
    this.working = false;
    if (result.status !== LoadStatus.OK) return void (this.refusal = "message" in result ? result.message : ClassNarrativeText.FAILED);
    toast.success(ClassNarrativeText.EDIT_REVISED);
    this.revising = null;
    await this.load();
    await this.narrative.load();
  }

  async reviewAll() {
    if (this.pending.length === 0) return;
    this.working = true;
    const result = await reviewCustomEdits(this.classId, this.key, this.pending.map((row) => row.id), this.kind);
    this.working = false;
    if (result.status !== LoadStatus.OK) return void toast.error("message" in result ? result.message : ClassNarrativeText.FAILED);
    toast.success(ClassNarrativeText.EDIT_REVIEWED_DONE);
    await this.load();
  }
}
