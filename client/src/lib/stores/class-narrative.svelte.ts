import { decideNarrative, fetchNarrative, fetchNarrativeStatuses, fetchNarrativeReviews, markNarrativeDone, reopenNarrative, saveNarrativeSubject } from "#lib/api/class-narrative-api.ts";
import { fetchMidOverview, fetchReportOverview } from "#lib/api/class-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { PeriodKind } from "#lib/constants/class-report.ts";
import { ClassNarrativeText, NarrativeCommand, NarrativeDoneProblem, NarrativeKind, NarrativeProblem, NarrativeStatus, isPeriodKind } from "#lib/constants/class-narrative.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { addGroup, availableFor, doneProblemsOf, draftOf, restCount, leftOut, problemsOf, removeGroup, requestOf, setLevel, setRest, setStudents, setText, toggleStudent, type StudentRow, type SubjectDraft } from "#lib/utils/class-narrative.ts";
import type { NarrativePart } from "#lib/constants/class-narrative.ts";
import type { ClassNarrative, NarrativeReview } from "#lib/validation/class-narrative.ts";

// The narrative of one class and month: what each subject wrote, kept as drafts until saved, and what the person may do with it as a whole.
export class ClassNarrativeState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  narrative = $state<ClassNarrative | null>(null);
  students = $state<StudentRow[]>([]);
  reviews = $state<NarrativeReview[]>([]);
  drafts = $state<Record<string, SubjectDraft>>({});
  saving = $state<string | null>(null);
  working = $state(false);
  asking = $state(false);
  comment = $state("");
  refusal = $state<string | null>(null);
  readonly maxComment = LIMITS.REPORT_COMMENT_MAX;
  // What each draft was when it was loaded or saved, to tell what changed.
  #taken = $state<Record<string, string>>({});

  // `month` is the month of a monthly report, or the semester of a Mid Semester or a Semester report.
  constructor(
    private readonly classId: string,
    private readonly month: string,
    readonly kind: NarrativeKind = NarrativeKind.MONTHLY,
  ) {}

  private students_() {
    return isPeriodKind(this.kind)
      ? fetchMidOverview(this.classId, this.month, this.kind as unknown as PeriodKind)
      : fetchReportOverview(this.classId, this.month);
  }

  // Where each narrative of the class stands, by kind and key, for the month and semester pickers.
  statuses = $state<Record<string, string>>({});

  async load() {
    const [narrative, overview, reviews, statuses] = await Promise.all([fetchNarrative(this.classId, this.month, this.kind), this.students_(), fetchNarrativeReviews(this.classId, this.month, this.kind), fetchNarrativeStatuses(this.classId)]);
    if (statuses.status === LoadStatus.OK) this.statuses = Object.fromEntries(statuses.data.map((row) => [`${row.kind}:${row.key}`, row.status]));
    if (narrative.status !== LoadStatus.OK) {
      this.status = narrative.status;
      return;
    }
    if (overview.status !== LoadStatus.OK) {
      this.status = overview.status;
      return;
    }
    this.students = overview.data.students.map((row) => ({ id: row.id, full_name: row.full_name }));
    this.reviews = reviews.status === LoadStatus.OK ? reviews.data : [];
    this.take(narrative.data);
    this.status = LoadStatus.OK;
  }

  private take(narrative: ClassNarrative) {
    this.narrative = narrative;
    this.drafts = Object.fromEntries(narrative.subjects.map((subject) => [subject.subject_id, draftOf(subject)]));
    this.#taken = Object.fromEntries(Object.entries(this.drafts).map(([id, draft]) => [id, JSON.stringify(draft)]));
  }

  draft(subjectId: string): SubjectDraft {
    return this.drafts[subjectId] ?? { focus: "", objectives: [], groups: [] };
  }

  edit(subjectId: string, change: (draft: SubjectDraft) => SubjectDraft) {
    // A subject marked as done is not changed until it is reopened.
    if (this.narrative?.subjects.find((row) => row.subject_id === subjectId)?.done) return;
    this.drafts[subjectId] = change(this.draft(subjectId));
  }

  setFocus = (subjectId: string, focus: string) => this.edit(subjectId, (draft) => ({ ...draft, focus }));
  addObjective = (subjectId: string) => this.edit(subjectId, (draft) => (draft.objectives.length >= LIMITS.REPORT_OBJECTIVES_MAX ? draft : { ...draft, objectives: [...draft.objectives, { id: crypto.randomUUID(), text: "" }] }));
  setObjective = (subjectId: string, id: string, text: string) => this.edit(subjectId, (draft) => ({ ...draft, objectives: draft.objectives.map((row) => (row.id === id ? { ...row, text } : row)) }));
  removeObjective = (subjectId: string, id: string) => this.edit(subjectId, (draft) => ({ ...draft, objectives: draft.objectives.filter((row) => row.id !== id) }));
  setText = (subjectId: string, level: number, part: NarrativePart, text: string) => this.edit(subjectId, (draft) => setText(draft, level, part, text));
  addGroup = (subjectId: string, level?: number) => this.edit(subjectId, (draft) => addGroup(draft, level));
  removeGroup = (subjectId: string, level: number) => this.edit(subjectId, (draft) => removeGroup(draft, level));
  setLevel = (subjectId: string, from: number, to: number) => this.edit(subjectId, (draft) => setLevel(draft, from, to));
  setRest = (subjectId: string, level: number, on: boolean) => this.edit(subjectId, (draft) => setRest(draft, level, on));
  setStudents = (subjectId: string, level: number, ids: string[]) => this.edit(subjectId, (draft) => setStudents(draft, level, ids));
  toggleStudent = (subjectId: string, level: number, studentId: string, on: boolean) => this.edit(subjectId, (draft) => toggleStudent(draft, level, studentId, on));

  changed(subjectId: string) {
    return JSON.stringify(this.draft(subjectId)) !== this.#taken[subjectId];
  }

  problems(subjectId: string): NarrativeProblem[] {
    return problemsOf(this.draft(subjectId));
  }

  available(subjectId: string, level: number) {
    return availableFor(this.draft(subjectId), level, this.students);
  }

  restCount(subjectId: string) {
    return restCount(this.draft(subjectId), this.students);
  }

  leftOut(subjectId: string) {
    return leftOut(this.draft(subjectId), this.students);
  }

  // Save is off until there is something to save and nothing the server would refuse.
  canSave(subjectId: string) {
    const subject = this.narrative?.subjects.find((row) => row.subject_id === subjectId);
    return !!subject?.can_write && !subject.done && this.saving === null && this.changed(subjectId) && this.problems(subjectId).length === 0;
  }

  async save(subjectId: string) {
    const subject = this.narrative?.subjects.find((row) => row.subject_id === subjectId);
    if (!subject || !this.canSave(subjectId)) return;
    this.saving = subjectId;
    const result = await saveNarrativeSubject(this.classId, this.month, subjectId, requestOf(this.draft(subjectId), subject.version), this.kind);
    this.saving = null;
    if (result.status === LoadStatus.OK) {
      // Only this subject is replaced: what others are writing in other cards stays.
      const fresh = result.data.subjects.find((row) => row.subject_id === subjectId);
      this.narrative = result.data;
      if (fresh) {
        this.drafts[subjectId] = draftOf(fresh);
        this.#taken[subjectId] = JSON.stringify(this.drafts[subjectId]);
      }
      toast.success(ClassNarrativeText.SAVED);
      return;
    }
    if (result.status === LoadStatus.CONFLICT) {
      toast.error(ClassNarrativeText.CONFLICT);
      await this.load();
      return;
    }
    toast.error("message" in result ? result.message : ClassNarrativeText.FAILED);
  }

  get dirty() {
    return Object.keys(this.drafts).some((id) => this.changed(id));
  }

  // A subject is done once it is saved and nothing in it is waiting to be saved.
  canMarkDone(subjectId: string) {
    const subject = this.narrative?.subjects.find((row) => row.subject_id === subjectId);
    return !!subject?.can_write && !subject.done && subject.version > 0 && !this.changed(subjectId) && !this.working && this.saving === null && this.doneProblems(subjectId).length === 0;
  }

  // What is still missing before the subject can be marked as done.
  doneProblems(subjectId: string): NarrativeDoneProblem[] {
    const subject = this.narrative?.subjects.find((row) => row.subject_id === subjectId);
    return subject ? doneProblemsOf(this.draft(subjectId), subject, this.kind, this.students) : [];
  }

  canReopen(subjectId: string) {
    const subject = this.narrative?.subjects.find((row) => row.subject_id === subjectId);
    return !!subject?.can_reopen && !this.working;
  }

  // How many of the subjects that have a writer are done: the narrative goes to the editor when all are.
  get progress() {
    const needed = (this.narrative?.subjects ?? []).filter((subject) => subject.has_writer);
    return { done: needed.filter((subject) => subject.done).length, total: needed.length };
  }

  async markDone(subjectId: string) {
    if (!this.canMarkDone(subjectId)) return;
    await this.settle(async () => {
      const result = await markNarrativeDone(this.classId, this.month, subjectId, this.kind);
      return result.status === LoadStatus.OK ? { ok: true as const } : result;
    }, ClassNarrativeText.MARKED_DONE);
  }

  async reopen(subjectId: string) {
    if (!this.canReopen(subjectId)) return;
    // Before the editor decides, reopening pulls the whole narrative back from the editor, so it asks first.
    if (this.narrative?.status === NarrativeStatus.EDITOR_REVIEW && !(await confirm.ask({ title: ClassNarrativeText.REOPEN_PULL_TITLE, message: ClassNarrativeText.REOPEN_PULL_MESSAGE, confirmLabel: ClassNarrativeText.REOPEN_PULL_CONFIRM }))) return;
    await this.settle(async () => {
      const result = await reopenNarrative(this.classId, this.month, subjectId, this.kind);
      return result.status === LoadStatus.OK ? { ok: true as const } : result;
    }, ClassNarrativeText.REOPENED);
  }

  async approve() {
    const narrative = this.narrative;
    if (!narrative?.can_decide) return;
    if (!(await confirm.ask({ title: ClassNarrativeText.APPROVE, message: ClassNarrativeText.APPLIED, confirmLabel: ClassNarrativeText.APPROVE }))) return;
    await this.settle(async () => {
      const result = await decideNarrative(this.classId, this.month, { command: NarrativeCommand.APPROVE, comment: "", expected_version: narrative.version }, this.kind);
      return result.status === LoadStatus.OK ? { ok: true as const } : result;
    }, ClassNarrativeText.APPROVED);
  }

  get canRequestRevision() {
    return !this.working && this.comment.trim().length > 0;
  }

  openRevision() {
    this.comment = "";
    this.refusal = null;
    this.asking = this.narrative?.can_decide === true;
  }

  closeRevision() {
    this.asking = false;
  }

  setComment(value: string) {
    this.comment = value;
  }

  async requestRevision() {
    const narrative = this.narrative;
    if (!narrative?.can_decide || !this.canRequestRevision) return;
    this.working = true;
    const result = await decideNarrative(this.classId, this.month, { command: NarrativeCommand.REQUEST_REVISION, comment: this.comment.trim(), expected_version: narrative.version }, this.kind);
    this.working = false;
    if (result.status === LoadStatus.OK) {
      this.asking = false;
      await this.load();
      return;
    }
    this.refusal = "message" in result ? result.message : ClassNarrativeText.FAILED;
  }

  private async settle(run: () => Promise<{ ok: true } | { status: LoadStatus; message?: string }>, done: string) {
    this.working = true;
    const result = await run();
    this.working = false;
    if ("ok" in result) {
      toast.success(done);
      await this.load();
      return;
    }
    toast.error(result.message ?? ClassNarrativeText.FAILED);
    if (result.status === LoadStatus.CONFLICT) await this.load();
  }
}
