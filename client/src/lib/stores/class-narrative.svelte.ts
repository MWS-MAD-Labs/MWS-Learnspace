import type { Religion } from "#lib/constants/religion.ts";
import { classUnknownTokens } from "#lib/utils/class-report-texts.ts";
import { returnNarrative, addNarrativeEvent, markEventDone, removeNarrativeEvent, reopenEvent, saveNarrativeEvent, closeNarrativeRevision, decideNarrative, fetchNarrative, fetchNarrativeStatuses, fetchNarrativeReviews, markNarrativeDone, markSummaryDone, reopenNarrative, reopenSummary, resolveNarrativeRevision, saveNarrativeSubject, saveNarrativeSummary } from "#lib/api/class-narrative-api.ts";
import { fetchMidOverview, fetchReportOverview } from "#lib/api/class-report-api.ts";
import { SvelteSet } from "svelte/reactivity";
import { LoadStatus } from "#lib/constants/academic.ts";
import { PeriodKind } from "#lib/constants/class-report.ts";
import { ClassNarrativeText, eventKey, NarrativeCommand, NarrativeDoneProblem, NarrativeKind, NarrativeProblem, NarrativeRevisionStatus, NarrativeStatus, SUMMARY_KEY, isPeriodKind, type NarrativeRevisionTarget } from "#lib/constants/class-narrative.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { addGroup, setObjectiveReligion, unsetObjectives, photosShort, availableFor, scaleLevels, doneProblemsOf, draftOf, draftOfSummary, restCount, leftOut, moveSummaryStudents, problemsOf, removeGroup, requestOf, sendRevisionMessage, setEveryone, unclearLeftMessage, unclearReply, setLevel, setObjectiveStudents, setRest, setStudents, setSummaryEveryone, setSummarySelected, setText, summaryDoneProblemsOf, summaryMoves, summaryRequestOf, toggleStudent, type StudentRow, type SubjectDraft } from "#lib/utils/class-narrative.ts";
import type { NarrativePart } from "#lib/constants/class-narrative.ts";
import { setStudentLevel } from "#lib/utils/class-narrative-grid.ts";
import { readRevisionDrafts, writeRevisionDrafts } from "#lib/utils/narrative-revision-drafts.ts";
import type { ClassNarrative, NarrativeReview, NarrativeSubject, RevisionReplyTo } from "#lib/validation/class-narrative.ts";
import type { ReportOverview } from "#lib/validation/class-report.ts";
import type { MidOverview } from "#lib/validation/mid-report.ts";

// The narrative of one class and month: what each subject wrote, kept as drafts until saved, and what the person may do with it as a whole.
export class ClassNarrativeState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  narrative = $state<ClassNarrative | null>(null);
  students = $state<StudentRow[]>([]);
  // The overview the students come from, with the photos each has, for the Photos section.
  overview = $state<ReportOverview | MidOverview | null>(null);
  // The dialog that adds an event of Excellence is open.
  addingEvent = $state(false);
  // The subjects whose level pages are shown in the list of sections.
  expanded = new SvelteSet<string>();

  toggleLevels(subjectId: string) {
    if (this.expanded.has(subjectId)) this.expanded.delete(subjectId);
    else this.expanded.add(subjectId);
  }
  reviews = $state<NarrativeReview[]>([]);
  drafts = $state<Record<string, SubjectDraft>>({});
  saving = $state<string | null>(null);
  working = $state(false);
  asking = $state(false);
  comment = $state("");
  revisionTarget = $state<NarrativeRevisionTarget>({ scope: "GENERAL" });
  revisionSelectedText = $state("");
  revisionSourceText = $state("");
  revisionItems = $state<{ target: NarrativeRevisionTarget; comment: string; reply_to?: RevisionReplyTo }[]>([]);
  // The unclear point the open revision dialog answers, when it was opened by Reply.
  revisionReplyTo = $state<RevisionReplyTo | null>(null);
  refusal = $state<string | null>(null);
  readonly maxComment = LIMITS.REPORT_COMMENT_MAX;
  // What each draft was when it was loaded or saved, to tell what changed.
  #taken = $state<Record<string, string>>({});
  // The events of a Mid Semester or Semester narrative as they are being written, by id, and as they were read.
  eventDrafts = $state<Record<string, { title: string; text: string }>>({});
  #eventTaken = $state<Record<string, string>>({});

  // `month` is the month of a monthly report, or the semester of a Mid Semester or a Semester report.
  constructor(
    readonly classId: string,
    readonly month: string,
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
    // The narrative is read first: reading it makes the report of a month that has none, which the students need.
    const narrative = await fetchNarrative(this.classId, this.month, this.kind);
    if (narrative.status !== LoadStatus.OK) {
      this.status = narrative.status;
      return;
    }
    const [overview, reviews, statuses] = await Promise.all([this.students_(), fetchNarrativeReviews(this.classId, this.month, this.kind), fetchNarrativeStatuses(this.classId)]);
    if (statuses.status === LoadStatus.OK) this.statuses = Object.fromEntries(statuses.data.map((row) => [`${row.kind}:${row.key}`, row.status]));
    if (overview.status !== LoadStatus.OK) {
      this.status = overview.status;
      return;
    }
    this.students = overview.data.students.map((row) => ({ id: row.id, full_name: row.full_name, ...("religion" in row ? { religion: row.religion, religion_other: row.religion_other } : {}) }));
    this.overview = overview.data;
    this.reviews = reviews.status === LoadStatus.OK ? reviews.data : [];
    this.take(narrative.data);
    this.status = LoadStatus.OK;
  }

  private take(narrative: ClassNarrative) {
    this.narrative = narrative;
    const drafts = narrative.can_decide ? readRevisionDrafts(this.classId, this.kind, this.month, narrative.version) : { items: [], dropped: false };
    this.revisionItems = drafts.items;
    if (drafts.dropped) toast.info(ClassNarrativeText.REVISION_DRAFTS_DROPPED);
    this.drafts = Object.fromEntries([...narrative.subjects.map((subject) => [subject.subject_id, this.draftOfSubject(subject, narrative.scale)] as const), ...(narrative.summary ? [[SUMMARY_KEY, draftOfSummary(narrative.summary, scaleLevels(narrative.scale))] as const] : [])]);
    this.#taken = Object.fromEntries(Object.entries(this.drafts).map(([id, draft]) => [id, JSON.stringify(draft)]));
    this.eventDrafts = Object.fromEntries(narrative.events.map((event) => [event.id, { title: event.title, text: event.text }]));
    this.#eventTaken = Object.fromEntries(Object.entries(this.eventDrafts).map(([id, draft]) => [id, JSON.stringify(draft)]));
  }

  // The names of the levels of the unit for this report, lowest first, and their numbers.
  get scale(): readonly string[] {
    return this.narrative?.scale ?? [];
  }

  get levels(): number[] {
    return scaleLevels(this.narrative?.scale);
  }

  // A Mid Semester or Semester subject has a page for every level of the scale, as the homeroom summary has.
  private draftOfSubject(subject: NarrativeSubject, scale: readonly string[]) {
    return draftOf(subject, isPeriodKind(this.kind) ? scaleLevels(scale) : undefined);
  }

  // The units written level page by level page: the homeroom summary and every Mid Semester or Semester subject.
  pagedLevels(key: string) {
    return key === SUMMARY_KEY || isPeriodKind(this.kind);
  }

  draft(subjectId: string): SubjectDraft {
    return this.drafts[subjectId] ?? { focus: "", objectives: [], groups: [] };
  }

  // What the card of a subject (or of the homeroom summary, under SUMMARY_KEY) needs to know: may it be written, is it done, its version.
  private unit(key: string) {
    if (key === SUMMARY_KEY) return this.narrative?.summary ?? undefined;
    return this.narrative?.subjects.find((row) => row.subject_id === key);
  }

  edit(subjectId: string, change: (draft: SubjectDraft) => SubjectDraft) {
    // A subject marked as done is not changed until it is reopened.
    if (this.unit(subjectId)?.done) return;
    this.drafts[subjectId] = change(this.draft(subjectId));
  }

  setFocus = (subjectId: string, focus: string) => this.edit(subjectId, (draft) => ({ ...draft, focus }));
  // An objective of a subject written per religion is for the religion given; each religion has up to REPORT_OBJECTIVES_MAX.
  addObjective = (subjectId: string, religion?: Religion) =>
    this.edit(subjectId, (draft) =>
      draft.objectives.filter((row) => row.religion === religion).length >= LIMITS.REPORT_OBJECTIVES_MAX ? draft : { ...draft, objectives: [...draft.objectives, { id: crypto.randomUUID(), text: "", ...(religion ? { religion } : {}), levels: {} }] },
    );
  setObjective = (subjectId: string, id: string, text: string) => this.edit(subjectId, (draft) => ({ ...draft, objectives: draft.objectives.map((row) => (row.id === id ? { ...row, text } : row)) }));
  setObjectiveReligion = (subjectId: string, id: string, religion: Religion) => this.edit(subjectId, (draft) => setObjectiveReligion(draft, id, religion, this.students));
  removeObjective = (subjectId: string, id: string) => this.edit(subjectId, (draft) => ({ ...draft, objectives: draft.objectives.filter((row) => row.id !== id) }));
  // The level of each student at an objective is set group by group, the way the students of a level are chosen.
  setObjectiveStudents = (subjectId: string, objectiveId: string, level: number, ids: string[]) => this.edit(subjectId, (draft) => setObjectiveStudents(draft, objectiveId, level, ids));
  // One cell of the grid: a student at an objective, or cleared with null.
  setStudentLevel = (subjectId: string, objectiveId: string, studentId: string, level: number | null) => this.edit(subjectId, (draft) => setStudentLevel(draft, objectiveId, studentId, level));
  setEveryone = (subjectId: string, objectiveId: string, level: number) => this.edit(subjectId, (draft) => setEveryone(draft, objectiveId, level, this.students));
  setText = (subjectId: string, level: number, part: NarrativePart, text: string) => this.edit(subjectId, (draft) => setText(draft, level, part, text));
  addGroup = (subjectId: string, level?: number) => this.edit(subjectId, (draft) => addGroup(draft, level, this.levels));
  removeGroup = (subjectId: string, level: number) => this.edit(subjectId, (draft) => removeGroup(draft, level));
  setLevel = (subjectId: string, from: number, to: number) => this.edit(subjectId, (draft) => setLevel(draft, from, to));
  setRest = (subjectId: string, level: number, on: boolean) => this.edit(subjectId, (draft) => setRest(draft, level, on));
  setStudents = (subjectId: string, level: number, ids: string[]) => this.edit(subjectId, (draft) => setStudents(draft, level, ids));
  toggleStudent = (subjectId: string, level: number, studentId: string, on: boolean) => this.edit(subjectId, (draft) => toggleStudent(draft, level, studentId, on));

  // Everyone or Selected Students on a level page, of the summary (the default) or of a Mid Semester or Semester subject.
  setSummaryScope(level: number, everyone: boolean, key: string = SUMMARY_KEY) {
    const draft = this.draft(key);
    const group = draft.groups.find((row) => row.level === level);
    if (!group || group.is_rest === everyone) return;
    if (!everyone) {
      this.edit(key, (current) => setSummarySelected(current, level, this.students));
      return;
    }
    this.edit(key, (current) => setSummaryEveryone(current, level));
  }

  setSummaryStudents(level: number, ids: string[], key: string = SUMMARY_KEY) {
    const selected = new Set(ids);
    const everyone = this.students.length > 0 && this.students.every((student) => selected.has(student.id));
    if (everyone) {
      this.edit(key, (current) => setSummaryEveryone(current, level));
      return;
    }
    const draft = this.draft(key);
    const current = draft.groups.find((group) => group.level === level)?.student_ids ?? [];
    const newlyMoved = ids.filter((id) => !current.includes(id));
    const fromOtherLevels = newlyMoved.filter((id) => draft.groups.some((group) => group.level !== level && (group.is_rest || group.student_ids.includes(id))));
    if (fromOtherLevels.length > 0) {
      this.edit(key, (value) => moveSummaryStudents(value, level, ids, this.students));
      return;
    }
    this.edit(key, (value) => setStudents(value, level, ids));
  }

  summaryMoveConfirmation(key: string = SUMMARY_KEY) {
    const taken = this.#taken[key];
    if (!taken) return null;
    const before = JSON.parse(taken) as SubjectDraft;
    const after = this.draft(key);
    const moves = summaryMoves(before, after, this.students);
    if (moves.length === 0) return null;
    const groups = moves.map(({ from, to, names }) => {
      const label = `${ClassNarrativeText.LEVEL} ${from} -> ${ClassNarrativeText.LEVEL} ${to}`;
      return `${label}\n${names.join("\n")}`;
    });
    return {
      title: ClassNarrativeText.SAVE_MOVES_TITLE,
      message: `${ClassNarrativeText.SAVE_MOVES_MESSAGE}\n\n${groups.join("\n\n")}`,
      confirmLabel: ClassNarrativeText.SAVE_MOVES_CONFIRM,
    };
  }

  changed(subjectId: string) {
    return JSON.stringify(this.draft(subjectId)) !== this.#taken[subjectId];
  }

  problems(subjectId: string): NarrativeProblem[] {
    const byReligion = this.narrative?.subjects.find((row) => row.subject_id === subjectId)?.by_religion ?? false;
    const problems = [...problemsOf(this.draft(subjectId)), ...(byReligion && unsetObjectives(this.draft(subjectId).objectives).length > 0 ? [NarrativeProblem.OBJECTIVE_RELIGION_MISSING] : [])];
    // A level page no student is in yet is not sent.
    return this.pagedLevels(subjectId) ? problems.filter((problem) => problem !== NarrativeProblem.GROUP_WITHOUT_STUDENTS) : problems;
  }

  available(subjectId: string, level: number) {
    return availableFor(this.draft(subjectId), level, this.students);
  }

  summaryStudentOptions(level: number, key: string = SUMMARY_KEY) {
    const draft = this.draft(key);
    return this.students.map((student) => {
      const at = draft.groups.find((group) => group.student_ids.includes(student.id)) ?? draft.groups.find((group) => group.is_rest);
      return { value: student.id, label: student.full_name, hint: at && at.level !== level ? `${ClassNarrativeText.LEVEL} ${at.level}` : undefined };
    });
  }

  restCount(subjectId: string) {
    return restCount(this.draft(subjectId), this.students);
  }

  leftOut(subjectId: string) {
    return leftOut(this.draft(subjectId), this.students);
  }

  // Save is off until there is something to save and nothing the server would refuse.
  summaryLevelProblem(level: number, key: string = SUMMARY_KEY): string | null {
    const group = this.draft(key).groups.find((row) => row.level === level);
    if (!group) return ClassNarrativeText.SELECT_STUDENT_FIRST;
    if (group.is_rest) return this.restCount(key) > 0 ? null : ClassNarrativeText.EVERYONE_EMPTY;
    return group.student_ids.length > 0 ? null : ClassNarrativeText.SELECT_STUDENT_FIRST;
  }

  canSave(subjectId: string, level?: number | null) {
    const subject = this.unit(subjectId);
    const pageReady = !this.pagedLevels(subjectId) || level == null || this.summaryLevelProblem(level, subjectId) === null;
    return !!subject?.can_write && !subject.done && this.saving === null && this.changed(subjectId) && this.problems(subjectId).length === 0 && pageReady;
  }

  async save(subjectId: string, level?: number | null) {
    const subject = this.unit(subjectId);
    if (!subject || !this.canSave(subjectId, level)) return;
    const moves = this.pagedLevels(subjectId) ? this.summaryMoveConfirmation(subjectId) : null;
    if (moves && !(await confirm.ask(moves))) return;
    this.saving = subjectId;
    const result = subjectId === SUMMARY_KEY ? await saveNarrativeSummary(this.classId, this.month, summaryRequestOf(this.draft(subjectId), subject.version), this.kind) : await saveNarrativeSubject(this.classId, this.month, subjectId, requestOf(this.draft(subjectId), subject.version), this.kind);
    this.saving = null;
    if (result.status === LoadStatus.OK) {
      // Only this subject is replaced: what others are writing in other cards stays.
      const own = result.data.subjects.find((row) => row.subject_id === subjectId);
      const fresh = subjectId === SUMMARY_KEY ? (result.data.summary ? draftOfSummary(result.data.summary, scaleLevels(result.data.scale)) : null) : own ? this.draftOfSubject(own, result.data.scale) : null;
      this.narrative = result.data;
      if (fresh) {
        this.drafts[subjectId] = fresh;
        this.#taken[subjectId] = JSON.stringify(fresh);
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
    const subject = this.unit(subjectId);
    return !!subject?.can_write && !subject.done && subject.version > 0 && !this.changed(subjectId) && !this.working && this.saving === null && this.doneProblems(subjectId).length === 0 && !this.hasOpenRevision(subjectId);
  }

  hasOpenRevision(subjectId: string) {
    const review = this.reviews.find((entry) => entry.decision === "REVISION_REQUESTED");
    if (!review) return false;
    const items = review.items ?? (review.targets ?? (review.target ? [review.target] : [])).map((target) => ({ target, status: NarrativeRevisionStatus.OPEN }));
    // Only an open point holds a section: one fixed or asked about is answered.
    return items.some((item) => {
      if (item.status !== NarrativeRevisionStatus.OPEN) return false;
      return subjectId === SUMMARY_KEY
        ? item.target.scope === "GENERAL" || item.target.scope === "SUMMARY" || item.target.scope === "SUMMARY_PART"
        : (item.target.scope === "SUBJECT" || item.target.scope === "SUBJECT_PART") && item.target.subject_id === subjectId;
    });
  }

  // What is still missing before the subject can be marked as done.
  doneProblems(subjectId: string): NarrativeDoneProblem[] {
    if (!this.unit(subjectId)) return [];
    return subjectId === SUMMARY_KEY ? summaryDoneProblemsOf(this.draft(subjectId), this.students, this.levels, this.subjectNames) : doneProblemsOf(this.draft(subjectId), this.kind, this.students, this.subjectNames, this.narrative?.subjects.find((row) => row.subject_id === subjectId)?.by_religion ?? false);
  }

  // The subjects of the class, for {subject_teacher:X}.
  get subjectNames() {
    return (this.narrative?.sections ?? []).filter((row) => row.key !== SUMMARY_KEY && !row.key.startsWith("event:")).map((row) => row.name);
  }

  // The words between braces of a text, or of the saved text of an event, that nothing fills.
  unknownWords(text: string) {
    return classUnknownTokens(text, this.subjectNames);
  }

  eventUnknownTokens(id: string) {
    return this.unknownWords(this.event(id)?.text ?? "");
  }

  // The words of the text some students have nothing for, shown to who decides; Approve waits for them, a revision does not.
  get tokenGaps() {
    return this.narrative?.can_decide ? this.narrative.token_gaps : [];
  }

  // The photos are reviewed with the words: a missing one holds Approve back like a word with nothing for a student.
  get photosShort() {
    return photosShort(this.narrative?.delivery ?? null);
  }

  // The narrative is at the last phase of its review, the sign-off: the photos are checked only there.
  get atLastPhase() {
    const review = this.narrative?.review;
    if (!review) return false;
    return review.phases.length <= 1 || review.phase === review.phases.length - 1;
  }

  get decisionBlocked() {
    return this.unclearLeft > 0 || ((this.tokenGaps.length > 0 || (this.photosShort && this.atLastPhase)) && this.revisionItems.length === 0);
  }

  canReopen(subjectId: string) {
    return !!this.unit(subjectId)?.can_reopen && !this.working;
  }

  // How many of the subjects that have a writer are done: the narrative goes to the editor when all are.
  get progress() {
    // The server counts every subject, also those the person does not see.
    if (this.narrative?.progress) return this.narrative.progress;
    const needed = [...(this.narrative?.subjects ?? []).filter((subject) => subject.has_writer), ...(this.narrative?.summary?.has_writer ? [this.narrative.summary] : [])];
    return { done: needed.filter((subject) => subject.done).length, total: needed.length, pending: [] };
  }

  isLastRequired(subjectId: string) {
    const pending = this.progress.pending ?? [];
    return pending.length === 1 && pending[0]?.key === subjectId;
  }

  async markDone(subjectId: string) {
    if (!this.canMarkDone(subjectId)) return;
    if (this.isLastRequired(subjectId) && !(await confirm.ask({ title: ClassNarrativeText.LAST_DONE_TITLE, message: ClassNarrativeText.LAST_DONE_MESSAGE, confirmLabel: ClassNarrativeText.LAST_DONE_CONFIRM }))) return;
    await this.settle(async () => {
      const result = subjectId === SUMMARY_KEY ? await markSummaryDone(this.classId, this.month, this.kind) : await markNarrativeDone(this.classId, this.month, subjectId, this.kind);
      return result.status === LoadStatus.OK ? { ok: true as const } : result;
    }, ClassNarrativeText.MARKED_DONE);
  }

  async reopen(subjectId: string) {
    if (!this.canReopen(subjectId)) return;
    // Before the editor decides, reopening pulls the whole narrative back from the editor, so it asks first.
    if (this.narrative?.status === NarrativeStatus.EDITOR_REVIEW && !(await confirm.ask({ title: ClassNarrativeText.REOPEN_PULL_TITLE, message: ClassNarrativeText.REOPEN_PULL_MESSAGE, confirmLabel: ClassNarrativeText.REOPEN_PULL_CONFIRM }))) return;
    await this.settle(async () => {
      const result = subjectId === SUMMARY_KEY ? await reopenSummary(this.classId, this.month, this.kind) : await reopenNarrative(this.classId, this.month, subjectId, this.kind);
      return result.status === LoadStatus.OK ? { ok: true as const } : result;
    }, ClassNarrativeText.REOPENED);
  }

  // The unclear points the editor has not yet answered: neither closed nor replied to by a saved point.
  get unclearLeft() {
    const replied = new Set(this.revisionItems.flatMap((item) => (item.reply_to ? [`${item.reply_to.review_id}:${item.reply_to.item_index}`] : [])));
    return this.reviews.reduce((sum, review) => sum + (review.items ?? []).filter((item, index) => item.status === NarrativeRevisionStatus.UNCLEAR && !replied.has(`${review.id}:${index}`)).length, 0);
  }

  // Why Approve or Send waits: an unclear point still needs the editor's answer.
  get decisionHint() {
    if (this.unclearLeft > 0) return unclearLeftMessage(this.unclearLeft);
    if (!this.decisionBlocked) return "";
    return this.tokenGaps.length > 0 ? ClassNarrativeText.TOKENS_MISSING_HINT : ClassNarrativeText.PHOTOS_MISSING_HINT;
  }

  // Something in Revisions waits for this person: an unclear point for the editor, an open point in a section the writer writes.
  get revisionsNeedYou() {
    const narrative = this.narrative;
    if (!narrative) return false;
    if (narrative.can_decide && this.unclearLeft > 0) return true;
    const own = [...narrative.subjects.filter((subject) => subject.can_write).map((subject) => subject.subject_id), ...(narrative.summary?.can_write ? [SUMMARY_KEY] : [])];
    return own.some((key) => this.hasOpenRevision(key));
  }

  // Whether a point of a revision is on a section of this person: everything for who reviews or sees it all, else the subjects they write, the summary or the
  // events of the homeroom teacher, and any point on the whole narrative.
  revisionMine(target: NarrativeRevisionTarget) {
    const narrative = this.narrative;
    if (!narrative || narrative.can_decide || narrative.sees_all || target.scope === "GENERAL") return true;
    if (target.scope === "SUMMARY" || target.scope === "SUMMARY_PART") return narrative.summary !== null;
    // A photo is the homeroom teacher's, or in the gallery of an activity its writers'.
    if (target.scope === "PHOTO") return target.subject_id ? narrative.subjects.some((row) => row.subject_id === target.subject_id) : narrative.summary !== null || narrative.can_add_event;
    if (target.scope === "EVENT") return narrative.can_add_event || narrative.events.some((row) => row.id === target.event_id && (row.can_write || row.can_reopen));
    return narrative.subjects.some((row) => row.subject_id === target.subject_id);
  }

  // The latest request holds an open point on a section of this person, so the panel opens on Revisions.
  get revisionsForYou() {
    const review = this.reviews.find((entry) => entry.decision === "REVISION_REQUESTED");
    const items = review?.items ?? (review?.targets ?? (review?.target ? [review.target] : [])).map((target) => ({ target, status: NarrativeRevisionStatus.OPEN }));
    return items.some((item) => item.status === NarrativeRevisionStatus.OPEN && this.revisionMine(item.target));
  }

  // Whether a saved point already answers this unclear one.
  repliedTo(reviewId: string, index: number) {
    return this.revisionItems.some((item) => item.reply_to?.review_id === reviewId && item.reply_to.item_index === index);
  }

  // Reply to an unclear point: a new point on the same words, kept with the one it answers.
  replyToUnclear(target: NarrativeRevisionTarget, reviewId: string, index: number) {
    const reply = unclearReply(target, reviewId, index);
    this.openRevision(reply.target, "", reply.quote, reply.replyTo);
  }

  async closeUnclear(reviewId: string, index: number) {
    if (!this.narrative?.can_decide) return;
    if (!(await confirm.ask({ title: ClassNarrativeText.CLOSE_POINT_TITLE, message: ClassNarrativeText.CLOSE_POINT_MESSAGE, confirmLabel: ClassNarrativeText.CLOSE_POINT_CONFIRM }))) return;
    await this.settle(async () => {
      const result = await closeNarrativeRevision(this.classId, this.month, reviewId, index, this.kind);
      return result.status === LoadStatus.OK ? { ok: true as const } : result;
    }, ClassNarrativeText.POINT_CLOSED);
  }

  async approve() {
    const narrative = this.narrative;
    if (!narrative?.can_decide || this.decisionBlocked) return;
    if (this.revisionItems.length > 0) {
      if (!(await confirm.ask({ title: ClassNarrativeText.SEND_REVISION_TITLE, message: sendRevisionMessage(this.revisionItems.length), confirmLabel: ClassNarrativeText.SEND_REVISION_CONFIRM }))) return;
      await this.requestRevision();
      return;
    }
    if (!(await confirm.ask({ title: ClassNarrativeText.APPROVE_TITLE, message: ClassNarrativeText.APPROVE_MESSAGE, confirmLabel: ClassNarrativeText.APPROVE_CONFIRM }))) return;
    await this.settle(async () => {
      const result = await decideNarrative(this.classId, this.month, { command: NarrativeCommand.APPROVE, comment: "", expected_version: narrative.version }, this.kind);
      return result.status === LoadStatus.OK ? { ok: true as const } : result;
    }, ClassNarrativeText.APPROVED);
  }

  get decisionAction() {
    return ClassNarrativeText.APPROVE;
  }

  get canRequestRevision() {
    return !this.working && this.comment.trim().length > 0;
  }

  // `selectedText` names the words to change, as a reply to an unclear point does; otherwise they are what is selected on the page.
  openRevision(target: NarrativeRevisionTarget = { scope: "GENERAL" }, sourceText = "", selectedText?: string, replyTo: RevisionReplyTo | null = null) {
    this.comment = "";
    this.revisionReplyTo = replyTo;
    this.revisionTarget = target;
    this.revisionSelectedText = selectedText ?? (typeof window === "undefined" ? "" : window.getSelection()?.toString().trim() ?? "");
    this.revisionSourceText = sourceText;
    this.refusal = null;
    this.asking = this.narrative?.can_decide === true;
  }

  // A photo was added or taken away: the photos of each student and the Final Check are read again, the words written so far stay as they are.
  async refreshPhotos() {
    const [narrative, overview] = await Promise.all([fetchNarrative(this.classId, this.month, this.kind), this.students_()]);
    if (narrative.status === LoadStatus.OK && this.narrative) this.narrative = { ...this.narrative, delivery: narrative.data.delivery };
    if (overview.status === LoadStatus.OK) this.overview = overview.data;
  }

  // The revision being written is about a photo: it has a dialog of its own.
  get askingPhoto() {
    return this.asking && this.revisionTarget.scope === "PHOTO";
  }

  // A point about the photos of one student, from the page of the student, while the narrative waits for this reviewer.
  get canRevisePhotos() {
    return this.narrative?.can_decide === true && this.narrative.status === NarrativeStatus.EDITOR_REVIEW;
  }

  openPhotoRevision(target: NarrativeRevisionTarget) {
    if (this.canRevisePhotos) this.openRevision(target, "", "");
  }

  closeRevision() {
    this.asking = false;
  }

  setComment(value: string) {
    this.comment = value;
  }

  setRevisionTarget(value: NarrativeRevisionTarget) {
    this.revisionTarget = value;
    this.revisionSourceText = "";
  }

  setRevisionSelectedText(value: string) {
    this.revisionSelectedText = value;
  }

  addRevision() {
    if (!this.canRequestRevision) return;
    const sourceCandidate = this.revisionSourceText.trim();
    const sourceText = sourceCandidate.length <= 600 ? sourceCandidate : "";
    this.revisionItems = [...this.revisionItems, { target: { ...this.revisionTarget, ...(this.revisionSelectedText.trim() ? { selected_text: this.revisionSelectedText.trim() } : {}), ...(sourceText ? { source_text: sourceText } : {}) }, comment: this.comment.trim(), ...(this.revisionReplyTo ? { reply_to: this.revisionReplyTo } : {}) }];
    this.comment = "";
    this.revisionReplyTo = null;
    this.revisionSelectedText = "";
    this.keepRevisions();
  }

  removeRevision(index: number) {
    this.revisionItems = this.revisionItems.filter((_, at) => at !== index);
    this.keepRevisions();
  }

  private keepRevisions() {
    if (this.narrative) writeRevisionDrafts(this.classId, this.kind, this.month, this.narrative.version, this.revisionItems);
  }

  saveRevisionDraft() {
    if (this.canRequestRevision) this.addRevision();
    this.asking = false;
  }

  async requestRevision() {
    const narrative = this.narrative;
    if (!narrative?.can_decide || (!this.canRequestRevision && this.revisionItems.length === 0)) return;
    const targets: { target: NarrativeRevisionTarget; comment: string; reply_to?: RevisionReplyTo }[] = [...this.revisionItems, ...(this.canRequestRevision ? [{ target: { ...this.revisionTarget, ...(this.revisionSelectedText.trim() ? { selected_text: this.revisionSelectedText.trim() } : {}) }, comment: this.comment.trim(), ...(this.revisionReplyTo ? { reply_to: this.revisionReplyTo } : {}) }] : [])];
    const comment = targets.map((item) => item.comment).join("\n");
    this.working = true;
    const result = await decideNarrative(this.classId, this.month, { command: NarrativeCommand.REQUEST_REVISION, comment, targets: targets.map((item) => item.target), revision_items: targets.map((item) => ({ target: item.target, comment: item.comment, ...(item.reply_to ? { reply_to: item.reply_to } : {}) })), expected_version: narrative.version }, this.kind);
    this.working = false;
    if (result.status === LoadStatus.OK) {
      this.asking = false;
      this.revisionItems = [];
      this.keepRevisions();
      await this.load();
      return;
    }
    this.refusal = "message" in result ? result.message : ClassNarrativeText.FAILED;
  }

  async resolveRevision(itemId: string, status: NarrativeRevisionStatus.RESOLVED | NarrativeRevisionStatus.UNCLEAR, note = "") {
    const separator = itemId.lastIndexOf(":");
    const reviewId = separator < 0 ? "" : itemId.slice(0, separator);
    const itemIndex = separator < 0 ? -1 : Number(itemId.slice(separator + 1));
    if (!reviewId || !Number.isInteger(itemIndex) || itemIndex < 0) return;
    const result = await resolveNarrativeRevision(this.classId, this.month, reviewId, itemIndex, { status, note }, this.kind);
    if (result.status === LoadStatus.OK) {
      toast.success(status === NarrativeRevisionStatus.RESOLVED ? "Revision marked as addressed." : "Revision marked as unclear.");
      await this.load();
    } else toast.error("message" in result ? result.message : result.status === LoadStatus.NOT_FOUND ? "The revision could not be found." : result.status === LoadStatus.FORBIDDEN ? "You cannot update this revision." : "The revision could not be updated.");
  }

  event(id: string) {
    return this.narrative?.events.find((row) => row.id === id);
  }

  eventDraft(id: string) {
    return this.eventDrafts[id] ?? { title: "", text: "" };
  }

  setEvent(id: string, change: Partial<{ title: string; text: string }>) {
    if (this.event(id)?.done) return;
    this.eventDrafts[id] = { ...this.eventDraft(id), ...change };
  }

  eventChanged(id: string) {
    return JSON.stringify(this.eventDraft(id)) !== this.#eventTaken[id];
  }

  // Save needs a change and a name; Done needs it saved, with words, and no open revision point on it.
  canSaveEvent(id: string) {
    const event = this.event(id);
    return !!event?.can_write && !event.done && this.saving === null && this.eventChanged(id) && this.eventDraft(id).title.trim() !== "";
  }

  canMarkEventDone(id: string) {
    const event = this.event(id);
    return !!event?.can_write && !event.done && !this.eventChanged(id) && event.text.trim() !== "" && !this.working && this.saving === null && !this.hasOpenEventRevision(id) && this.eventUnknownTokens(id).length === 0;
  }

  hasOpenEventRevision(id: string) {
    const review = this.reviews.find((entry) => entry.decision === "REVISION_REQUESTED");
    return (review?.items ?? []).some((item) => item.status === NarrativeRevisionStatus.OPEN && item.target.scope === "EVENT" && item.target.event_id === id);
  }

  // Whoever writes the events: the homeroom teacher of a Mid Semester or Semester narrative still being written.
  get canAddEvent() {
    return !!this.narrative?.can_add_event && !this.working;
  }

  // Adds an event by its name and gives its page.
  async addEvent(title: string): Promise<string | null> {
    if (!this.canAddEvent || title.trim() === "") return null;
    this.working = true;
    const before = new Set(this.narrative?.events.map((row) => row.id));
    const result = await addNarrativeEvent(this.classId, this.month, { expected_version: 0, title: title.trim(), text: "" }, this.kind);
    this.working = false;
    if (result.status !== LoadStatus.OK) {
      toast.error("message" in result ? result.message : ClassNarrativeText.FAILED);
      return null;
    }
    this.take(result.data);
    toast.success(ClassNarrativeText.EVENT_ADDED);
    return result.data.events.find((row) => !before.has(row.id))?.id ?? null;
  }

  async saveEvent(id: string) {
    const event = this.event(id);
    if (!event || !this.canSaveEvent(id)) return;
    this.saving = eventKey(id);
    const draft = this.eventDraft(id);
    const result = await saveNarrativeEvent(this.classId, this.month, id, { expected_version: event.version, title: draft.title.trim(), text: draft.text.trim() }, this.kind);
    this.saving = null;
    if (result.status === LoadStatus.OK) {
      this.narrative = result.data;
      const fresh = result.data.events.find((row) => row.id === id);
      if (fresh) {
        this.eventDrafts[id] = { title: fresh.title, text: fresh.text };
        this.#eventTaken[id] = JSON.stringify(this.eventDrafts[id]);
      }
      toast.success(ClassNarrativeText.SAVED);
      return;
    }
    toast.error("message" in result ? result.message : ClassNarrativeText.FAILED);
    if (result.status === LoadStatus.CONFLICT) await this.load();
  }

  async markEventDone(id: string) {
    if (!this.canMarkEventDone(id)) return;
    if (this.isLastRequired(eventKey(id)) && !(await confirm.ask({ title: ClassNarrativeText.LAST_DONE_TITLE, message: ClassNarrativeText.LAST_DONE_MESSAGE, confirmLabel: ClassNarrativeText.LAST_DONE_CONFIRM }))) return;
    await this.settle(async () => {
      const result = await markEventDone(this.classId, this.month, id, this.kind);
      return result.status === LoadStatus.OK ? { ok: true as const } : result;
    }, ClassNarrativeText.MARKED_DONE);
  }

  async reopenEvent(id: string) {
    if (!this.event(id)?.can_reopen || this.working) return;
    if (this.narrative?.status === NarrativeStatus.EDITOR_REVIEW && !(await confirm.ask({ title: ClassNarrativeText.REOPEN_PULL_TITLE, message: ClassNarrativeText.REOPEN_PULL_MESSAGE, confirmLabel: ClassNarrativeText.REOPEN_PULL_CONFIRM }))) return;
    await this.settle(async () => {
      const result = await reopenEvent(this.classId, this.month, id, this.kind);
      return result.status === LoadStatus.OK ? { ok: true as const } : result;
    }, ClassNarrativeText.REOPENED);
  }

  // Taking an event away takes its words with it, so it asks first.
  async removeEvent(id: string): Promise<boolean> {
    const event = this.event(id);
    if (!event?.can_write || this.working) return false;
    if (!(await confirm.ask({ title: ClassNarrativeText.EVENT_REMOVE_TITLE, message: `${event.title}. ${ClassNarrativeText.EVENT_REMOVE_MESSAGE}`, confirmLabel: ClassNarrativeText.EVENT_REMOVE }))) return false;
    let removed = false;
    await this.settle(async () => {
      const result = await removeNarrativeEvent(this.classId, this.month, id, this.kind);
      removed = result.status === LoadStatus.OK;
      return removed ? { ok: true as const } : result;
    }, ClassNarrativeText.EVENT_REMOVED);
    return removed;
  }

  // Back to Draft: an approved narrative back to its writers, with the reason.
  returning = $state(false);
  returnReason = $state("");

  get canSubmitReturn() {
    const reason = this.returnReason.trim();
    return !this.working && reason.length > 0 && reason.length <= LIMITS.NARRATIVE_RETURN_REASON_MAX;
  }

  openReturn() {
    if (!this.narrative?.can_return) return;
    this.returnReason = "";
    this.returning = true;
  }

  closeReturn() {
    this.returning = false;
  }

  async returnToDraft() {
    const narrative = this.narrative;
    if (!narrative?.can_return || !this.canSubmitReturn) return;
    await this.settle(async () => {
      const result = await returnNarrative(this.classId, this.month, { reason: this.returnReason.trim(), expected_version: narrative.version }, this.kind);
      if (result.status !== LoadStatus.OK) return result;
      this.returning = false;
      return { ok: true as const };
    }, ClassNarrativeText.RETURNED);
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
