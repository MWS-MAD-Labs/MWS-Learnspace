import { fetchMtssStudents, openMtssCase } from "#lib/api/mtss-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { MtssQuery } from "#lib/constants/api.ts";
import { MtssText, ToastMessage } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { MtssSafetyOutcome, type MtssArea, type MtssSafetyFact } from "#lib/constants/mtss.ts";
import { caseFormErrors, emptyCaseForm, hasErrors, openCaseBody, outcomeOf, type CaseForm } from "#lib/utils/mtss.ts";
import type { MtssStudent } from "#lib/validation/mtss.ts";
import { toast } from "./toast.svelte.ts";

const STUDENT_PICK_SIZE = "25";

// State of the form that opens a case: the student found by a search, the intake, and the safety screen with what it means.
export class MtssCaseFormState {
  form = $state<CaseForm>(emptyCaseForm());
  query = $state("");
  students = $state<MtssStudent[]>([]);
  studentStatus = $state<LoadStatus>(LoadStatus.LOADING);
  // A field shows its problem only after it was touched, or after a try to open.
  touched = $state(false);
  saving = $state(false);
  // What the server refused, such as a safety stop or an area that is already open, shown above the buttons.
  refusal = $state<string | null>(null);
  #request = 0;

  readonly errors = $derived(caseFormErrors(this.form, true));
  readonly outcome = $derived(outcomeOf(this.form.safety));
  readonly chosen = $derived(this.students.find((student) => student.id === this.form.student_id) ?? null);
  // A case the safety screen stops is not sent: the screen says so before the person tries.
  readonly canSubmit = $derived(!hasErrors(this.errors) && !this.saving && this.outcome !== MtssSafetyOutcome.STOP_AND_ESCALATE);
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

  clearSearch() {
    return this.searchStudents("");
  }

  #changed() {
    this.touched = true;
    this.refusal = null;
  }

  chooseStudent(id: string) {
    this.form = { ...this.form, student_id: id };
    this.#changed();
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

  // Opens the case. Returns its id when it was opened, so the page can go to it; null otherwise.
  async submit(): Promise<string | null> {
    this.touched = true;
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
