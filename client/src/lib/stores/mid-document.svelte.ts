import { fetchNarrative } from "#lib/api/class-narrative-api.ts";
import { fetchMidOverview, fetchMidPublications, fetchMidReport, fetchMidStudent, saveMidFocus, saveMidStudent } from "#lib/api/class-report-api.ts";
import { NarrativeKind } from "#lib/constants/class-narrative.ts";
import { NO_LOCKS, locksOf } from "#lib/utils/class-narrative-lock.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { MidReportText, MidTextField, PeriodKind } from "#lib/constants/class-report.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { Baseline } from "#lib/stores/baseline.svelte.ts";
import { session } from "#lib/stores/session.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import type { StudentPublications } from "#lib/validation/class-report.ts";
import type { MidActivity, MidOverview, MidReport, MidStudentActivity, MidStudentReport } from "#lib/validation/mid-report.ts";

type Refusal = { status: LoadStatus; message?: string };
const refusalText = (result: Refusal) => (result.status === LoadStatus.CONFLICT ? MidReportText.CONFLICT : (result.message ?? MidReportText.SAVE_FAILED));
const emptyTexts = (): Record<MidTextField, string> => ({ [MidTextField.ACCOMPLISHMENTS]: "", [MidTextField.AREAS_OF_GROWTH]: "", [MidTextField.CLASSROOM_SUPPORT]: "", [MidTextField.PARENTAL_SUPPORT]: "", [MidTextField.CLOSING]: "" });

// The document of one student for the Mid Semester report: the activities of the class under their pillars, each with the learning focus of the class and what
// is said of the student. One activity is written at a time, in place, and Save sends it: the focus first when it changed, then the texts of the student.
export class MidDocumentState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  report = $state<MidReport | null>(null);
  student = $state<MidStudentReport | null>(null);
  overview = $state<MidOverview | null>(null);
  // What became of the copies of this student sent to the guardians: each copy, its guardians, the notice to each and whether each has read it.
  publications = $state<StudentPublications["items"]>([]);
  editing = $state<string | null>(null);
  saving = $state(false);
  refusal = $state<string | null>(null);
  focus = $state("");
  texts = $state<Record<MidTextField, string>>(emptyTexts());
  readonly #baseline = new Baseline(() => ({ focus: this.focus, texts: this.texts }));

  // What the narrative of the class writes, which is read here and changed for one student with a reason.
  locks = $state(NO_LOCKS);

  constructor(
    readonly classId: string,
    readonly semesterId: string,
    readonly studentId: string,
    readonly kind: PeriodKind = PeriodKind.MID_SEMESTER,
  ) {}

  async load() {
    this.status = LoadStatus.LOADING;
    // Reading the report first makes it for a semester that has none.
    const report = await fetchMidReport(this.classId, this.semesterId, this.kind);
    if (report.status !== LoadStatus.OK) return void (this.status = report.status);
    const student = await fetchMidStudent(this.classId, this.semesterId, this.studentId, this.kind);
    if (student.status !== LoadStatus.OK) return void (this.status = student.status);
    this.report = report.data;
    this.student = student.data;
    await this.refreshOverview();
    const publications = await fetchMidPublications(this.classId, this.semesterId, this.studentId, this.kind);
    this.publications = publications.status === LoadStatus.OK ? publications.data.items : [];
    this.status = LoadStatus.OK;
    void this.loadLocks();
  }

  // Read after the document is shown: the words the narrative writes turn read-only when the answer comes.
  private async loadLocks() {
    const narrative = await fetchNarrative(this.classId, this.semesterId, this.kind as unknown as NarrativeKind);
    this.locks = locksOf(narrative.status === LoadStatus.OK ? narrative.data : null);
  }

  async refreshOverview() {
    const overview = await fetchMidOverview(this.classId, this.semesterId, this.kind);
    if (overview.status === LoadStatus.OK) this.overview = overview.data;
  }

  // The report of the student as the server has it after something was done to it that is not written in a form, such as a photo.
  applyStudent(student: MidStudentReport) {
    this.student = student;
  }

  activity(subjectId: string): MidActivity | undefined {
    return this.report?.pillars.flatMap((group) => group.activities).find((row) => row.subject.id === subjectId);
  }

  entry(subjectId: string): MidStudentActivity | undefined {
    return this.student?.pillars.flatMap((group) => group.activities).find((row) => row.subject.id === subjectId);
  }

  canEdit(subjectId: string) {
    return this.entry(subjectId)?.can_write ?? false;
  }

  // A writer looks at an activity that is not theirs while the report is a draft: it is shown dimmed.
  dimmed(subjectId: string) {
    const writes = session.user?.permissions.includes(Permission.REPORT_WRITE) ?? false;
    return writes && this.report?.status === "DRAFT" && !this.canEdit(subjectId);
  }

  isEditing(subjectId: string) {
    return this.editing === subjectId;
  }

  get canSave() {
    return this.editing !== null && !this.saving && this.#baseline.dirty;
  }

  edit(subjectId: string) {
    const entry = this.entry(subjectId);
    if (!entry) return;
    this.refusal = null;
    this.focus = entry.learning_focus;
    this.texts = { accomplishments: entry.accomplishments, areas_of_growth: entry.areas_of_growth, classroom_support: entry.classroom_support, parental_support: entry.parental_support, closing: entry.closing };
    this.editing = subjectId;
    this.#baseline.reset();
  }

  cancel() {
    this.editing = null;
    this.refusal = null;
  }

  async save() {
    const subjectId = this.editing;
    if (subjectId === null || !this.canSave) return;
    this.saving = true;
    this.refusal = null;
    const result = await this.#save(subjectId);
    this.saving = false;
    if (result !== null) {
      this.refusal = refusalText(result);
      return;
    }
    toast.success(MidReportText.SAVED);
    this.editing = null;
    await this.refreshOverview();
  }

  // The focus of the class first, then what is said of the student. Null when both went well.
  async #save(subjectId: string): Promise<Refusal | null> {
    const activity = this.activity(subjectId);
    const entry = this.entry(subjectId);
    if (!activity || !entry) return { status: LoadStatus.UNAVAILABLE };
    if (this.focus !== entry.learning_focus) {
      const saved = await saveMidFocus(this.classId, this.semesterId, subjectId, { expected_version: activity.version, learning_focus: this.focus }, this.kind);
      if (saved.status !== LoadStatus.OK) return saved as Refusal;
      this.report = saved.data;
    }
    const texts = entry.accomplishments !== this.texts.accomplishments || entry.areas_of_growth !== this.texts.areas_of_growth || entry.classroom_support !== this.texts.classroom_support || entry.parental_support !== this.texts.parental_support || entry.closing !== this.texts.closing;
    if (texts) {
      const saved = await saveMidStudent(this.classId, this.semesterId, this.studentId, subjectId, { expected_version: entry.version, ...this.texts }, this.kind);
      if (saved.status !== LoadStatus.OK) return saved as Refusal;
      this.student = saved.data;
    } else {
      const reread = await fetchMidStudent(this.classId, this.semesterId, this.studentId, this.kind);
      if (reread.status === LoadStatus.OK) this.student = reread.data;
    }
    return null;
  }
}
