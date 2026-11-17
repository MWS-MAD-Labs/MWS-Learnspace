import { fetchMtssStudents, openMtssCase } from "#lib/api/mtss-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { MtssQuery } from "#lib/constants/api.ts";
import { MtssText, ToastMessage } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { MtssCaseStep, MtssSafetyOutcome, type MtssArea, type MtssSafetyFact } from "#lib/constants/mtss.ts";
import { CASE_STEPS, canGoToStep, caseFormErrors, emptyCaseForm, hasErrors, openCaseBody, outcomeOf, stepErrors, stepIndex, type CaseForm } from "#lib/utils/mtss.ts";
import type { MtssStudent } from "#lib/validation/mtss.ts";
import { toast } from "./toast.svelte.ts";

const STUDENT_PICK_SIZE = "25";
// The search waits for the typing to pause, so a name is not asked for letter by letter.
const SEARCH_DELAY_MS = 300;

// State of the form that opens a case, taken in four steps: the student found by a search, the intake, the safety screen with
// what it means, and a review before the case is opened.
export class MtssCaseFormState {
  form = $state<CaseForm>(emptyCaseForm());
  step = $state<MtssCaseStep>(MtssCaseStep.STUDENT);
  query = $state("");
  students = $state<MtssStudent[]>([]);
  studentStatus = $state<LoadStatus>(LoadStatus.LOADING);
  // The student that was picked, kept apart from the list so a new search does not lose it.
  chosen = $state<MtssStudent | null>(null);
  // A field shows its problem only after it was touched on the step the person is at.
  touched = $state(false);
  saving = $state(false);
  // What the server refused, such as a safety stop or an area that is already open, shown in the review.
  refusal = $state<string | null>(null);
  #request = 0;
  #timer: ReturnType<typeof setTimeout> | null = null;

  readonly errors = $derived(caseFormErrors(this.form, true));
  readonly stepErrors = $derived(stepErrors(this.form, this.step));
  readonly visibleErrors = $derived(this.touched ? this.stepErrors : {});
  readonly outcome = $derived(outcomeOf(this.form.safety));
  readonly stopped = $derived(this.outcome === MtssSafetyOutcome.STOP_AND_ESCALATE);
  readonly stepNumber = $derived(stepIndex(this.step) + 1);
  readonly isFirst = $derived(this.step === CASE_STEPS[0]!.value);
  readonly isLast = $derived(this.step === MtssCaseStep.REVIEW);
  // Next is on when the step is right, and, in the safety step, when the screen does not stop the case.
  readonly canNext = $derived(!this.isLast && !hasErrors(this.stepErrors) && !(this.step === MtssCaseStep.SAFETY && this.stopped));
  // A case the safety screen stops is not sent: the screen says so before the person tries.
  readonly canSubmit = $derived(this.isLast && !hasErrors(this.errors) && !this.saving && !this.stopped);
  readonly showPathway = $derived(this.outcome === MtssSafetyOutcome.PARALLEL_FORMAL_PATHWAY);

  async searchStudents(query = this.query) {
    this.query = query.slice(0, LIMITS.MTSS_SEARCH_MAX);
    const request = ++this.#request;
    this.studentStatus = LoadStatus.LOADING;
    const result = await fetchMtssStudents({ [MtssQuery.SEARCH]: this.query.trim(), [MtssQuery.SIZE]: STUDENT_PICK_SIZE });
    if (request !== this.#request) return;
    if (result.status !== LoadStatus.OK) {
      this.studentStatus = result.status;
      return;
    }
    this.students = result.data.items;
    this.studentStatus = LoadStatus.OK;
  }

  // Typing: the list follows when the typing pauses.
  typeQuery(value: string) {
    this.query = value.slice(0, LIMITS.MTSS_SEARCH_MAX);
    if (this.#timer) clearTimeout(this.#timer);
    this.#timer = setTimeout(() => void this.searchStudents(), SEARCH_DELAY_MS);
  }

  clearSearch() {
    if (this.#timer) clearTimeout(this.#timer);
    return this.searchStudents("");
  }

  #changed() {
    this.touched = true;
    this.refusal = null;
  }

  chooseStudent(student: MtssStudent) {
    this.chosen = student;
    this.form = { ...this.form, student_id: student.id };
    this.#changed();
  }

  changeStudent() {
    this.chosen = null;
    this.form = { ...this.form, student_id: "" };
    this.touched = false;
    this.refusal = null;
  }

  set<K extends "concern" | "strengths" | "student_voice" | "family_input" | "pathway_reference">(field: K, value: string) {
    this.form = { ...this.form, [field]: value };
    this.#changed();
  }

  setAreas(areas: MtssArea[]) {
    this.form = { ...this.form, areas };
    this.#changed();
  }

  setFact(fact: MtssSafetyFact, value: boolean) {
    this.form = { ...this.form, safety: { ...this.form.safety, [fact]: value } };
    this.#changed();
  }

  #moveTo(step: MtssCaseStep) {
    this.step = step;
    this.touched = false;
  }

  next() {
    if (!this.canNext) {
      this.touched = true;
      return;
    }
    this.#moveTo(CASE_STEPS[stepIndex(this.step) + 1]!.value);
  }

  back() {
    if (this.isFirst) return;
    this.#moveTo(CASE_STEPS[stepIndex(this.step) - 1]!.value);
  }

  // To a step behind the one the person is at, or ahead when everything before it is right.
  goTo(step: MtssCaseStep) {
    if (step === this.step || !canGoToStep(this.form, this.step, step)) return;
    this.#moveTo(step);
  }

  // Opens the case. Returns its id when it was opened, so the page can go to it; null otherwise.
  async submit(): Promise<string | null> {
    if (!this.canSubmit) return null;
    this.saving = true;
    const result = await openMtssCase(openCaseBody(this.form));
    this.saving = false;
    switch (result.status) {
      case LoadStatus.OK:
        toast.success(MtssText.CASE_OPENED);
        return result.data.id;
      case LoadStatus.INVALID:
      case LoadStatus.CONFLICT:
        this.refusal = result.message;
        return null;
      case LoadStatus.REDIRECTING:
        return null;
      default:
        toast.error(ToastMessage.FAILED);
        return null;
    }
  }
}
