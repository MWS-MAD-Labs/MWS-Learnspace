import { fetchCustomEdits, resetCustomEdit, saveCustomEdit } from "#lib/api/class-narrative-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { ClassNarrativeText, NARRATIVE_PART_LABEL, NarrativeKind, NarrativePart } from "#lib/constants/class-narrative.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { editPartsOf, editProblem, editsByStudent, existingEdit, needsSubject, subjectIdOf, type StudentEdits } from "#lib/utils/class-narrative-edits.ts";
import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
import type { CustomEdit } from "#lib/validation/class-narrative.ts";

// The parts written for one student on its own with the narrative of the class: the form to write one, and the ones written so far.
export class ClassNarrativeEditsState {
  rows = $state<CustomEdit[]>([]);
  studentId = $state("");
  subjectId = $state("");
  field = $state<NarrativePart | "">("");
  text = $state("");
  reason = $state("");
  working = $state(false);
  // The form to write a part is open.
  open = $state(false);
  // The part being changed, when the form was opened from one; its student, subject and part stay as they are.
  editing = $state<CustomEdit | null>(null);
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
    this.rows = result.status === LoadStatus.OK ? result.data : [];
  }

  // The part already written for the student, subject and part chosen, if any.
  get existing() {
    return existingEdit(this.rows, this.subjects, { studentId: this.studentId, subjectId: this.subjectId, field: this.field });
  }

  // Save does something: the part is new, or its text or reason differs from what is written.
  get canSave() {
    const existing = this.existing;
    return this.problem === null && !this.working && (existing === null || this.text.trim() !== existing.text || this.reason.trim() !== existing.reason);
  }

  // Choosing a student and part that already have words brings them into the form, to change.
  private fill() {
    const existing = this.editing ? null : this.existing;
    if (!existing) return;
    this.text = existing.text;
    this.reason = existing.reason;
  }

  chooseStudent(studentId: string) {
    this.studentId = studentId;
    this.fill();
  }

  choosePart(field: NarrativePart | "") {
    this.field = field;
    this.fill();
  }

  editPart(part: CustomEdit) {
    this.editing = part;
    this.studentId = part.student.id;
    this.subjectId = subjectIdOf(this.subjects, part.subject_name) ?? "";
    this.field = part.field as NarrativePart;
    this.text = part.text;
    this.reason = part.reason;
    this.open = true;
  }

  openForm() {
    this.editing = null;
    this.studentId = "";
    this.subjectId = "";
    this.field = "";
    this.text = "";
    this.reason = "";
    this.open = true;
  }

  closeForm() {
    this.open = false;
  }

  pick(subjectId: string) {
    this.subjectId = subjectId;
    if (this.field !== "" && !this.parts.includes(this.field)) this.field = "";
    this.fill();
  }

  async save() {
    if (!this.canSave || this.field === "") return;
    this.working = true;
    const result = await saveCustomEdit(this.classId, this.key, this.studentId, { field: this.field, ...(needsSubject(this.kind, this.field) && this.subjectId !== "" ? { subject_id: this.subjectId } : {}), text: this.text.trim(), reason: this.reason.trim() }, this.kind);
    this.working = false;
    if (result.status !== LoadStatus.OK) return void toast.error("message" in result ? result.message : ClassNarrativeText.FAILED);
    toast.success(this.editing || this.existing ? ClassNarrativeText.EDIT_UPDATED : ClassNarrativeText.EDIT_SAVED);
    this.text = "";
    this.reason = "";
    this.open = false;
    await this.load();
  }

  // One group of parts for each student who has any.
  get groups() {
    return editsByStudent(this.rows);
  }

  // Every part written for the student goes back to the narrative, after one question.
  async resetStudent(group: StudentEdits) {
    if (!(await confirm.ask({ title: ClassNarrativeText.EDIT_RESET_ALL_TITLE, message: ClassNarrativeText.EDIT_RESET_ALL_MESSAGE, confirmLabel: ClassNarrativeText.EDIT_RESET }))) return;
    for (const edit of group.parts) {
      const subjectId = subjectIdOf(this.subjects, edit.subject_name);
      const result = await resetCustomEdit(this.classId, this.key, edit.student.id, { field: edit.field, ...(subjectId ? { subject_id: subjectId } : {}) }, this.kind);
      if (result.status !== LoadStatus.OK) {
        toast.error("message" in result ? result.message : ClassNarrativeText.FAILED);
        return void (await this.load());
      }
    }
    toast.success(ClassNarrativeText.EDIT_RESET_DONE);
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
}
