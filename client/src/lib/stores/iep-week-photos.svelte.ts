import { fetchAttachmentBlob } from "#lib/api/iep-evidence-api.ts";
import { fetchIepWeekPhotos, removeIepWeekPhoto, retagIepWeekPhoto, uploadIepWeekPhoto } from "#lib/api/iep-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepEvidenceText, IepWeekPhotosText, ToastMessage } from "#lib/constants/copy.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { PhotoCropState } from "#lib/stores/photo-crop.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { attachmentIssue, imageSize, photoTooSmall } from "#lib/utils/iep-attachments.ts";
import { fullStudents, openStudents, withoutPhoto } from "#lib/utils/iep-week-photos.ts";
import type { IepWeekPhoto, IepWeekPhotos } from "#lib/validation/iep.ts";

type Person = { id: string; full_name: string; locked: boolean };

// The photos of the week written once for the students of the teacher: chosen, cut to 4:3, and added for the students picked (all by default);
// each photo can be given to other students or taken from some. Each is done as it is asked, with no Save.
export class IepWeekPhotosState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  photos = $state<IepWeekPhoto[]>([]);
  week = $state("");
  // The photo cut and waiting for its students to be picked; it is not kept until it is added.
  staged = $state<{ file: File; url: string | null } | null>(null);
  stagedIds = $state<string[]>([]);
  readonly crop = new PhotoCropState();
  chosen = $state<File | null>(null);
  error = $state<string | null>(null);
  busy = $state(false);
  pickerKey = $state(0);
  previews = $state<Record<string, string>>({});
  readonly #loading = new Set<string>();

  constructor(private readonly students: () => readonly Person[]) {}

  get open() {
    return openStudents(this.students());
  }
  // Every student of the week was sent, so the photos are only to look at.
  get closed() {
    return this.students().length > 0 && this.open.length === 0;
  }
  get missing() {
    return withoutPhoto(this.open, this.photos);
  }
  get full() {
    return fullStudents(this.open, this.photos);
  }
  // The kotak to choose a photo is there while nothing is waiting.
  get canChoose(): boolean {
    return !this.busy && this.staged === null && this.open.length > 0;
  }

  // The photo waiting is added for students picked, none of whom has the 6 photos the week allows.
  get canAddStaged(): boolean {
    const full = this.full;
    return !this.busy && this.staged !== null && this.stagedIds.length > 0 && !this.stagedIds.some((id) => full.some((student) => student.id === id));
  }

  async load(week: string) {
    this.week = week;
    this.status = LoadStatus.LOADING;
    const result = await fetchIepWeekPhotos(week);
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.#show(result.data);
    this.status = LoadStatus.OK;
  }

  #show(data: IepWeekPhotos) {
    this.photos = data.photos;
    for (const photo of data.photos) void this.#preview(photo);
  }

  async #preview(photo: IepWeekPhoto) {
    const id = photo.students[0]?.attachment_id;
    if (!id || this.previews[photo.key] || this.#loading.has(photo.key)) return;
    this.#loading.add(photo.key);
    const result = await fetchAttachmentBlob(id);
    this.#loading.delete(photo.key);
    if (result.status !== LoadStatus.OK || typeof URL.createObjectURL !== "function") return;
    this.previews = { ...this.previews, [photo.key]: URL.createObjectURL(result.data) };
  }

  release() {
    this.#dropStaged();
    for (const url of Object.values(this.previews)) if (typeof URL.revokeObjectURL === "function") URL.revokeObjectURL(url);
    this.previews = {};
  }

  stageStudents(ids: string[]) {
    this.stagedIds = ids;
  }

  #stage(file: File) {
    this.staged = { file, url: typeof URL.createObjectURL === "function" ? URL.createObjectURL(file) : null };
    this.stagedIds = this.open.length === 1 ? [this.open[0]!.id] : [];
  }

  discardStaged() {
    if (this.busy) return;
    this.#dropStaged();
  }

  #dropStaged() {
    if (this.staged?.url && typeof URL.revokeObjectURL === "function") URL.revokeObjectURL(this.staged.url);
    this.staged = null;
    this.stagedIds = [];
  }

  choose(file: File | null) {
    this.#dropStaged();
    this.crop.close();
    this.chosen = file;
    this.error = file ? attachmentIssue(file, 0) : null;
    this.crop.attachError = this.error;
    this.pickerKey += 1;
    if (file && this.error === null) void this.#look(file);
  }

  async #look(file: File) {
    const size = await imageSize(file);
    if (this.chosen !== file) return;
    if (size && photoTooSmall(size)) {
      this.error = IepEvidenceText.ATTACH_SMALL_ERROR;
      this.crop.attachError = this.error;
    } else if (size) this.crop.open(file, size);
    else this.#stage(file);
  }

  // The part that stays is cut; the photo then waits for its students.
  async applyCrop() {
    if (this.crop.busy || this.busy) return;
    this.crop.busy = true;
    const cut = await this.crop.render();
    this.crop.busy = false;
    if (!cut) return;
    this.crop.close();
    this.#stage(cut);
  }

  cancelCrop() {
    if (this.crop.busy || this.busy) return;
    this.choose(null);
  }

  async add() {
    const staged = this.staged;
    if (!staged || !this.canAddStaged) return;
    this.busy = true;
    const result = await uploadIepWeekPhoto(this.week, this.stagedIds, staged.file);
    this.busy = false;
    if (await this.#settle(result, IepWeekPhotosText.ADDED)) {
      this.#dropStaged();
      this.chosen = null;
      this.pickerKey += 1;
    }
  }

  async retag(photo: IepWeekPhoto, ids: string[]) {
    if (this.busy || ids.length === 0) return;
    this.busy = true;
    const result = await retagIepWeekPhoto(this.week, photo.key, ids);
    this.busy = false;
    await this.#settle(result, IepWeekPhotosText.UPDATED);
  }

  async remove(photo: IepWeekPhoto) {
    if (this.busy) return;
    const sure = await confirm.ask({ title: IepWeekPhotosText.REMOVE_TITLE, message: IepWeekPhotosText.REMOVE_MESSAGE, confirmLabel: IepWeekPhotosText.REMOVE });
    if (!sure) return;
    this.busy = true;
    const result = await removeIepWeekPhoto(this.week, photo.key);
    this.busy = false;
    await this.#settle(result, IepWeekPhotosText.REMOVED);
  }

  async #settle(result: Awaited<ReturnType<typeof uploadIepWeekPhoto>>, done: string): Promise<boolean> {
    switch (result.status) {
      case LoadStatus.OK:
        this.#show(result.data);
        this.error = null;
        toast.success(done);
        return true;
      case LoadStatus.INVALID:
      case LoadStatus.CONFLICT:
        this.error = result.message;
        this.crop.attachError = result.message;
        toast.error(result.message);
        return false;
      case LoadStatus.REDIRECTING:
        return false;
      default:
        toast.error(ToastMessage.FAILED);
        return false;
    }
  }
}

