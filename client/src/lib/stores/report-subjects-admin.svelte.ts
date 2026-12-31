import { fetchClassReviewCandidates, fetchClassReviewChain, fetchGradeSetup, fetchReviewCandidates, mergeSubject, saveClassReviewChain, saveGradeSubjects, saveReportScale, saveReviewChain, saveSubjectScale, saveUnitSubjectScales } from "#lib/api/class-report-api.ts";
import { fetchAcademicYears } from "#lib/api/academic-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
import { endsWithSignOff, NARRATIVE_KIND_LABEL, NarrativeKind, REVIEW_KIND_LABEL, REVIEW_GROUP_KINDS, REVIEW_GROUP_LABEL, ReportScaleText, ReviewChainText, ReviewGroup, ReviewKind, ReviewPhaseName, ReviewPhaseRole, ReviewScope } from "#lib/constants/class-narrative.ts";
import { ReportScale, ReportSetupConfirmText, ReportSubjectsText, SubjectScaleText } from "#lib/constants/class-report.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { Baseline } from "#lib/stores/baseline.svelte.ts";
import { TableViewState } from "#lib/stores/table-view.svelte.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { fitsRole, reviewPhaseName, reviewPhaseRole } from "#lib/utils/class-narrative.ts";
import { chainMessage, chainWarnings, changedScales, changedSubjectCount, levelsMessage, programChainMessage, savedScale, savedSubjectScale, scaleOptionsOf, scaleValid, subjectsMessage, unitItem, unitOfItem, unitRows, weeklyChainMessage, type UnitSubjectRow } from "#lib/utils/report-subjects.ts";
import { FROM_START, hasPeriods, periodName, periodOptions, removeVersionMessage, sinceName, startOf, versionAt, versionBefore, versionInForce } from "#lib/utils/review-periods.ts";
import { todayIn } from "#lib/utils/school-date.ts";
import type { AcademicYear } from "#lib/validation/academic.ts";
import type { ChainVersion, GradeSetup, GradeSection, ReviewCandidate, ReviewChainSetup } from "#lib/validation/class-report.ts";

// The fewest phases of a class report: a review and the sign-off.
const REVIEW_PHASES_MIN = 2;

// /report-subjects: the subjects of one grade at a time, each with the scale it is marked on.
export class ReportSubjectsAdminState {
  // The pages of the unit parts list units, not grades.
  constructor(readonly unitsOnly = false) {}

  status = $state<LoadStatus>(LoadStatus.LOADING);
  setup = $state<GradeSetup | null>(null);
  gradeId = $state("");
  // subject id -> scale, for the subjects that are in the report of the grade.
  chosen = $state<Record<string, ReportScale>>({});
  saving = $state(false);
  // The subject that is being merged away, and the one it goes into.
  mergeFrom = $state<{ id: string; name: string } | null>(null);
  mergeInto = $state("");
  merging = $state(false);
  mergeRefusal = $state<string | null>(null);
  refusal = $state<string | null>(null);
  // The phases the unit of the grade uses to review a narrative, each the ids of its reviewers, the people who can be picked, and whether it is being saved.
  // Which document the phases are of, and its phases.
  kind = $state<ReviewKind>(ReviewKind.CLASS_REPORT);
  // The period the phases shown start from (a class report chain only): FROM_START, or a month.
  period = $state(FROM_START);
  // The school years, for the months and semesters a chain can start from.
  years = $state<AcademicYear[]>([]);
  phases = $state<string[][]>([]);
  // The phases copied, to paste into another report of the same group or another unit.
  copied = $state<{ group: ReviewGroup; signs: boolean; phases: string[][] } | null>(null);
  candidates = $state<ReviewCandidate[]>([]);
  savingChain = $state(false);
  // The names of the levels of the unit for one kind of report, lowest first.
  scaleKind = $state<NarrativeKind>(NarrativeKind.MID_SEMESTER);
  levels = $state<string[]>([]);
  savingScale = $state(false);
  // The names of the levels of one subject scale of the unit, lowest first.
  subjectScale = $state<ReportScale>(ReportScale.BEGINNER);
  subjectLevels = $state<string[]>([]);
  savingSubjectScale = $state(false);
  // All Grades of a unit: the unit, and the scale chosen for each subject of its grades (null while they differ).
  unitId = $state("");
  classId = $state("");
  classScope = $state<ReviewScope>(ReviewScope.UNIT);
  classChain = $state<ReviewChainSetup | null>(null);
  unitChosen = $state<Record<string, ReportScale | null>>({});
  savingUnit = $state(false);
  readonly #unitBaseline = new Baseline(() => this.unitChosen);
  readonly #scaleBaseline = new Baseline(() => this.levels);
  readonly #subjectScaleBaseline = new Baseline(() => this.subjectLevels);
  readonly #baseline = new Baseline(() => this.chosen);
  readonly #chainBaseline = new Baseline(() => this.phases);

  readonly grade = $derived(this.setup?.grades.find((row) => row.id === this.gradeId) ?? null);
  // The subjects of the grade are Central's: they are shown, and only their scale is chosen.
  get fromCentral() {
    return this.grade?.from_central ?? false;
  }

  // The subjects shown for the grade: its own when Central lists them, else every one that can be chosen.
  get shown() {
    const all = this.setup?.subjects ?? [];
    return this.fromCentral ? all.filter((row) => row.id in this.chosen) : all;
  }

  // The item open in the list: a grade, or All Grades of a unit.
  get selected() {
    return this.unitId ? unitItem(this.unitId) : this.gradeId;
  }

  get unitRows() {
    return this.unitId ? unitRows(this.setup?.grades ?? [], this.unitId) : [];
  }

  // Search and paging of the subjects of the grade and of All Grades; what is ticked or chosen stays in the state, on every page.
  readonly gradeView = new TableViewState<{ id: string; name: string }>({ rows: () => this.shown, searchTexts: (row) => [row.name], sortValue: () => "" });
  readonly unitView = new TableViewState<UnitSubjectRow>({ rows: () => this.unitRows, searchTexts: (row) => [row.name], sortValue: () => "" });

  get unitDirty() {
    return this.unitId !== "" && this.#unitBaseline.dirty;
  }

  get canSaveUnit() {
    return this.unitDirty && !this.savingUnit && changedScales(this.unitRows, this.unitChosen).length > 0;
  }

  setUnitScale(subjectId: string, scale: ReportScale) {
    this.unitChosen = { ...this.unitChosen, [subjectId]: scale };
  }

  async saveUnit() {
    if (!this.canSaveUnit) return;
    const count = changedScales(this.unitRows, this.unitChosen).length;
    const sure = await confirm.ask({ title: ReportSetupConfirmText.UNIT_TITLE, message: subjectsMessage(count, this.unit?.name ?? "", ReportSetupConfirmText.UNIT_EFFECT), confirmLabel: ReportSetupConfirmText.SAVE });
    if (!sure) return;
    this.savingUnit = true;
    this.refusal = null;
    const result = await saveUnitSubjectScales(this.unitId, changedScales(this.unitRows, this.unitChosen));
    this.savingUnit = false;
    if (result.status !== LoadStatus.OK) {
      this.refusal = "message" in result ? result.message : ReportSubjectsText.SAVE_FAILED;
      return;
    }
    toast.success(ReportSubjectsText.SAVED);
    await this.load();
  }

  // The unit of the chosen grade, or the unit chosen whole, whose chain and levels are set here.
  get unit() {
    const id = this.unitId || this.grade?.unit?.id;
    return id ? (this.setup?.units.find((row) => row.id === id) ?? null) : null;
  }

  get classes() {
    const unitId = this.unitId || this.grade?.unit?.id;
    return this.setup?.grades.filter((grade) => grade.unit?.id === unitId).flatMap((grade) => grade.classes.map((klass) => ({ ...klass, gradeId: grade.id, gradeName: grade.name }))) ?? [];
  }

  get activeClass() {
    return this.classes.find((klass) => klass.id === this.classId) ?? null;
  }

  get chainDirty() {
    return this.unit !== null && this.#chainBaseline.dirty;
  }

  // The reports are set in two groups, General and IEP; the other one opens only while nothing is unsaved.
  get group() {
    return REVIEW_GROUP_KINDS[ReviewGroup.IEP].includes(this.kind) ? ReviewGroup.IEP : ReviewGroup.GENERAL;
  }

  get groupOptions() {
    return Object.values(ReviewGroup).map((value) => ({ value, label: REVIEW_GROUP_LABEL[value], disabled: this.chainDirty && value !== this.group }));
  }

  get kindOptions() {
    return REVIEW_GROUP_KINDS[this.group].map((value) => ({ value, label: REVIEW_KIND_LABEL[value] }));
  }

  // The weeks of the IEP have one phase of reviewers, with no sign-off.
  get signs() {
    return endsWithSignOff(this.kind);
  }

  get minPhases() {
    return this.signs ? REVIEW_PHASES_MIN : 1;
  }

  get hint() {
    if (this.kind === ReviewKind.IEP_PROGRAM) return ReviewChainText.HINT_PROGRAM;
    return this.signs ? ReviewChainText.HINT : ReviewChainText.HINT_WEEKLY;
  }

  // Said while the weeks or the Plan IEP have no reviewers of their own: the coordinators decide.
  get unsetNote() {
    if (this.savedPhases.length > 0) return null;
    if (this.kind === ReviewKind.IEP_PROGRAM) return ReviewChainText.PROGRAM_UNSET;
    return this.signs ? null : ReviewChainText.WEEKLY_UNSET;
  }

  // Only a class report has phases for one class; those of the IEP are of the whole unit.
  get hasClassScope() {
    return this.group === ReviewGroup.GENERAL;
  }

  showGroup(group: ReviewGroup) {
    const unit = this.unit;
    if (group === this.group || this.chainDirty) return;
    if (this.classScope === ReviewScope.CLASS && unit) this.pickUnit(unit.id);
    this.showKind(REVIEW_GROUP_KINDS[group][0]!);
  }

  // What the unit still needs, said while its whole phases are shown.
  get warnings() {
    return this.unit && this.classScope === ReviewScope.UNIT ? chainWarnings(this.unit, this.group, this.kind) : [];
  }

  // Every version of the chain of the document chosen, oldest first.
  get versions(): ChainVersion[] {
    if (this.classScope === ReviewScope.CLASS && this.classChain) return this.classChain.versions.length > 0 ? this.classChain.versions : this.classChain.phases.length > 0 ? [{ effective_from: null, phases: this.classChain.phases }] : [];
    const chain = this.unit?.chains.find((row) => row.kind === this.kind);
    if (!chain) return [];
    return chain.versions.length > 0 ? chain.versions : chain.phases.length > 0 ? [{ effective_from: null, phases: chain.phases }] : [];
  }

  // Whether the phases are set per period: for the class reports, not the IEP.
  get hasPeriods() {
    return hasPeriods(this.kind);
  }

  get periodOptions() {
    return this.hasPeriods ? periodOptions(this.kind, this.years, this.versions, todayIn(SCHOOL_TIME_ZONE)) : [];
  }

  // The version that starts at the period shown, if it has its own.
  get ownVersion() {
    return versionAt(this.versions, this.period);
  }

  // The phases shown for the period: its own, or those it follows from an earlier period.
  get savedPhases() {
    return (this.ownVersion ?? versionInForce(this.versions, this.period))?.phases ?? [];
  }

  // Under the period without its own phases: which phases it follows, and that saving starts its own.
  get periodNote() {
    if (!this.hasPeriods || this.ownVersion) return null;
    const followed = versionInForce(this.versions, this.period);
    const here = sinceName(this.periodOptions, this.period);
    const start = `${ReviewChainText.SAVING_STARTS} ${here}.`;
    return followed ? `${ReviewChainText.FOLLOWS} ${sinceName(this.periodOptions, startOf(followed))}. ${start}` : `${ReviewChainText.NONE_YET} ${start}`;
  }

  // Shows the phases of another document; its periods differ, so it opens from the start. What was changed and not saved is dropped, so the choice is
  // offered only while nothing is.
  showKind(kind: ReviewKind) {
    if (kind !== this.kind) this.period = FROM_START;
    this.kind = kind;
    if (this.classScope === ReviewScope.CLASS && this.classId) void this.loadClassChain();
    else this.#showPhases();
    void this.loadCandidates();
  }

  // Shows the phases of another period, under the same rule.
  pickPeriod(period: string) {
    this.period = period;
    this.#showPhases();
  }

  #showPhases() {
    const saved = this.savedPhases.map((phase) => phase.reviewers.map((row) => row.id));
    // What is not set yet is shown empty: a review and a sign-off, or the one phase of the weeks.
    this.phases = [...saved, [], []].slice(0, Math.max(saved.length, this.minPhases));
    this.#chainBaseline.reset();
  }

  // A later version can be taken away (the first one stays), while nothing is changed.
  get isLaterVersion() {
    return this.hasPeriods && this.period !== FROM_START && this.ownVersion !== null;
  }

  get canRemoveVersion() {
    return this.isLaterVersion && !this.chainDirty && !this.savingChain;
  }

  // Takes away the phases of the period shown: its periods go back to the version before, which is said first.
  async removeVersion() {
    const unit = this.unit;
    if (!unit || !this.canRemoveVersion) return;
    const previous = versionBefore(this.versions, this.period);
    const message = removeVersionMessage(periodName(this.periodOptions, this.period), previous ? sinceName(this.periodOptions, startOf(previous)) : null);
    if (!(await confirm.ask({ title: ReportSetupConfirmText.REMOVE_VERSION_TITLE, message, confirmLabel: ReportSetupConfirmText.REMOVE }))) return;
    this.savingChain = true;
    const result = this.classScope === ReviewScope.CLASS && this.classId ? await saveClassReviewChain(this.classId, this.kind, [], this.period) : await saveReviewChain(unit.id, this.kind, [], this.period);
    this.savingChain = false;
    if (result.status !== LoadStatus.OK) return void toast.error("message" in result ? result.message : ReviewChainText.FAILED);
    toast.success(ReviewChainText.VERSION_REMOVED);
    await this.load();
  }

  // The school years, read once, for the periods a chain can start from.
  async loadPeriods() {
    if (this.years.length > 0) return;
    const result = await fetchAcademicYears();
    if (result.status === LoadStatus.OK) this.years = result.data;
  }

  get canAddPhase() {
    return this.signs && this.phases.length < LIMITS.REVIEW_PHASES_MAX;
  }

  // Every phase has a reviewer, and there is a review and a sign-off: what the server needs.
  get canSaveChain() {
    return this.chainDirty && !this.savingChain && this.phases.length >= this.minPhases && this.phases.every((ids, index) => ids.length > 0 && this.roleProblem(index) === null);
  }

  // Whether a phase is left without a reviewer, so the page says so.
  isEmpty(index: number) {
    return (this.phases[index]?.length ?? 0) === 0;
  }

  // What is wrong with a phase, under its box. Phases nobody has filled in yet say nothing until something is picked.
  phaseError(index: number): string | undefined {
    if (!this.isEmpty(index)) return this.roleProblem(index) ?? undefined;
    if (!this.chainDirty && this.phases.every((ids) => ids.length === 0)) return undefined;
    return this.roleOf(index) === ReviewPhaseRole.SIGN_OFF ? ReviewChainText.NO_SIGN_OFF : ReviewChainText.NO_REVIEWERS;
  }

  // The role of a phase by its place in the chain being set.
  roleOf(index: number) {
    return reviewPhaseRole(index, this.phases.length);
  }

  // The people a phase can pick: those with the permission of its role, and nobody who is already in another phase.
  optionsFor(index: number) {
    const taken = new Set(this.phases.flatMap((ids, at) => (at === index ? [] : ids)));
    const role = this.roleOf(index);
    const picked = new Set(this.phases[index] ?? []);
    // Who is picked stays listed, so a misfit can be seen and taken out.
    return this.candidates.filter((row) => !taken.has(row.id) && (picked.has(row.id) || fitsRole(row, role))).map((row) => ({ value: row.id, label: row.name }));
  }

  // A reviewer picked who lacks the permission of the phase, as after adding or moving a phase: said under the box, and it holds Save.
  roleProblem(index: number): string | null {
    const role = this.roleOf(index);
    const known = new Map(this.candidates.map((row) => [row.id, row]));
    const misfit = (this.phases[index] ?? []).some((id) => {
      const candidate = known.get(id);
      return candidate !== undefined && !fitsRole(candidate, role);
    });
    if (!misfit) return null;
    const iep = this.group === ReviewGroup.IEP;
    if (role === ReviewPhaseRole.SIGN_OFF) return iep ? ReviewChainText.ROLE_SIGN_OFF_ONLY_IEP : ReviewChainText.ROLE_SIGN_OFF_ONLY;
    return iep ? ReviewChainText.ROLE_REVIEW_ONLY_IEP : ReviewChainText.ROLE_REVIEW_ONLY;
  }

  // A new phase is a review: it goes before the sign-off, which stays last.
  addPhase() {
    if (!this.canAddPhase) return;
    const at = this.phases.length - 1;
    this.phases = [...this.phases.slice(0, at), [], ...this.phases.slice(at)];
  }

  // The sign-off stays, and so does the last review before it.
  canRemovePhase(index: number) {
    return index < this.phases.length - 1 && this.phases.length > REVIEW_PHASES_MIN;
  }

  // A review moves among the reviews, never past the sign-off.
  canMovePhase(index: number, step: -1 | 1) {
    const last = this.phases.length - 2;
    return index <= last && index + step >= 0 && index + step <= last;
  }

  removePhase(index: number) {
    if (!this.canRemovePhase(index)) return;
    this.phases = this.phases.filter((_, at) => at !== index);
  }

  movePhase(index: number, step: -1 | 1) {
    const to = index + step;
    if (!this.canMovePhase(index, step)) return;
    const next = [...this.phases];
    [next[index], next[to]] = [next[to]!, next[index]!];
    this.phases = next;
  }

  // What a phase is called, by its place in the chain being set.
  phaseNameOf(index: number) {
    return this.signs ? reviewPhaseName(index, this.phases.length) : ReviewPhaseName.REVIEWER;
  }

  get canCopy() {
    return this.phases.length > 0 && this.phases.some((ids) => ids.length > 0);
  }

  copyPhases() {
    if (!this.canCopy) return;
    this.copied = { group: this.group, signs: this.signs, phases: this.phases.map((ids) => [...ids]) };
    toast.success(ReviewChainText.COPIED);
  }

  // Pasting gives something only within the group it was copied from, between reports with the same kind of phases, and when it differs from what is shown.
  get canPaste() {
    return this.copied?.group === this.group && this.copied.signs === this.signs && !this.savingChain && JSON.stringify(this.copied.phases) !== JSON.stringify(this.phases);
  }

  // The copied phases here, keeping only the people who can review this report type in this unit; a phase left with nobody asks for a reviewer.
  pastePhases() {
    if (!this.copied || !this.canPaste) return;
    const known = new Map(this.candidates.map((row) => [row.id, row]));
    const copied = this.copied.phases.slice(0, LIMITS.REVIEW_PHASES_MAX);
    const phases = copied.map((ids, at) => ids.filter((id) => {
      const candidate = known.get(id);
      return candidate !== undefined && fitsRole(candidate, reviewPhaseRole(at, copied.length));
    }));
    const dropped = this.copied.phases.flat().length !== phases.flat().length;
    this.phases = phases;
    if (dropped) toast.info(ReviewChainText.PASTE_DROPPED);
    else toast.success(ReviewChainText.PASTED);
  }

  setReviewers(index: number, ids: string[]) {
    this.phases = this.phases.map((row, at) => (at === index ? ids.slice(0, LIMITS.REVIEWERS_PER_PHASE_MAX) : row));
  }

  // What saving does, said before it: each kind of document in its own words.
  #chainMessage(unit: string, from: string | null) {
    if (this.kind === ReviewKind.IEP_PROGRAM) return programChainMessage(this.phases.length, unit);
    if (!this.signs) return weeklyChainMessage(unit);
    return chainMessage(this.phases.length, REVIEW_KIND_LABEL[this.kind], unit, from ? periodName(this.periodOptions, from) : null);
  }

  async saveChain() {
    const unit = this.unit;
    if (!unit || !this.canSaveChain) return;
    const from = this.hasPeriods && this.period !== FROM_START ? this.period : null;
    const message = this.#chainMessage(unit.name, from);
    const sure = await confirm.ask({ title: ReportSetupConfirmText.CHAIN_TITLE, message, confirmLabel: ReportSetupConfirmText.SAVE });
    if (!sure) return;
    this.savingChain = true;
    const result = this.classScope === ReviewScope.CLASS && this.classId ? await saveClassReviewChain(this.classId, this.kind, this.phases, from) : await saveReviewChain(unit.id, this.kind, this.phases, from);
    this.savingChain = false;
    if (result.status !== LoadStatus.OK) return void toast.error("message" in result ? result.message : ReviewChainText.FAILED);
    toast.success(ReviewChainText.SAVED);
    await this.load();
  }

  // Shows the levels of another kind of report; what was not saved is dropped, so the choice is offered only while nothing is changed.
  showScale(kind: NarrativeKind) {
    this.scaleKind = kind;
    this.levels = savedScale(this.unit?.scales ?? [], kind);
    this.#scaleBaseline.reset();
  }

  get scaleDirty() {
    return this.unit !== null && this.#scaleBaseline.dirty;
  }

  get canAddLevel() {
    return this.levels.length < LIMITS.SCALE_LEVELS_MAX;
  }

  get canRemoveLevel() {
    return this.levels.length > LIMITS.SCALE_LEVELS_MIN;
  }

  get canSaveScale() {
    return this.scaleDirty && !this.savingScale && scaleValid(this.levels);
  }

  addLevel() {
    if (this.canAddLevel) this.levels = [...this.levels, ""];
  }

  removeLevel(index: number) {
    if (this.canRemoveLevel) this.levels = this.levels.filter((_, at) => at !== index);
  }

  setLevelName(index: number, name: string) {
    this.levels = this.levels.map((row, at) => (at === index ? name.slice(0, LIMITS.SCALE_LEVEL_NAME_MAX) : row));
  }

  async saveScale() {
    const unit = this.unit;
    if (!unit || !this.canSaveScale) return;
    const message = `${NARRATIVE_KIND_LABEL[this.scaleKind]}: ${levelsMessage(savedScale(unit.scales, this.scaleKind), this.levels, ReportScaleText.APPLIES)}`;
    if (!(await confirm.ask({ title: ReportSetupConfirmText.LEVELS_TITLE, message, confirmLabel: ReportSetupConfirmText.SAVE }))) return;
    this.savingScale = true;
    const result = await saveReportScale(unit.id, this.scaleKind, this.levels.map((name) => name.trim()));
    this.savingScale = false;
    if (result.status !== LoadStatus.OK) return void toast.error("message" in result ? result.message : ReportScaleText.FAILED);
    toast.success(ReportScaleText.SAVED);
    await this.load();
  }

  // The scales a subject of the unit can be marked on, each with the names of its levels.
  get scaleOptions() {
    return scaleOptionsOf(this.unit?.subject_scales ?? []);
  }

  // Shows the levels of the other subject scale; what was not saved is dropped, so the choice is offered only while nothing is changed.
  showSubjectScale(scale: ReportScale) {
    this.subjectScale = scale;
    this.subjectLevels = savedSubjectScale(this.unit?.subject_scales ?? [], scale);
    this.#subjectScaleBaseline.reset();
  }

  get subjectScaleDirty() {
    return this.unit !== null && this.#subjectScaleBaseline.dirty;
  }

  get canAddSubjectLevel() {
    return this.subjectLevels.length < LIMITS.SCALE_LEVELS_MAX;
  }

  get canRemoveSubjectLevel() {
    return this.subjectLevels.length > LIMITS.SCALE_LEVELS_MIN;
  }

  get canSaveSubjectScale() {
    return this.subjectScaleDirty && !this.savingSubjectScale && scaleValid(this.subjectLevels);
  }

  addSubjectLevel() {
    if (this.canAddSubjectLevel) this.subjectLevels = [...this.subjectLevels, ""];
  }

  removeSubjectLevel(index: number) {
    if (this.canRemoveSubjectLevel) this.subjectLevels = this.subjectLevels.filter((_, at) => at !== index);
  }

  setSubjectLevelName(index: number, name: string) {
    this.subjectLevels = this.subjectLevels.map((row, at) => (at === index ? name.slice(0, LIMITS.SCALE_LEVEL_NAME_MAX) : row));
  }

  async saveSubjectScale() {
    const unit = this.unit;
    if (!unit || !this.canSaveSubjectScale) return;
    const message = levelsMessage(savedSubjectScale(unit.subject_scales, this.subjectScale), this.subjectLevels, SubjectScaleText.APPLIES);
    if (!(await confirm.ask({ title: ReportSetupConfirmText.SCALE_TITLE, message, confirmLabel: ReportSetupConfirmText.SAVE }))) return;
    this.savingSubjectScale = true;
    const result = await saveSubjectScale(unit.id, this.subjectScale, this.subjectLevels.map((name) => name.trim()));
    this.savingSubjectScale = false;
    if (result.status !== LoadStatus.OK) return void toast.error("message" in result ? result.message : SubjectScaleText.FAILED);
    toast.success(SubjectScaleText.SAVED);
    await this.load();
  }

  // Something differs from what is saved, so the bar that saves is shown.
  get dirty() {
    return this.grade !== null && this.#baseline.dirty;
  }

  // The subjects it can go into: every other one.
  get mergeTargets() {
    return (this.setup?.subjects ?? []).filter((row) => row.id !== this.mergeFrom?.id);
  }

  // Said back before it is done, naming both.
  get mergeSentence() {
    const target = this.mergeTargets.find((row) => row.id === this.mergeInto);
    return this.mergeFrom && target ? `${this.mergeFrom.name} ${ReportSubjectsText.MERGE_INTO_WORD} ${target.name}. ${ReportSubjectsText.MERGE_WARNING}` : ReportSubjectsText.MERGE_PICK;
  }

  get canMerge() {
    return this.mergeFrom !== null && this.mergeInto !== "" && !this.merging;
  }

  startMerge(subject: { id: string; name: string }) {
    this.mergeFrom = subject;
    this.mergeInto = "";
    this.mergeRefusal = null;
  }

  cancelMerge() {
    this.mergeFrom = null;
  }

  async merge() {
    if (!this.canMerge || !this.mergeFrom) return;
    this.merging = true;
    this.mergeRefusal = null;
    const result = await mergeSubject(this.mergeFrom.id, this.mergeInto);
    this.merging = false;
    if (result.status !== LoadStatus.OK) {
      this.mergeRefusal = "message" in result ? result.message : ReportSubjectsText.MERGE_FAILED;
      return;
    }
    this.mergeFrom = null;
    toast.success(ReportSubjectsText.MERGED);
    await this.load();
  }

  get canSave() {
    return this.grade !== null && !this.saving && this.#baseline.dirty;
  }

  async load() {
    this.status = LoadStatus.LOADING;
    const shownUnit = this.unit?.id ?? this.unitId;
    const result = await fetchGradeSetup();
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.setup = result.data;
    this.status = LoadStatus.OK;
    if (this.unitsOnly) {
      const units = result.data.units.map((row) => row.id);
      return this.pickUnit(units.includes(shownUnit) ? shownUnit : (units[0] ?? ""));
    }
    const kept = this.unitId ? result.data.grades.some((row) => row.unit?.id === this.unitId) : result.data.grades.some((row) => row.id === this.gradeId);
    this.pick(kept ? this.selected : (result.data.grades[0]?.id ?? ""));
  }

  // The people who can review in the unit of the grade; the ones already chosen stay listed by name.
  async loadCandidates() {
    const unit = this.unit;
    if (!unit) return void (this.candidates = []);
    const result = this.classScope === ReviewScope.CLASS && this.classId ? await fetchClassReviewCandidates(this.classId, this.kind) : await fetchReviewCandidates(unit.id, this.kind);
    const known = new Map(this.savedPhases.flatMap((phase) => phase.reviewers).map((row) => [row.id, row.name]));
    const listed = result.status === LoadStatus.OK ? result.data : [];
    this.candidates = [...listed, ...[...known].filter(([id]) => !listed.some((row) => row.id === id)).map(([id, name]) => ({ id, name, can_review: false, can_sign_off: false }))];
  }

  // A grade, or All Grades of a unit (`unitItem`).
  // The sections of a grade as the server keeps them, after one was added, changed, moved or taken out.
  setSections(gradeId: string, sections: GradeSection[]) {
    const grade = this.setup?.grades.find((row) => row.id === gradeId);
    if (grade) grade.sections = sections;
  }

  pick(value: string) {
    this.gradeView.setSearch("");
    this.unitView.setSearch("");
    const unitId = unitOfItem(value);
    this.classId = "";
    this.classScope = ReviewScope.UNIT;
    this.classChain = null;
    this.unitId = unitId ?? "";
    this.unitChosen = Object.fromEntries(this.unitRows.map((row) => [row.id, row.scale]));
    this.#unitBaseline.reset();
    const gradeId = unitId === null ? value : "";
    this.gradeId = gradeId;
    this.chosen = Object.fromEntries((this.setup?.grades.find((row) => row.id === gradeId)?.subjects ?? []).map((row) => [row.id, row.scale]));
    this.#baseline.reset();
    this.showKind(this.kind);
    this.showScale(this.scaleKind);
    this.showSubjectScale(this.subjectScale);
    this.refusal = null;
  }

  pickUnit(unitId: string) {
    this.pick(unitItem(unitId));
  }

  async pickClass(classId: string) {
    const klass = this.classes.find((row) => row.id === classId);
    if (!klass) return;
    this.pick(klass.gradeId);
    this.classId = classId;
    this.classScope = ReviewScope.CLASS;
    await this.loadClassChain();
    await this.loadCandidates();
  }

  async setReviewScope(scope: ReviewScope) {
    if (scope === ReviewScope.UNIT) {
      this.classId = "";
      this.classScope = ReviewScope.UNIT;
      this.classChain = null;
      this.#showPhases();
      await this.loadCandidates();
      return;
    }
    const first = this.classes[0];
    if (first) await this.pickClass(first.id);
  }

  async loadClassChain() {
    if (!this.classId) return;
    const result = await fetchClassReviewChain(this.classId, this.kind);
    if (result.status === LoadStatus.OK) {
      this.classChain = result.data;
      this.#showPhases();
    }
  }

  toggle(subjectId: string, on: boolean) {
    const next = { ...this.chosen };
    if (on) next[subjectId] = ReportScale.BEGINNER;
    else delete next[subjectId];
    this.chosen = next;
  }

  setScale(subjectId: string, scale: ReportScale) {
    this.chosen = { ...this.chosen, [subjectId]: scale };
  }

  async save() {
    if (!this.canSave || !this.setup) return;
    const saved = Object.fromEntries((this.grade?.subjects ?? []).map((row) => [row.id, row.scale]));
    const message = subjectsMessage(changedSubjectCount(saved, this.chosen), this.grade?.name ?? "", ReportSetupConfirmText.SUBJECTS_EFFECT);
    if (!(await confirm.ask({ title: ReportSetupConfirmText.SUBJECTS_TITLE, message, confirmLabel: ReportSetupConfirmText.SAVE }))) return;
    this.saving = true;
    this.refusal = null;
    const result = await saveGradeSubjects(this.gradeId, { subjects: Object.entries(this.chosen).map(([subject_id, scale]) => ({ subject_id, scale })) });
    this.saving = false;
    if (result.status !== LoadStatus.OK) {
      this.refusal = "message" in result ? result.message : ReportSubjectsText.SAVE_FAILED;
      return;
    }
    toast.success(ReportSubjectsText.SAVED);
    await this.load();
  }
}
