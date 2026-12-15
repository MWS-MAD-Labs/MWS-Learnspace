import { fetchClasses, fetchClassStudents } from "#lib/api/academic-api.ts";
import { assignObservation, fetchObservationDefinitions, fetchSupportTeachers } from "#lib/api/observation-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { ObservationText, ToastMessage } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { assignMessage, assignProblem, emptyAssignForm, type AssignForm } from "#lib/utils/observation.ts";
import type { SchoolClass, Student } from "#lib/validation/academic.ts";
import type { ObservationDefinition, SupportTeacher } from "#lib/validation/observation.ts";
import { schoolToday } from "./attendance-day.svelte.ts";
import { confirm } from "./confirm.svelte.ts";
import { toast } from "./toast.svelte.ts";

// The newest published version of each key: what a coordinator may hand out.
const latestPublished = (items: readonly ObservationDefinition[]) => {
  const newest = new Map<string, ObservationDefinition>();
  for (const item of items) {
    if (!item.published) continue;
    const seen = newest.get(item.key);
    if (!seen || item.version > seen.version) newest.set(item.key, item);
  }
  return [...newest.values()].sort((left, right) => left.title.localeCompare(right.title));
};

// The dialog that hands out an observation: class, then student, then one of their support teachers.
export class ObservationAssignState {
  form = $state<AssignForm | null>(null);
  classes = $state<SchoolClass[]>([]);
  students = $state<Student[]>([]);
  teachers = $state<SupportTeacher[]>([]);
  instruments = $state<ObservationDefinition[]>([]);
  loading = $state(false);
  saving = $state(false);
  touched = $state(false);
  refusal = $state<string | null>(null);
  readonly #onassigned: () => void;
  #request = 0;

  constructor(onassigned: () => void) {
    this.#onassigned = onassigned;
  }

  readonly problem = $derived(this.form ? assignProblem(this.form, schoolToday()) : undefined);
  readonly canSave = $derived(this.form !== null && !this.problem && !this.saving);
  readonly visibleProblem = $derived(this.touched ? this.problem : undefined);
  readonly maxNotes = LIMITS.OBSERVATION_ASSIGNMENT_NOTES_MAX;
  readonly today = schoolToday();

  async open() {
    this.form = emptyAssignForm();
    this.students = [];
    this.teachers = [];
    this.touched = false;
    this.refusal = null;
    this.loading = true;
    const [classes, definitions] = await Promise.all([fetchClasses(), fetchObservationDefinitions()]);
    this.loading = false;
    if (classes.status === LoadStatus.OK) this.classes = classes.data;
    if (definitions.status === LoadStatus.OK) this.instruments = latestPublished(definitions.data);
  }

  close() {
    this.form = null;
  }

  #set(change: Partial<AssignForm>) {
    if (!this.form) return;
    this.form = { ...this.form, ...change };
    this.refusal = null;
  }

  async setClass(classId: string) {
    this.#set({ classId, studentId: "", teacherId: "" });
    this.students = [];
    this.teachers = [];
    const request = ++this.#request;
    const result = await fetchClassStudents(classId);
    if (request !== this.#request) return;
    if (result.status === LoadStatus.OK) this.students = result.data;
  }

  async setStudent(studentId: string) {
    this.#set({ studentId, teacherId: "" });
    this.teachers = [];
    const request = ++this.#request;
    const result = await fetchSupportTeachers(studentId);
    if (request !== this.#request) return;
    if (result.status === LoadStatus.OK) {
      this.teachers = result.data;
      // One teacher is the common case, so it is picked for the coordinator.
      if (result.data.length === 1) this.#set({ teacherId: result.data[0]!.person_id });
    }
  }

  setTeacher(teacherId: string) {
    this.#set({ teacherId });
  }

  setInstrument(instrumentId: string) {
    this.#set({ instrumentId });
  }

  setDue(due: string) {
    this.#set({ due });
    this.touched = true;
  }

  setNotes(value: string) {
    this.#set({ notes: value.slice(0, LIMITS.OBSERVATION_ASSIGNMENT_NOTES_MAX) });
  }

  async save() {
    const form = this.form;
    if (!form) return;
    this.touched = true;
    if (!this.canSave) return;
    const instrument = this.instruments.find((row) => row.id === form.instrumentId)?.title ?? "";
    const student = this.students.find((row) => row.id === form.studentId)?.full_name ?? "";
    const teacher = this.teachers.find((row) => row.person_id === form.teacherId)?.name ?? "";
    const sure = await confirm.ask({ title: ObservationText.ASSIGN_CONFIRM_TITLE, message: assignMessage(instrument, student, teacher, form.due), confirmLabel: ObservationText.ASSIGN_SAVE });
    if (!sure) return;
    this.saving = true;
    const result = await assignObservation({
      student_id: form.studentId,
      definition_id: form.instrumentId,
      assigned_to_person_id: form.teacherId,
      due_date: form.due,
      notes: form.notes.trim() === "" ? null : form.notes.trim(),
    });
    this.saving = false;

    switch (result.status) {
      case LoadStatus.OK:
        this.form = null;
        toast.success(ObservationText.ASSIGNED);
        this.#onassigned();
        return;
      case LoadStatus.INVALID:
      case LoadStatus.CONFLICT:
        this.refusal = result.message;
        return;
      case LoadStatus.FORBIDDEN:
        this.refusal = ObservationText.FORBIDDEN_MESSAGE;
        return;
      case LoadStatus.REDIRECTING:
        return;
      default:
        toast.error(ToastMessage.FAILED);
    }
  }
}
