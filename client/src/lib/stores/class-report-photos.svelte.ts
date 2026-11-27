import { deleteClassReportPhoto, makeMainClassReportPhoto, uploadClassReportPhoto } from "#lib/api/class-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { ClassReportText } from "#lib/constants/class-report.ts";
import { IepEvidenceText, ToastMessage } from "#lib/constants/copy.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { PhotoCropState } from "#lib/stores/photo-crop.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { imageSize, photoTooSmall } from "#lib/utils/iep-attachments.ts";
import { reportPhotoIssue } from "#lib/utils/class-report-photos.ts";
import type { ReportPhoto, StudentReport } from "#lib/validation/class-report.ts";

// The photos of the highlights of the month of one student, added by the homeroom teacher: a photo is chosen, cut to the 4:3 of every photo, and added
// at once; one is made the main one, and one is taken away after asking. Nothing here waits for a Save: each is done as it is asked.
export class ClassReportPhotosState {
  readonly crop = new PhotoCropState();
  chosen = $state<File | null>(null);
  error = $state<string | null>(null);
  busy = $state(false);
  // Rises when the picker is to be emptied, so the same file can be chosen again.
  pickerKey = $state(0);

  constructor(
    private readonly classId: string,
    private readonly month: string,
    private readonly studentId: string,
    private readonly photos: () => readonly ReportPhoto[],
    private readonly allowed: () => boolean,
    private readonly changed: (student: StudentReport) => void,
  ) {}

  get canAdd(): boolean {
    return this.allowed() && !this.busy;
  }

  choose(file: File | null) {
    this.crop.close();
    this.chosen = file;
    this.error = file ? reportPhotoIssue(file, this.photos().length) : null;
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
    const result = await uploadClassReportPhoto(this.classId, this.month, this.studentId, file);
    this.busy = false;
    if (await this.#settle(result, ClassReportText.PHOTO_ADDED)) this.choose(null);
  }

  async makeMain(photo: ReportPhoto) {
    if (!this.canAdd || photo.is_main) return;
    this.busy = true;
    const result = await makeMainClassReportPhoto(this.classId, this.month, this.studentId, photo.id);
    this.busy = false;
    await this.#settle(result, null);
  }

  async remove(photo: ReportPhoto) {
    if (!this.canAdd) return;
    const sure = await confirm.ask({ title: ClassReportText.PHOTO_REMOVE_TITLE, message: ClassReportText.PHOTO_REMOVE_MESSAGE, confirmLabel: ClassReportText.PHOTO_REMOVE });
    if (!sure) return;
    this.busy = true;
    const result = await deleteClassReportPhoto(this.classId, this.month, this.studentId, photo.id);
    this.busy = false;
    await this.#settle(result, ClassReportText.PHOTO_REMOVED);
  }

  // The answer is the report of the student as the server has it. A refusal says why in the box, and a report that changed is read again by the page.
  async #settle(result: Awaited<ReturnType<typeof uploadClassReportPhoto>>, done: string | null): Promise<boolean> {
    switch (result.status) {
      case LoadStatus.OK:
        this.changed(result.data);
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
