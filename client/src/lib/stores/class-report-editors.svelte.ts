import { fetchStudentReport, saveReportSubject, saveStudentReport, saveStudentSubject } from "#lib/api/class-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { ClassReportText } from "#lib/constants/class-report.ts";
import { Baseline } from "#lib/stores/baseline.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { canAddObjective, draftObjectives, levelsBody, objectivesBody, type ObjectiveDraft } from "#lib/utils/class-report.ts";
import type { ClassReport, ReportSection, StudentReport, StudentReportSubject } from "#lib/validation/class-report.ts";

type Saved<T> = (data: T) => void;

function refusalText(result: { status: LoadStatus; message?: string }) {
  return result.status === LoadStatus.CONFLICT ? ClassReportText.CONFLICT : (result.message ?? ClassReportText.SAVE_FAILED);
}

// The learning focus and the objectives of one subject for the class.
export class SubjectEditorState {
  focus = $state("");
  objectives = $state<ObjectiveDraft[]>([]);
  saving = $state(false);
  refusal = $state<string | null>(null);
  readonly section: ReportSection;
  readonly #baseline = new Baseline(() => ({ focus: this.focus, objectives: this.objectives.map((row) => [row.id ?? "", row.text]) }));
  get canSave() {
    return this.section.can_write && !this.saving && this.#baseline.dirty;
  }

  get canAdd() {
    return this.section.can_write && canAddObjective(this.objectives);
  }

  #nextKey = 0;

  constructor(
    private readonly classId: string,
    private readonly month: string,
    section: ReportSection,
    private readonly onsaved: Saved<ClassReport>,
  ) {
    this.section = section;
    this.focus = section.focus;
    this.objectives = draftObjectives(section.objectives);
    this.#baseline.reset();
  }

  add() {
    this.objectives = [...this.objectives, { key: `new-${this.#nextKey++}`, text: "" }];
  }

  remove(key: string) {
    this.objectives = this.objectives.filter((row) => row.key !== key);
  }

  async save() {
    if (!this.canSave) return false;
    this.saving = true;
    this.refusal = null;
    const result = await saveReportSubject(this.classId, this.month, this.section.subject.id, { expected_version: this.section.version, focus: this.focus, objectives: objectivesBody(this.objectives) });
    this.saving = false;
    if (result.status !== LoadStatus.OK) {
      this.refusal = refusalText(result as { status: LoadStatus; message?: string });
      return false;
    }
    toast.success(ClassReportText.SAVED);
    this.onsaved(result.data);
    return true;
  }
}

// What the teacher of a subject says of one student: the highlight and the level at each objective.
export class StudentSubjectEditorState {
  highlight = $state("");
  levels = $state<Record<string, number>>({});
  saving = $state(false);
  refusal = $state<string | null>(null);
  readonly entry: StudentReportSubject;
  readonly #baseline = new Baseline(() => ({ highlight: this.highlight, levels: this.levels }));
  get canSave() {
    return this.entry.can_write && !this.saving && this.#baseline.dirty;
  }


  constructor(
    private readonly classId: string,
    private readonly month: string,
    private readonly studentId: string,
    entry: StudentReportSubject,
    private readonly onsaved: Saved<StudentReport>,
  ) {
    this.entry = entry;
    this.highlight = entry.highlight;
    this.levels = { ...entry.levels };
    this.#baseline.reset();
  }

  setLevel(objectiveId: string, level: number) {
    this.levels = { ...this.levels, [objectiveId]: level };
  }

  async save() {
    if (!this.canSave) return false;
    this.saving = true;
    this.refusal = null;
    const result = await saveStudentSubject(this.classId, this.month, this.studentId, this.entry.subject.id, {
      expected_version: this.entry.version,
      highlight: this.highlight,
      levels: levelsBody(this.entry, this.levels),
    });
    this.saving = false;
    if (result.status !== LoadStatus.OK) {
      this.refusal = refusalText(result as { status: LoadStatus; message?: string });
      return false;
    }
    toast.success(ClassReportText.SAVED);
    this.onsaved(result.data);
    return true;
  }
}

// What the homeroom teacher says of one student.
export class StudentHomeroomEditorState {
  form = $state({ areas_of_growth: "", goals_next_month: "", classroom_support: "", parental_support: "", closing: "" });
  saving = $state(false);
  refusal = $state<string | null>(null);
  readonly student: StudentReport;
  readonly #baseline = new Baseline(() => this.form);
  get canSave() {
    return this.student.can_write && !this.saving && this.#baseline.dirty;
  }


  constructor(
    private readonly classId: string,
    private readonly month: string,
    student: StudentReport,
    private readonly onsaved: Saved<StudentReport>,
  ) {
    this.student = student;
    this.form = {
      areas_of_growth: student.areas_of_growth,
      goals_next_month: student.goals_next_month,
      classroom_support: student.classroom_support,
      parental_support: student.parental_support,
      closing: student.closing,
    };
    this.#baseline.reset();
  }

  async save() {
    if (!this.canSave) return false;
    this.saving = true;
    this.refusal = null;
    const result = await saveStudentReport(this.classId, this.month, this.student.student.id, { expected_version: this.student.version, ...this.form });
    this.saving = false;
    if (result.status !== LoadStatus.OK) {
      this.refusal = refusalText(result as { status: LoadStatus; message?: string });
      return false;
    }
    toast.success(ClassReportText.SAVED);
    this.onsaved(result.data);
    return true;
  }
}

// The report of one student opened from the overview, for the dialog that edits it.
export class StudentReportLoader {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  data = $state<StudentReport | null>(null);

  constructor(
    private readonly classId: string,
    private readonly month: string,
    private readonly studentId: string,
  ) {}

  async load() {
    this.status = LoadStatus.LOADING;
    const result = await fetchStudentReport(this.classId, this.month, this.studentId);
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.data = result.data;
    this.status = LoadStatus.OK;
  }
}
