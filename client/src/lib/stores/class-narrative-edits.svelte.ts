import { fetchCustomEdits, resetCustomEdit, saveCustomEdit } from "#lib/api/class-narrative-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { ClassNarrativeText, NARRATIVE_PART_LABEL, NarrativeKind, NarrativePart, SUMMARY_KEY } from "#lib/constants/class-narrative.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { classTextOf, editCounts, editPartsOf, editProblem, existingEdit, needsSubject, partCountLabel, subjectIdOf } from "#lib/utils/class-narrative-edits.ts";
import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
import type { CustomEdit } from "#lib/validation/class-narrative.ts";

// The parts written for one student on its own with the narrative of the class, on a page of their own: one part at a time in the form, picked by
// student and part. A student and part that already have words bring them in; the first part written is shown when the page opens.
export class ClassNarrativeEditsState {
  rows = $state<CustomEdit[]>([]);
  studentId = $state("");
  subjectId = $state("");
  field = $state<NarrativePart | "">("");
  text = $state("");
  reason = $state("");
  working = $state(false);
  // The form shows a part: one picked, or a new one after Add.
  open = $state(false);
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
    if (!this.open && this.rows[0]) this.show(this.rows[0]);
  }

  // The students, each with how many parts of their own they have.
  get studentOptions() {
    const counts = editCounts(this.rows);
    const options = this.narrative.students.map((row) => {
      const count = counts.get(row.id) ?? 0;
      return count > 0 ? { value: row.id, label: row.full_name, tone: "neutral" as const, hint: partCountLabel(count) } : { value: row.id, label: row.full_name };
    });
    return options.length > 0 ? options : [{ value: "", label: ClassNarrativeText.EDIT_NONE }];
  }

  // The parts of the chosen subject, marked where the chosen student already has words of their own.
  get partChoices() {
    const options = this.parts.map((part) => (existingEdit(this.rows, this.subjects, { studentId: this.studentId, subjectId: this.subjectId, field: part }) ? { value: part, label: NARRATIVE_PART_LABEL[part], tone: "neutral" as const, hint: ClassNarrativeText.EDIT_HAS } : { value: part, label: NARRATIVE_PART_LABEL[part] }));
    return options.length > 0 ? options : [{ value: "", label: ClassNarrativeText.EDIT_NONE }];
  }

  // What the class gets for the chosen part, which the words written here replace for the student.
  get classText() {
    if (this.studentId === "" || this.field === "") return "";
    return classTextOf(this.narrative.draft(needsSubject(this.kind, this.field) ? this.subjectId : SUMMARY_KEY), this.studentId, this.field);
  }

  get studentName() {
    return this.narrative.students.find((row) => row.id === this.studentId)?.full_name ?? "";
  }

  // The words differ from what is written for the part (or from nothing, for a new one): Cancel then has something to undo.
  get changed() {
    const existing = this.existing;
    return existing ? this.text !== existing.text || this.reason !== existing.reason : this.text !== "" || this.reason !== "";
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

  // The part whose words are in the form, so moving off it empties the form and words typed for a new part stay.
  private shown: string | null = null;

  // Choosing a student and part brings in the words already written for them.
  private fill() {
    const existing = this.existing;
    if (existing) {
      this.text = existing.text;
      this.reason = existing.reason;
    } else if (this.shown !== null) {
      this.text = "";
      this.reason = "";
    }
    this.shown = existing?.id ?? null;
  }

  chooseStudent(studentId: string) {
    this.studentId = studentId;
    this.fill();
  }

  choosePart(field: NarrativePart | "") {
    this.field = field;
    this.fill();
  }

  show(part: CustomEdit) {
    this.shown = part.id;
    this.studentId = part.student.id;
    this.subjectId = subjectIdOf(this.subjects, part.subject_name) ?? "";
    this.field = part.field as NarrativePart;
    this.text = part.text;
    this.reason = part.reason;
    this.open = true;
  }

  openForm() {
    this.shown = null;
    this.studentId = this.narrative.students[0]?.id ?? "";
    this.subjectId = this.kind === NarrativeKind.MONTHLY ? "" : (this.subjects.find((subject) => subject.can_write)?.subject_id ?? this.subjects[0]?.subject_id ?? "");
    this.field = this.parts[0] ?? "";
    this.text = "";
    this.reason = "";
    this.open = true;
    this.fill();
  }

  // Cancel puts back the words written for the part, or empties a new one.
  revert() {
    const existing = this.existing;
    this.text = existing?.text ?? "";
    this.reason = existing?.reason ?? "";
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
    toast.success(this.existing ? ClassNarrativeText.EDIT_UPDATED : ClassNarrativeText.EDIT_SAVED);
    await this.load();
    this.fill();
  }

  async reset(edit: CustomEdit) {
    if (!(await confirm.ask({ title: ClassNarrativeText.EDIT_RESET_TITLE, message: ClassNarrativeText.EDIT_RESET_MESSAGE, confirmLabel: ClassNarrativeText.EDIT_RESET }))) return;
    const subjectId = subjectIdOf(this.subjects, edit.subject_name);
    const result = await resetCustomEdit(this.classId, this.key, edit.student.id, { field: edit.field, ...(subjectId ? { subject_id: subjectId } : {}) }, this.kind);
    if (result.status !== LoadStatus.OK) return void toast.error("message" in result ? result.message : ClassNarrativeText.FAILED);
    toast.success(ClassNarrativeText.EDIT_RESET_DONE);
    this.open = false;
    this.text = "";
    this.reason = "";
    await this.load();
  }

  // Remove gives the part shown back to the narrative.
  async remove() {
    const existing = this.existing;
    if (existing) await this.reset(existing);
  }
}
