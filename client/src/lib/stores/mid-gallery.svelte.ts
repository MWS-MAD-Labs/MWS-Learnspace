import type { ChangeResult } from "#lib/api/change-result.ts";
import { deleteMidMainPhoto, deleteMidPhoto, uploadMidMainPhoto, uploadMidPhoto } from "#lib/api/class-report-api.ts";
import type { MidPhotoSlot } from "#lib/constants/api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { MidReportText, PeriodKind } from "#lib/constants/class-report.ts";
import { IepEvidenceText, ToastMessage } from "#lib/constants/copy.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { PhotoCropState } from "#lib/stores/photo-crop.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { imageSize, photoTooSmall } from "#lib/utils/iep-attachments.ts";
import { midPhotoIssue } from "#lib/utils/mid-report.ts";
import { MID_GALLERY_MAX } from "#lib/utils/mid-report.ts";
import type { MidStudentReport } from "#lib/validation/mid-report.ts";

type Photo = { id: string; name: string };

// The Gallery of one activity for one student, added by the teacher of the activity: a photo is chosen, cut to the 4:3 of every photo, and added at once;
// one is taken away after asking. Nothing here waits for a Save: each is done as it is asked.
export class MidGalleryState {
  readonly crop = new PhotoCropState();
  chosen = $state<File | null>(null);
  error = $state<string | null>(null);
  busy = $state(false);
  // Rises when the picker is to be emptied, so the same file can be chosen again.
  pickerKey = $state(0);
  // Tells this gallery from the others on the page.
  get key(): string {
    return this.target.subjectId ?? this.target.slot;
  }

  get replacing(): boolean {
    return this.target.slot !== undefined;
  }

  constructor(
    private readonly classId: string,
    private readonly semesterId: string,
    private readonly studentId: string,
    // The activity of the gallery, or the slot of a photo of the student that is not in one (the formal one or the signature one), which holds one photo and is
    // replaced by the next.
    private readonly target: { subjectId: string; slot?: undefined } | { slot: MidPhotoSlot; subjectId?: undefined },
    private readonly photos: () => readonly Photo[],
    private readonly allowed: () => boolean,
    private readonly changed: (student: MidStudentReport) => void,
    private readonly kind: PeriodKind = PeriodKind.MID_SEMESTER,
    // Where the photos go when it is not the class report: the mentor of a room adds to the Passion Gallery by its own door.
    private readonly door?: { add: (file: File) => Promise<ChangeResult<unknown>>; remove: (photoId: string) => Promise<ChangeResult<unknown>> },
    private readonly galleryTotal: () => number = () => this.photos().length,
  ) {}

  get canAdd(): boolean {
    return this.allowed() && !this.busy && (this.replacing || this.galleryTotal() < MID_GALLERY_MAX);
  }

  get full(): boolean {
    return !this.replacing && this.galleryTotal() >= MID_GALLERY_MAX;
  }

  get total(): number {
    return this.replacing ? this.photos().length : this.galleryTotal();
  }

  choose(file: File | null) {
    this.crop.close();
    this.chosen = file;
    this.error = file ? midPhotoIssue(file, this.replacing ? 0 : this.galleryTotal()) : null;
    this.crop.attachError = this.error;
    this.pickerKey += 1;
    if (file && this.error === null) void this.#look(file);
  }

  // A photo under the least size is told before it is sent; the server holds the same rule. Where the browser cannot read it, it is sent as it is.
  async #look(file: File) {
    const size = await imageSize(file);
    if (this.chosen !== file) return;
    if (size && photoTooSmall(size)) {
      this.error = IepEvidenceText.ATTACH_SMALL_ERROR;
      this.crop.attachError = this.error;
    } else if (size) this.crop.open(file, size);
    else await this.#add(file);
  }

  // The part that stays is cut and the photo added.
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
    const result = this.door ? await this.door.add(file) : this.target.slot !== undefined ? await uploadMidMainPhoto(this.classId, this.semesterId, this.studentId, this.target.slot, file, this.kind) : await uploadMidPhoto(this.classId, this.semesterId, this.studentId, this.target.subjectId, file, this.kind);
    this.busy = false;
    if (await this.#settle(result, MidReportText.PHOTO_ADDED)) this.choose(null);
  }

  async remove(photo: Photo) {
    // A full gallery must still allow existing photos to be removed. This is
    // also needed for legacy reports that already contain more than the new
    // shared limit.
    if (!this.allowed() || this.busy) return;
    const sure = await confirm.ask({ title: MidReportText.PHOTO_REMOVE_TITLE, message: MidReportText.PHOTO_REMOVE_MESSAGE, confirmLabel: MidReportText.PHOTO_REMOVE });
    if (!sure) return;
    this.busy = true;
    const result = this.door ? await this.door.remove(photo.id) : this.target.slot !== undefined ? await deleteMidMainPhoto(this.classId, this.semesterId, this.studentId, this.target.slot, this.kind) : await deleteMidPhoto(this.classId, this.semesterId, this.studentId, this.target.subjectId, photo.id, this.kind);
    this.busy = false;
    await this.#settle(result, MidReportText.PHOTO_REMOVED);
  }

  // The answer is the report of the student as the server has it. A refusal says why in the box, and a report that changed is read again by the page.
  async #settle(result: ChangeResult<unknown>, done: string | null): Promise<boolean> {
    switch (result.status) {
      case LoadStatus.OK:
        this.changed(result.data as MidStudentReport);
        this.error = null;
        if (done) toast.success(done);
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
