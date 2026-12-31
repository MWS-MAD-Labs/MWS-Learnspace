import type { ChangeResult } from "#lib/api/change-result.ts";
import { addProgramNote, commandProgram, createProgram, fetchCatalog, fetchProgram, fetchPrograms, resolveProgramNote, saveProgramSection, withdrawProgramNote } from "#lib/api/iep-program-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepNoteText, IepProgramText, ToastMessage } from "#lib/constants/copy.ts";
import { IEP_PROGRAM_SECTIONS, IepProgramCommand, IepProgramSection, type IepCatalogKind } from "#lib/constants/iep-program.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { SECTION_TITLE, canMarkDone, canReopenSection, catalogOptions, defaultSemester, draftOf, emptyGoal, emptyHomeItem, emptyService, emptyShortGoal, emptyStrategy, isLastRequired, isSectionValid, openAfterRemoval, payloadOf, programCommands, semesterChoices } from "#lib/utils/iep-program.ts";
import type { IepCatalogItem, IepProgram, IepProgramContent, IepProgramList, IepProgramNote } from "#lib/validation/iep-program.ts";
import { schoolToday } from "./attendance-day.svelte.ts";
import { Baseline } from "./baseline.svelte.ts";
import { confirm } from "./confirm.svelte.ts";
import { toast } from "./toast.svelte.ts";

type Draft = IepProgramContent[IepProgramSection];

// State of the IEP of a semester of one student: the IEP, the lists it chooses from, the one section being edited, and what is sent.
// What is said once a command went through, where it is more than saved.
const COMMAND_DONE: Partial<Record<IepProgramCommand, string>> = { [IepProgramCommand.PULL_BACK]: IepProgramText.PULLED_BACK, [IepProgramCommand.SUBMIT]: IepProgramText.SENT };

export class IepProgramState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  list = $state<IepProgramList | null>(null);
  program = $state<IepProgram | null>(null);
  // The semester being looked at; it stays when the IEP is read again.
  semesterId = $state<string | null>(null);
  catalog = $state<IepCatalogItem[]>([]);
  classSubjects = $state<IepProgram["class_subjects"]>([]);
  editing = $state<IepProgramSection | null>(null);
  draft = $state<Draft | null>(null);
  saving = $state(false);
  refusal = $state<string | null>(null);
  asking = $state<IepProgramCommand | null>(null);
  reason = $state("");
  reasonTouched = $state(false);
  // The section a note is being written on.
  noting = $state<IepProgramSection | null>(null);
  noteText = $state("");
  noteTouched = $state(false);
  // One section is shown at a time, and in the goals one long term goal at a time.
  active = $state<IepProgramSection>(IepProgramSection.IDENTITY);
  goal = $state(0);
  // The learning expectations are shown in place of a goal.
  onLearning = $state(false);
  // In the goal being edited one short term goal is open at a time, and in it one strategy; -1 when all are closed.
  openShort = $state(0);
  openStrategy = $state(0);
  // The service open in the schedule being edited; -1 when all are closed.
  openService = $state(0);
  // The same for the items asked of the family.
  openItem = $state(0);

  readonly #baseline = new Baseline<Draft | null>(() => this.draft);
  readonly maxNote = LIMITS.IEP_NOTE_MAX;
  readonly noteError = $derived(this.noteTouched && this.noteText.trim() === "" ? IepNoteText.REQUIRED : undefined);
  readonly canSaveNote = $derived(this.noting !== null && this.noteText.trim() !== "" && !this.saving);
  readonly maxReason = LIMITS.IEP_REASON_MAX;
  readonly commands = $derived(this.program ? programCommands(this.program) : []);
  readonly dirty = $derived(this.editing !== null && this.#baseline.dirty);
  // Save waits for a change and for a section the server would take.
  readonly canSave = $derived(this.editing !== null && this.draft !== null && this.dirty && isSectionValid(this.editing, this.draft) && !this.saving);
  readonly reasonError = $derived(this.reasonTouched && this.reason.trim() === "" ? IepProgramText.REASON_REQUIRED : undefined);
  readonly canConfirm = $derived(this.reason.trim() !== "" && !this.saving);
  readonly position = $derived(IEP_PROGRAM_SECTIONS.indexOf(this.active));
  readonly hasPrevious = $derived(this.position > 0);
  readonly hasNext = $derived(this.position < IEP_PROGRAM_SECTIONS.length - 1);
  readonly semesters = $derived.by(() => {
    const choices = this.list ? semesterChoices(this.list) : [];
    return this.writtenOnly ? choices.filter((choice) => choice.program !== null) : choices;
  });
  readonly semester = $derived(this.semesters.find((choice) => choice.id === this.semesterId) ?? null);
  // Another semester waits for what is being written or sent.
  readonly canPickSemester = $derived(this.editing === null && !this.saving && this.status !== LoadStatus.LOADING);
  #request = 0;

  // The sheet to print has only the semesters that have an IEP.
  constructor(
    readonly studentId: string,
    readonly writtenOnly = false,
  ) {}

  async load(programId?: string) {
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    this.classSubjects = [];
    const [list, catalog] = await Promise.all([fetchPrograms(this.studentId), fetchCatalog()]);
    if (request !== this.#request) return;
    if (list.status !== LoadStatus.OK) {
      this.status = list.status;
      return;
    }
    this.list = list.data;
    this.catalog = catalog.status === LoadStatus.OK ? catalog.data : [];
    const semester = this.semesters.find((choice) => choice.program !== null && choice.program.id === programId) ?? this.semester ?? defaultSemester(this.semesters, schoolToday());
    const id = programId ?? semester?.program?.id;
    if (!id) {
      this.semesterId = semester?.id ?? null;
      this.program = null;
      this.status = LoadStatus.OK;
      return;
    }
    const program = await fetchProgram(id);
    if (request !== this.#request) return;
    if (program.status !== LoadStatus.OK) {
      this.status = program.status;
      return;
    }
    this.semesterId = program.data.semester.id;
    this.program = program.data;
    this.classSubjects = program.data.class_subjects;
    this.cancel();
    this.status = LoadStatus.OK;
  }

  // The items of a list the IEP chooses from, with what the section already holds that was taken off.
  options(kind: IepCatalogKind, held: readonly string[] = []) {
    return catalogOptions(
      this.catalog.filter((item) => item.kind === kind),
      held,
    );
  }

  async pickSemester(id: string) {
    if (!this.canPickSemester || id === this.semesterId) return;
    this.semesterId = id;
    this.program = null;
    this.goal = 0;
    this.onLearning = false;
    await this.load();
  }

  async start() {
    if (!this.semester || this.semester.program || this.saving) return;
    this.saving = true;
    const result = await createProgram(this.studentId, this.semester.id);
    this.saving = false;
    if (await this.#settle(result, IepProgramText.SAVED)) await this.load(result.status === LoadStatus.OK ? result.data.id : undefined);
  }

  go(section: IepProgramSection) {
    if (this.editing !== null) return;
    this.active = section;
  }

  previous() {
    if (this.hasPrevious) this.go(IEP_PROGRAM_SECTIONS[this.position - 1]!);
  }

  next() {
    if (this.hasNext) this.go(IEP_PROGRAM_SECTIONS[this.position + 1]!);
  }

  pickGoal(index: number) {
    this.goal = index;
    this.onLearning = false;
    this.openShortGoal(0);
  }

  pickLearning() {
    this.onLearning = true;
  }

  openShortGoal(index: number) {
    this.openShort = index;
    this.openStrategy = 0;
  }

  canMarkDone(section: IepProgramSection) {
    return this.program !== null && this.editing === null && !this.saving && canMarkDone(this.program, section);
  }

  canReopenSection(section: IepProgramSection) {
    return this.program !== null && this.editing === null && !this.saving && canReopenSection(this.program, section);
  }

  // Done closes the section and goes on to the next one; on the last required section it asks first, since it sends the IEP.
  async markDone(section: IepProgramSection) {
    if (!this.program || !this.canMarkDone(section)) return;
    const last = isLastRequired(this.program, section);
    if (last && !(await confirm.ask({ title: IepProgramText.LAST_DONE_TITLE, message: IepProgramText.LAST_DONE_MESSAGE, confirmLabel: IepProgramText.LAST_DONE_CONFIRM }))) return;
    if (!(await this.#send(IepProgramCommand.MARK_DONE, undefined, section, last ? IepProgramText.SENT : IepProgramText.MARKED_DONE))) return;
    if (!last && this.active === section) this.next();
  }

  async reopenSection(section: IepProgramSection) {
    if (!this.program || !this.canReopenSection(section)) return;
    const title = `${IepProgramText.REOPEN_SECTION_TITLE} ${SECTION_TITLE[section]}?`;
    if (!(await confirm.ask({ title, message: IepProgramText.REOPEN_SECTION_MESSAGE, confirmLabel: IepProgramText.REOPEN_SECTION_CONFIRM }))) return;
    await this.#send(IepProgramCommand.REOPEN_SECTION, undefined, section, IepProgramText.REOPENED);
  }

  // The goals are written one long term goal at a time: a new one is added and picked, a short term goal goes to the one picked.
  addLongGoal() {
    this.edit(IepProgramSection.GOALS);
    const draft = this.draft as IepProgramContent["GOALS"] | null;
    if (!draft) return;
    draft.goals.push(emptyGoal());
    this.pickGoal(draft.goals.length - 1);
  }

  addShortGoal() {
    this.edit(IepProgramSection.GOALS);
    const draft = this.draft as IepProgramContent["GOALS"] | null;
    const goal = draft?.goals[this.goal];
    if (goal) this.openShortGoal(goal.short_goals.push(emptyShortGoal()) - 1);
  }

  dropShortGoal(index: number) {
    const draft = this.draft as IepProgramContent["GOALS"] | null;
    draft?.goals[this.goal]?.short_goals.splice(index, 1);
    this.openShort = openAfterRemoval(this.openShort, index);
  }

  addStrategy(shortIndex: number) {
    const draft = this.draft as IepProgramContent["GOALS"] | null;
    const short = draft?.goals[this.goal]?.short_goals[shortIndex];
    if (short) this.openStrategy = short.strategies.push(emptyStrategy()) - 1;
  }

  dropStrategy(shortIndex: number, index: number) {
    const draft = this.draft as IepProgramContent["GOALS"] | null;
    draft?.goals[this.goal]?.short_goals[shortIndex]?.strategies.splice(index, 1);
    this.openStrategy = openAfterRemoval(this.openStrategy, index);
  }

  addService() {
    const draft = this.draft as IepProgramContent["SCHEDULE"] | null;
    if (draft) this.openService = draft.services.push(emptyService()) - 1;
  }

  dropService(index: number) {
    const draft = this.draft as IepProgramContent["SCHEDULE"] | null;
    draft?.services.splice(index, 1);
    this.openService = openAfterRemoval(this.openService, index);
  }

  addItem() {
    const draft = this.draft as IepProgramContent["HOME"] | null;
    if (draft) this.openItem = draft.items.push(emptyHomeItem()) - 1;
  }

  dropItem(index: number) {
    const draft = this.draft as IepProgramContent["HOME"] | null;
    draft?.items.splice(index, 1);
    this.openItem = openAfterRemoval(this.openItem, index);
  }

  // From its row in the table: the form opens on that short term goal.
  editShortGoal(index: number) {
    this.edit(IepProgramSection.GOALS);
    this.openShortGoal(index);
  }

  removeGoal(index: number) {
    const draft = this.draft as IepProgramContent["GOALS"] | null;
    if (!draft) return;
    draft.goals.splice(index, 1);
    this.pickGoal(Math.max(0, Math.min(this.goal, draft.goals.length - 1)));
  }

  // A short term goal is taken out from the table, after asking, and saved at once.
  async removeShortGoal(goalIndex: number, shortIndex: number) {
    if (!this.program || this.editing !== null) return;
    if (!(await confirm.ask({ title: IepProgramText.REMOVE_SHORT_TITLE, message: IepProgramText.REMOVE_SHORT_MESSAGE, confirmLabel: IepProgramText.REMOVE }))) return;
    this.edit(IepProgramSection.GOALS);
    const draft = this.draft as IepProgramContent["GOALS"] | null;
    draft?.goals[goalIndex]?.short_goals.splice(shortIndex, 1);
    if (this.canSave) await this.save();
    else this.cancel();
  }

  edit(section: IepProgramSection) {
    if (!this.program) return;
    if (this.editing === section) return;
    this.refusal = null;
    this.draft = draftOf(this.program.content, section);
    this.editing = section;
    this.openShortGoal(0);
    this.openService = 0;
    this.openItem = 0;
    this.#baseline.reset();
  }

  cancel() {
    this.editing = null;
    this.draft = null;
    this.refusal = null;
    this.#baseline.reset();
  }

  async save() {
    if (!this.program || !this.editing || !this.draft || !this.canSave) return;
    this.saving = true;
    const result = await saveProgramSection(this.program.id, this.editing, this.program.version, payloadOf(this.editing, this.draft));
    this.saving = false;
    if (await this.#settle(result, IepProgramText.SAVED)) this.cancel();
  }

  // A command that needs a reason asks for it in a dialog first; pulling back asks whether it is meant.
  async run(command: IepProgramCommand) {
    const offer = this.commands.find((item) => item.command === command);
    if (!offer || offer.waits) return;
    if (offer.needsReason) {
      this.asking = command;
      this.reason = "";
      this.reasonTouched = false;
      this.refusal = null;
      return;
    }
    if (command === IepProgramCommand.PULL_BACK && !(await confirm.ask({ title: IepProgramText.PULL_BACK_TITLE, message: IepProgramText.PULL_BACK_MESSAGE, confirmLabel: IepProgramText.PULL_BACK }))) return;
    await this.#send(command, undefined, undefined, COMMAND_DONE[command]);
  }

  setReason(value: string) {
    this.reason = value;
    this.reasonTouched = true;
  }

  closeAsking() {
    this.asking = null;
    this.reason = "";
    this.reasonTouched = false;
    this.refusal = null;
  }

  async confirm() {
    this.reasonTouched = true;
    if (!this.asking || !this.canConfirm) return;
    if (await this.#send(this.asking, this.reason.trim())) this.closeAsking();
  }

  openNote(section: IepProgramSection) {
    this.noting = section;
    this.noteText = "";
    this.noteTouched = false;
    this.refusal = null;
  }

  closeNote() {
    this.noting = null;
    this.refusal = null;
  }

  setNoteText(value: string) {
    this.noteText = value.slice(0, LIMITS.IEP_NOTE_MAX);
    this.noteTouched = true;
    this.refusal = null;
  }

  async saveNote() {
    this.noteTouched = true;
    if (!this.program || this.noting === null || !this.canSaveNote) return;
    this.saving = true;
    const result = await addProgramNote(this.program.id, this.noting, this.noteText.trim());
    this.saving = false;
    // An IEP that left the review takes no note: the dialog closes with the refusal told.
    if ((await this.#settle(result, IepNoteText.ADDED)) || result.status === LoadStatus.CONFLICT) this.closeNote();
  }

  async resolveNote(note: IepProgramNote) {
    if (this.saving || this.editing !== null) return;
    this.saving = true;
    const result = await resolveProgramNote(note.id);
    this.saving = false;
    await this.#settle(result, IepNoteText.RESOLVED_DONE);
  }

  // The coordinator who wrote an open note takes it back, after asking.
  async withdrawNote(note: IepProgramNote) {
    if (this.saving || this.editing !== null) return;
    if (!(await confirm.ask({ title: IepNoteText.WITHDRAW_TITLE, message: IepNoteText.WITHDRAW_MESSAGE, confirmLabel: IepNoteText.WITHDRAW }))) return;
    this.saving = true;
    const result = await withdrawProgramNote(note.id);
    this.saving = false;
    await this.#settle(result, IepNoteText.WITHDRAWN);
  }

  async #send(command: IepProgramCommand, reason?: string, section?: IepProgramSection, success: string = IepProgramText.SAVED): Promise<boolean> {
    if (!this.program) return false;
    this.saving = true;
    const result = await commandProgram(this.program.id, this.program.version, command, reason, section);
    this.saving = false;
    return this.#settle(result, success);
  }

  async #settle(result: ChangeResult<IepProgram>, success: string): Promise<boolean> {
    switch (result.status) {
      case LoadStatus.OK:
        this.program = result.data;
        // The list of semesters says the same state as the IEP.
        for (const item of this.list?.items ?? []) if (item.id === result.data.id) item.status = result.data.status;
        toast.success(success);
        return true;
      case LoadStatus.INVALID:
        this.refusal = result.message;
        toast.error(result.message);
        return false;
      case LoadStatus.CONFLICT:
        // Someone else changed it first: show the IEP as it is now.
        toast.error(result.message);
        this.cancel();
        await this.load();
        return false;
      case LoadStatus.REDIRECTING:
        return false;
      case LoadStatus.FORBIDDEN:
      case LoadStatus.NOT_FOUND:
        await this.load();
        return false;
      default:
        toast.error(ToastMessage.FAILED);
        return false;
    }
  }
}
