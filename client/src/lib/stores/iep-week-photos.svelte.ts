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
  // The students the next photo is for; null while it is for everyone who can take one.
  picked = $state<string[] | null>(null);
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
  get target(): string[] {
    return this.picked ?? this.open.map((student) => student.id);
  }
  get missing() {
    return withoutPhoto(this.open, this.photos);
  }
  get full() {
    return fullStudents(this.open, this.photos);
  }
  // A photo is added while there are students to add it for and none of them has the 6 the week allows.
  get canAdd(): boolean {
    const full = this.full;
    return !this.busy && this.target.length > 0 && !this.target.some((id) => full.some((student) => student.id === id));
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
    for (const url of Object.values(this.previews)) if (typeof URL.revokeObjectURL === "function") URL.revokeObjectURL(url);
    this.previews = {};
  }

  setPicked(ids: string[]) {
    this.picked = ids.length === this.open.length ? null : ids;
  }

  choose(file: File | null) {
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
    else await this.#add(file);
  }

  async applyCrop() {
    if (this.crop.busy || this.busy) return;
    this.crop.busy = true;
    const cut = await this.crop.render();
    this.crop.busy = false;
    if (cut) await this.#add(cut);
  }

  cancelCrop() {
    if (this.crop.busy || this.busy) return;
    this.choose(null);
  }

  async #add(file: File) {
    if (!this.canAdd) return;
    this.busy = true;
    const result = await uploadIepWeekPhoto(this.week, this.target, file);
    this.busy = false;
    if (await this.#settle(result, IepWeekPhotosText.ADDED)) this.choose(null);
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

