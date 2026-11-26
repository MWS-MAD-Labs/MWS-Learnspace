import { resolveRevisionItem } from "#lib/api/iep-report-api.ts";
import { deleteAttachment, discardEvidence, fetchAttachmentBlob, fetchEvidence, fetchEvidenceWeeks, saveEvidence, submitEvidence, uploadAttachment } from "#lib/api/iep-evidence-api.ts";
import type { ChangeResult } from "#lib/api/change-result.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepEvidenceFormText, IepEvidenceText, IepGoalListText, ToastMessage } from "#lib/constants/copy.ts";
import { IepEvidenceState, type IepRevisionTarget } from "#lib/constants/iep.ts";
import {
  FIELD_LIMIT,
  WEEK_NOTES_LIMIT,
  canAchieve,
  emptyWeekNotes,
  toWeekNotesBody,
  weekNotesComplete,
  weekNotesErrors,
  weekNotesOf,
  emptyEntryForm,
  entryFormsOf,
  formsHaveErrors,
  includedGoalIds,
  weekNotStarted,
  weekStart,
  toEntryBodies,
  planWeekOptions,
  startingWeek,
  type EntryField,
  type EntryForms,
  type WeekNotesErrors,
  type WeekNotesField,
  type WeekNotesForm,
  WeeklySection,
} from "#lib/utils/iep-evidence.ts";
import { attachmentIssue, imageSize, isImageFile, isImageType, photoTooSmall } from "#lib/utils/iep-attachments.ts";
import { type CropView, type PhotoSize, clampView, cropRect, initialView, maxZoom, panView, renderCrop, ZOOM_STEP, zoomView } from "#lib/utils/iep-photo-crop.ts";
import type { Evidence, EvidenceAttachment } from "#lib/validation/iep-evidence.ts";
import type { RevisionItem } from "#lib/validation/iep-revision.ts";
import { Baseline } from "./baseline.svelte.ts";
import { confirm } from "./confirm.svelte.ts";
import { toast } from "./toast.svelte.ts";


// State of /iep/students/[id]/evidence: one week of a student, the form of each goal the caller may write,
// and the submit and reopen steps.
export class IepEvidenceWeekState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  evidence = $state<Evidence | null>(null);
  week = $state("");
  planWeeks = $state<string[]>([]);
  noSchoolWeeks = $state<string[]>([]);
  forms = $state<EntryForms>({});
  // What was seen of the whole week, written once for it.
  notes = $state<WeekNotesForm>(emptyWeekNotes());
  // The goals whose card is open, and those whose form is open for writing.
  editing = $state<string[]>([]);
  // The sections being written, each opened with its pencil; Save and Cancel in the bar are for all of them. Empty while the page is read.
  editingSections = $state<WeeklySection[]>([]);
  // The forms as they were loaded, to tell whether there is something unsaved.
  readonly #baseline = new Baseline(() => ({ forms: this.forms, notes: this.notes }));
  touched = $state(false);
  saving = $state(false);
  refusal = $state<string | null>(null);

  readonly dirty = $derived(this.#baseline.dirty);
  // A week that starts later cannot be written yet: its buttons wait instead of failing after a click.
  get notStarted(): boolean {
    return this.week !== "" && weekNotStarted(this.week, this.today());
  }

  readonly open = $derived(this.evidence?.can_write === true);
  readonly writableCount = $derived(includedGoalIds(this.forms).length);
  readonly hasErrors = $derived(formsHaveErrors(this.forms));
  readonly canSave = $derived(this.open && !this.hasErrors && !this.saving && this.dirty && !this.notStarted);
  readonly notesErrors = $derived<WeekNotesErrors>(weekNotesErrors(this.notes));
  // A week asked to be revised is sent again once the teacher marked every point of the revision as fixed.
  readonly openRevisionCount = $derived((this.evidence?.revision?.items ?? []).filter((item) => !item.resolved).length);
  readonly canSubmit = $derived(this.open && this.writableCount > 0 && !this.hasErrors && weekNotesComplete(this.notes) && !this.saving && !this.notStarted && this.openRevisionCount === 0);

  constructor(
    readonly planId: string,
    private readonly today: () => string,
    // Called once a week was submitted, so the steps of the student count it.
    private readonly onSubmitted: () => void = () => {},
  ) {
    this.week = weekStart(today());
  }

  // Computed when read, because the day comes from the constructor.
  get options() {
    return planWeekOptions(this.planWeeks, this.noSchoolWeeks);
  }

  async load(week: string | null = null) {
    this.status = LoadStatus.LOADING;
    const weeks = await fetchEvidenceWeeks(this.planId);
    if (weeks.status !== LoadStatus.OK) {
      this.status = weeks.status;
      return;
    }
    this.planWeeks = weeks.data.items.map((item) => item.week_starting);
    this.noSchoolWeeks = weeks.data.no_school_weeks;
    week ??= this.planWeeks.includes(this.week) ? this.week : startingWeek(this.planWeeks, this.today());
    const result = await fetchEvidence(this.planId, week);
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.week = week;
    this.#show(result.data);
    this.status = LoadStatus.OK;
  }

  #show(evidence: Evidence) {
    this.evidence = evidence;
    this.forms = entryFormsOf(evidence);
    this.notes = weekNotesOf(evidence);
    this.editing = [];
    this.editingSections = [];
    this.#baseline.reset();
    this.touched = false;
    this.refusal = null;
  }

  // True when nothing is lost by leaving: there is no unsaved text, or the person agreed to let it go.
  async confirmLeave(): Promise<boolean> {
    return !this.dirty || (await confirm.ask({ title: IepEvidenceText.DISCARD_TITLE, message: IepEvidenceText.DISCARD_MESSAGE, confirmLabel: IepEvidenceText.DISCARD_CONFIRM }));
  }

  // Leaving a week with unsaved text asks first.
  async selectWeek(week: string) {
    if (week === this.week) return;
    if (!(await this.confirmLeave())) return;
    await this.load(week);
  }

  // ---- A section written on its own

  // Opens a section for writing. The goals that already hold evidence open with it; a goal with none is added with its plus.
  isEditingSection = (section: WeeklySection) => this.editingSections.includes(section);

  get anyEditing(): boolean {
    return this.editingSections.length > 0;
  }

  editSection(section: WeeklySection) {
    if (!this.open || this.isEditingSection(section) || this.notStarted) return;
    if (section === WeeklySection.GOALS) {
      const withEntry = (this.evidence?.entries ?? []).map((entry) => entry.goal_id).filter((id) => this.forms[id] !== undefined);
      withEntry.forEach((id) => this.addEntry(id));
      this.editing = [...new Set([...this.editing, ...withEntry])];
      // A week with no evidence yet opens every goal there is to write.
      if (withEntry.length === 0) Object.keys(this.forms).forEach((id) => this.edit(id));
    }
    this.editingSections = [...this.editingSections, section];
  }

  // Closes the section and drops what was typed in it, after asking when there is text.
  async cancelEdit() {
    if (!this.evidence || !this.anyEditing) return;
    if (!(await this.confirmLeave())) return;
    this.#show(this.evidence);
  }

  // Saves the section, which closes it once the week is saved.
  async saveSection() {
    await this.save();
  }

  // ---- The forms

  isEditing = (goalId: string) => this.editing.includes(goalId);

  // Opens the form of a goal: a new entry when there is none yet, the saved one otherwise.
  edit(goalId: string) {
    this.addEntry(goalId);
    if (!this.isEditing(goalId)) this.editing = [...this.editing, goalId];
  }

  addEntry(goalId: string) {
    const form = this.forms[goalId];
    if (form) this.forms = { ...this.forms, [goalId]: { ...form, included: true } };
  }

  // Closes the form of a goal and drops what was written there. A form with text asks first.
  async removeEntry(goalId: string) {
    const form = this.forms[goalId];
    const goal = this.evidence?.goals.find((item) => item.id === goalId);
    if (!form || !goal) return;
    const blank = emptyEntryForm(goal);
    const written = JSON.stringify({ ...form, included: false }) !== JSON.stringify(blank);
    if (written && !(await confirm.ask({ title: IepEvidenceText.DISCARD_ENTRY_TITLE, message: IepEvidenceText.DISCARD_ENTRY_MESSAGE, confirmLabel: IepEvidenceText.DISCARD_ENTRY_CONFIRM }))) return;
    this.forms = { ...this.forms, [goalId]: blank };
    this.editing = this.editing.filter((id) => id !== goalId);
  }

  setField(goalId: string, field: EntryField, value: string) {
    const form = this.forms[goalId];
    if (!form) return;
    const next = { ...form, [field]: value.slice(0, FIELD_LIMIT[field]) };
    // A goal can only be achieved with a high score.
    this.forms = { ...this.forms, [goalId]: field === "score" && !canAchieve(next.score) ? { ...next, achieved: false } : next };
    this.touched = true;
    this.refusal = null;
  }

  setNote(field: WeekNotesField, value: string) {
    this.notes = { ...this.notes, [field]: value.slice(0, WEEK_NOTES_LIMIT[field]) };
    this.touched = true;
    this.refusal = null;
  }

  setHomePoints(points: string[]) {
    this.notes = { ...this.notes, home_school_points: points };
    this.touched = true;
    this.refusal = null;
  }

  setAchieved(goalId: string, achieved: boolean) {
    const form = this.forms[goalId];
    if (form && canAchieve(form.score)) this.forms = { ...this.forms, [goalId]: { ...form, achieved } };
  }

  // ---- Save and submit

  // What came back from a change: the new week, a message to show, or a week to reload.
  async #settle(result: ChangeResult<Evidence>, success: string | null): Promise<boolean> {
    switch (result.status) {
      case LoadStatus.OK:
        this.#show(result.data);
        if (success) toast.success(success);
        return true;
      case LoadStatus.INVALID:
        this.refusal = result.message;
        toast.error(result.message);
        return false;
      case LoadStatus.CONFLICT:
        toast.error(IepEvidenceText.STALE);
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

  #body(expectedVersion: number) {
    return { week_starting: this.week, expected_version: expectedVersion, entries: toEntryBodies(this.forms, this.evidence?.goals ?? []), ...toWeekNotesBody(this.notes) };
  }

  async save() {
    this.touched = true;
    if (!this.evidence || !this.canSave) return false;
    this.saving = true;
    const result = await saveEvidence(this.planId, this.#body(this.evidence.version));
    this.saving = false;
    return this.#settle(result, IepEvidenceText.SAVED);
  }

  // Submitting saves what is typed first, so there is always a draft to submit.
  async submit() {
    this.touched = true;
    if (!this.evidence || !this.canSubmit) return;
    const achieving = Object.values(this.forms).some((form) => form.included && form.achieved);
    const sure = await confirm.ask({
      title: IepEvidenceFormText.SUBMIT_TITLE,
      message: achieving ? `${IepEvidenceFormText.SUBMIT_MESSAGE} ${IepEvidenceFormText.ACHIEVED_WARNING}` : IepEvidenceFormText.SUBMIT_MESSAGE,
      confirmLabel: IepEvidenceFormText.SUBMIT_CONFIRM,
    });
    if (!sure) return;
    this.saving = true;
    let version = this.evidence.version;
    if (this.dirty || version === 0) {
      const saved = await saveEvidence(this.planId, this.#body(version));
      if (saved.status !== LoadStatus.OK) {
        this.saving = false;
        await this.#settle(saved, null);
        return;
      }
      version = saved.data.version;
    }
    const result = await submitEvidence(this.planId, this.#body(version));
    this.saving = false;
    if (await this.#settle(result, IepEvidenceText.SUBMITTED_DONE)) this.onSubmitted();
  }

  // ---- Discarding a draft

  readonly canDiscard = $derived(this.open && this.evidence?.state === IepEvidenceState.DRAFT && !this.saving);

  // Throws away a draft started by mistake, after asking. A submitted week is reopened instead.
  async discard() {
    if (!this.evidence || !this.canDiscard) return;
    const sure = await confirm.ask({ title: IepGoalListText.DISCARD, message: IepGoalListText.DISCARD_MESSAGE, confirmLabel: IepGoalListText.DISCARD });
    if (!sure) return;
    this.saving = true;
    const result = await discardEvidence(this.planId, this.week, this.evidence.version);
    this.saving = false;
    if (await this.#settle(result, IepGoalListText.DISCARDED)) this.onSubmitted();
  }

  // ---- Attachments

  chosen = $state<File | null>(null);
  attachError = $state<string | null>(null);
  uploading = $state(false);
  // Rises when the picker is to be emptied, so the same file can be chosen again.
  pickerKey = $state(0);

  get attachments(): EvidenceAttachment[] {
    return this.evidence?.attachments ?? [];
  }

  // A file is added while the week is open for writing and has started; the server holds the same rules.
  get canAttach(): boolean {
    return this.open && !this.notStarted && !this.uploading && !this.saving;
  }

  // Adding needs a file the limits allow.
  get canUpload(): boolean {
    return this.canAttach && this.chosen !== null && this.attachError === null;
  }

  // Small pictures: of the file chosen and not added yet, and of the photos added, by file. Made from object URLs, which are let go of
  // when the picture is no longer needed.
  chosenPreview = $state<string | null>(null);
  previews = $state<Record<string, string>>({});
  readonly #loading = new Set<string>();

  #objectUrl(blob: Blob): string | null {
    return typeof URL.createObjectURL === "function" ? URL.createObjectURL(blob) : null;
  }

  #forget(url: string | null) {
    if (url !== null && typeof URL.revokeObjectURL === "function") URL.revokeObjectURL(url);
  }

  choose(file: File | null) {
    this.#forget(this.chosenPreview);
    this.cropping = false;
    this.cropSource = null;
    this.cropNatural = null;
    this.#forget(this.cropUrl);
    this.cropUrl = null;
    this.chosen = file;
    this.chosenPreview = file && isImageFile(file) ? this.#objectUrl(file) : null;
    this.attachError = file ? attachmentIssue(file, this.attachments.length) : null;
    // A new choice is a new picker, so the same file can be chosen again after it was dropped.
    this.pickerKey += 1;
    if (file && this.attachError === null) void this.#checkSize(file);
  }

  // A photo under the least size is told before it is sent; the server holds the same rule.
  async #checkSize(file: File) {
    const size = await imageSize(file);
    if (this.chosen !== file) return;
    if (size && photoTooSmall(size)) this.attachError = IepEvidenceText.ATTACH_SMALL_ERROR;
    else if (size) this.#openCrop(file, size);
  }

  // ---- Choosing which part of the photo stays

  // The photo is looked at and cut to the shape of every photo before it is added. Where the browser cannot read the photo, there is no cutting
  // and the server keeps the middle of it.
  cropping = $state(false);
  cropSource = $state<File | null>(null);
  cropNatural = $state<PhotoSize | null>(null);
  cropView = $state<CropView | null>(null);
  cropUrl = $state<string | null>(null);

  #openCrop(file: File, size: PhotoSize) {
    this.cropSource = file;
    this.cropNatural = size;
    this.cropView = initialView(size);
    this.#forget(this.cropUrl);
    this.cropUrl = this.#objectUrl(file);
    this.cropping = true;
  }

  // How far the photo may be come closer to, and where the part that stays is, for the controls.
  get cropMaxZoom(): number {
    return this.cropNatural ? maxZoom(this.cropNatural) : 1;
  }

  get cropRect() {
    return this.cropNatural && this.cropView ? cropRect(this.cropNatural, this.cropView) : null;
  }

  get canZoomIn(): boolean {
    return !!this.cropView && this.cropView.zoom < this.cropMaxZoom;
  }

  get canZoomOut(): boolean {
    return !!this.cropView && this.cropView.zoom > 1;
  }

  setZoom(zoom: number) {
    if (this.cropNatural && this.cropView) this.cropView = zoomView(this.cropNatural, this.cropView, zoom);
  }

  zoomIn() {
    if (this.cropView) this.setZoom(this.cropView.zoom + ZOOM_STEP);
  }

  zoomOut() {
    if (this.cropView) this.setZoom(this.cropView.zoom - ZOOM_STEP);
  }

  pan(move: { dx: number; dy: number }, frameWidth: number) {
    if (this.cropNatural && this.cropView) this.cropView = panView(this.cropNatural, this.cropView, move, frameWidth);
  }

  // Back to the whole photo, in the middle.
  resetCrop() {
    if (this.cropNatural) this.cropView = initialView(this.cropNatural);
  }

  // The part chosen is drawn at the one size every photo is saved at, the whole of it too, and saved at once: the dialog stays open while that
  // is done, and holds the reason if the photo is refused. Only where the browser cannot draw is the photo sent as it is.
  cropBusy = $state(false);

  async applyCrop() {
    const file = this.cropSource;
    if (!file || !this.cropNatural || !this.cropView || this.cropBusy || this.uploading) return;
    const view = clampView(this.cropNatural, this.cropView);
    this.cropBusy = true;
    this.attachError = null;
    const cut = await renderCrop(file, cropRect(this.cropNatural, view));
    this.#forget(this.chosenPreview);
    this.chosen = cut ?? file;
    this.chosenPreview = this.#objectUrl(this.chosen);
    this.cropBusy = false;
    await this.addAttachment();
  }

  // Leaves without a photo, unless it is being saved.
  cancelCrop() {
    if (this.cropBusy || this.uploading) return;
    this.choose(null);
  }

  // The preview of a photo added, read with the authorization of the page; a file that is not a photo has none.
  async loadPreview(attachment: EvidenceAttachment) {
    if (!isImageType(attachment.content_type) || this.previews[attachment.id] || this.#loading.has(attachment.id)) return;
    this.#loading.add(attachment.id);
    const result = await fetchAttachmentBlob(attachment.id);
    this.#loading.delete(attachment.id);
    if (result.status !== LoadStatus.OK) return;
    const url = this.#objectUrl(result.data);
    if (url !== null) this.previews = { ...this.previews, [attachment.id]: url };
  }

  // Lets go of every picture, for when the page is left.
  releasePreviews() {
    this.#forget(this.chosenPreview);
    this.#forget(this.cropUrl);
    for (const url of Object.values(this.previews)) this.#forget(url);
    this.chosenPreview = null;
    this.previews = {};
  }

  // The answer is the week as the server has it; what is typed in the forms and not saved stays as it is.
  #keepForms(evidence: Evidence) {
    if (!this.evidence) return;
    this.evidence = { ...this.evidence, state: evidence.state, version: evidence.version, attachments: evidence.attachments };
  }

  async addAttachment() {
    const file = this.chosen;
    if (!this.canUpload || !file) return;
    this.uploading = true;
    const result = await uploadAttachment(this.planId, this.week, file);
    this.uploading = false;
    switch (result.status) {
      case LoadStatus.OK:
        this.#keepForms(result.data);
        this.choose(null);
        this.attachError = null;
        toast.success(IepEvidenceText.ATTACH_ADDED);
        return;
      case LoadStatus.INVALID:
      case LoadStatus.CONFLICT:
        this.attachError = result.message;
        toast.error(result.message);
        return;
      case LoadStatus.REDIRECTING:
        return;
      case LoadStatus.FORBIDDEN:
      case LoadStatus.NOT_FOUND:
        await this.load();
        return;
      default:
        toast.error(ToastMessage.FAILED);
    }
  }

  // Takes a file away for good, after asking.
  async removeAttachment(attachment: EvidenceAttachment) {
    if (!attachment.can_delete || this.uploading || this.saving) return;
    const sure = await confirm.ask({ title: IepEvidenceText.ATTACH_REMOVE_TITLE, message: `${attachment.name}. ${IepEvidenceText.ATTACH_REMOVE_MESSAGE}`, confirmLabel: IepEvidenceText.ATTACH_REMOVE });
    if (!sure) return;
    this.saving = true;
    const result = await deleteAttachment(attachment.id);
    this.saving = false;
    if (result.status === LoadStatus.OK) {
      this.#keepForms(result.data);
      const { [attachment.id]: gone, ...rest } = this.previews;
      this.#forget(gone ?? null);
      this.previews = rest;
      toast.success(IepEvidenceText.ATTACH_REMOVED);
    } else if (result.status === LoadStatus.INVALID || result.status === LoadStatus.CONFLICT) {
      toast.error(result.message);
    } else if (result.status !== LoadStatus.REDIRECTING) {
      toast.error(ToastMessage.FAILED);
      await this.load();
    }
  }

  // ---- The revision the coordinator asked for

  // The point of the revision about a field, if the coordinator flagged it.
  revisionOf(target: IepRevisionTarget, ref: string | null): RevisionItem | null {
    return this.evidence?.revision?.items.find((item) => item.target === target && item.ref === ref) ?? null;
  }

  // The teacher marks the point fixed, or open again, while the week is a draft. Only the revision is read again: what is typed stays.
  async markFixed(item: RevisionItem, resolved: boolean) {
    if (!this.open || this.saving) return;
    this.saving = true;
    const result = await resolveRevisionItem(item.id, resolved);
    this.saving = false;
    if (result.status === LoadStatus.OK) {
      const fresh = await fetchEvidence(this.planId, this.week);
      if (fresh.status === LoadStatus.OK && this.evidence) this.evidence = { ...this.evidence, revision: fresh.data.revision };
    } else if (result.status === LoadStatus.INVALID || result.status === LoadStatus.CONFLICT) {
      toast.error(result.message);
    } else if (result.status !== LoadStatus.REDIRECTING) {
      toast.error(ToastMessage.FAILED);
    }
  }
}
