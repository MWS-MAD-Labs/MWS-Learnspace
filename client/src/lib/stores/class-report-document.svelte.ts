import { fetchNarrative } from "#lib/api/class-narrative-api.ts";
import { fetchClassReport, fetchReportOverview, fetchStudentPublications, fetchStudentReport, saveReportSubject, saveStudentReport, saveStudentSubject } from "#lib/api/class-report-api.ts";
import { NO_LOCKS, locksOf } from "#lib/utils/class-narrative-lock.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { ClassReportText, ReportHomeroomField } from "#lib/constants/class-report.ts";
import { Baseline } from "#lib/stores/baseline.svelte.ts";
import { session } from "#lib/stores/session.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { canAddObjective, draftObjectives, levelsBody, objectivesBody, type ObjectiveDraft } from "#lib/utils/class-report.ts";
import type { ClassReport, ReportOverview, StudentPublications, StudentReport } from "#lib/validation/class-report.ts";

export type ReportPart = { kind: "subject"; subjectId: string } | { kind: "homeroom"; field: ReportHomeroomField };

type Refusal = { status: LoadStatus; message?: string };
const refusalText = (result: Refusal) => (result.status === LoadStatus.CONFLICT ? ClassReportText.CONFLICT : (result.message ?? ClassReportText.SAVE_FAILED));

// The document of one student for one month: the subjects of the class, each with what the class learned and aimed at and what is said of the
// student, then the parts the homeroom teacher writes. One section is written at a time, in place, and Save sends it.
export class ReportDocumentState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  report = $state<ClassReport | null>(null);
  student = $state<StudentReport | null>(null);
  overview = $state<ReportOverview | null>(null);
  // What the guardians of the student were given and what became of each notice; empty until the report is shared.
  publications = $state<StudentPublications["items"]>([]);
  // What the narrative of the class writes, which is read here and changed for one student with a reason.
  locks = $state(NO_LOCKS);
  editing = $state<ReportPart | null>(null);
  saving = $state(false);
  refusal = $state<string | null>(null);
  focus = $state("");
  objectives = $state<ObjectiveDraft[]>([]);
  highlight = $state("");
  levels = $state<Record<string, number>>({});
  home = $state({ areas_of_growth: "", goals_next_month: "", classroom_support: "", parental_support: "", closing: "" });
  readonly #baseline = new Baseline(() => ({ focus: this.focus, objectives: this.objectives.map((row) => [row.id ?? "", row.text]), highlight: this.highlight, levels: this.levels, home: this.home }));
  #nextKey = 0;

  constructor(
    readonly classId: string,
    readonly month: string,
    readonly studentId: string,
  ) {}

  async load() {
    this.status = LoadStatus.LOADING;
    // Reading the report first makes it for a month that has none.
    const report = await fetchClassReport(this.classId, this.month);
    if (report.status !== LoadStatus.OK) return void (this.status = report.status);
    const student = await fetchStudentReport(this.classId, this.month, this.studentId);
    if (student.status !== LoadStatus.OK) return void (this.status = student.status);
    this.report = report.data;
    this.student = student.data;
    await this.refreshOverview();
    const publications = await fetchStudentPublications(this.classId, this.month, this.studentId);
    this.publications = publications.status === LoadStatus.OK ? publications.data.items : [];
    this.status = LoadStatus.OK;
    void this.loadLocks();
  }

  // Read after the document is shown: the words the narrative writes turn read-only when the answer comes.
  private async loadLocks() {
    const narrative = await fetchNarrative(this.classId, this.month);
    this.locks = locksOf(narrative.status === LoadStatus.OK ? narrative.data : null);
  }

  async refreshOverview() {
    const overview = await fetchReportOverview(this.classId, this.month);
    if (overview.status === LoadStatus.OK) this.overview = overview.data;
  }

  // The report of the student as the server has it after something was done to it that is not written in a form, such as a photo.
  applyStudent(student: StudentReport) {
    this.student = student;
  }

  section(subjectId: string) {
    return this.report?.subjects.find((row) => row.subject.id === subjectId);
  }

  entry(subjectId: string) {
    return this.student?.subjects.find((row) => row.subject.id === subjectId);
  }

  // The person writes this subject: its teacher in the class, while the report is a draft.
  canEditSubject(subjectId: string) {
    return (this.section(subjectId)?.can_write ?? false) && (this.entry(subjectId)?.can_write ?? false);
  }

  get canEditHomeroom() {
    return this.student?.can_write ?? false;
  }

  // A writer looks at a section that is not theirs while the report is a draft: it is shown dimmed. Someone who only reads sees every section the same.
  dimmed(part: ReportPart) {
    const writes = session.user?.permissions.includes(Permission.REPORT_WRITE) ?? false;
    const draft = this.report?.status === "DRAFT";
    const mine = part.kind === "subject" ? this.canEditSubject(part.subjectId) : this.canEditHomeroom;
    return writes && draft && !mine;
  }

  isEditing(part: ReportPart) {
    return this.editing !== null && JSON.stringify(this.editing) === JSON.stringify(part);
  }

  get canAdd() {
    return canAddObjective(this.objectives);
  }

  get canSave() {
    return this.editing !== null && !this.saving && this.#baseline.dirty;
  }

  edit(part: ReportPart) {
    this.refusal = null;
    if (part.kind === "subject") {
      const section = this.section(part.subjectId);
      const entry = this.entry(part.subjectId);
      if (!section || !entry) return;
      this.focus = section.focus;
      this.objectives = draftObjectives(section.objectives);
      this.highlight = entry.highlight;
      this.levels = { ...entry.levels };
    } else if (this.student) {
      const { areas_of_growth, goals_next_month, classroom_support, parental_support, closing } = this.student;
      this.home = { areas_of_growth, goals_next_month, classroom_support, parental_support, closing };
    }
    this.editing = part;
    this.#baseline.reset();
  }

  cancel() {
    this.editing = null;
    this.refusal = null;
  }

  addObjective() {
    this.objectives = [...this.objectives, { key: `new-${this.#nextKey++}`, id: crypto.randomUUID(), text: "" }];
  }

  removeObjective(key: string) {
    this.objectives = this.objectives.filter((row) => row.key !== key);
  }

  setLevel(objectiveId: string, level: number) {
    this.levels = { ...this.levels, [objectiveId]: level };
  }

  async save() {
    const part = this.editing;
    if (!part || !this.canSave) return;
    this.saving = true;
    this.refusal = null;
    const result = part.kind === "subject" ? await this.#saveSubject(part.subjectId) : await this.#saveHomeroom();
    this.saving = false;
    if (result !== null) {
      this.refusal = refusalText(result);
      return;
    }
    toast.success(ClassReportText.SAVED);
    this.editing = null;
    await this.refreshOverview();
  }

  // The class's focus and objectives first, then what is said of the student by the objectives that remain. Null when both went well.
  async #saveSubject(subjectId: string): Promise<Refusal | null> {
    const section = this.section(subjectId);
    const entry = this.entry(subjectId);
    if (!section || !entry) return { status: LoadStatus.UNAVAILABLE };
    const objectives = objectivesBody(this.objectives);
    const classChanged = this.focus !== section.focus || JSON.stringify(objectives) !== JSON.stringify(section.objectives.map((row) => ({ id: row.id, text: row.text })));
    let current = entry;
    if (classChanged) {
      const saved = await saveReportSubject(this.classId, this.month, subjectId, { expected_version: section.version, focus: this.focus, objectives });
      if (saved.status !== LoadStatus.OK) return saved as Refusal;
      this.report = saved.data;
    }
    const fresh = this.section(subjectId)!;
    const levels = levelsBody({ ...current, objectives: fresh.objectives }, this.levels);
    if (this.highlight !== entry.highlight || JSON.stringify(levels) !== JSON.stringify(entry.levels)) {
      const saved = await saveStudentSubject(this.classId, this.month, this.studentId, subjectId, { expected_version: current.version, highlight: this.highlight, levels });
      if (saved.status !== LoadStatus.OK) return saved as Refusal;
      this.student = saved.data;
    } else if (classChanged) {
      const reread = await fetchStudentReport(this.classId, this.month, this.studentId);
      if (reread.status === LoadStatus.OK) this.student = reread.data;
    }
    current = this.entry(subjectId) ?? current;
    return null;
  }

  async #saveHomeroom(): Promise<Refusal | null> {
    if (!this.student) return { status: LoadStatus.UNAVAILABLE };
    const saved = await saveStudentReport(this.classId, this.month, this.studentId, { expected_version: this.student.version, ...this.home });
    if (saved.status !== LoadStatus.OK) return saved as Refusal;
    this.student = saved.data;
    return null;
  }
}
