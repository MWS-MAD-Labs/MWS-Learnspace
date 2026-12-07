import { fetchAttachmentBlob, fetchEvidence, fetchEvidenceWeeks } from "#lib/api/iep-evidence-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { planWeekOptions, startingWeek, weekStart } from "#lib/utils/iep-evidence.ts";
import { isImageType } from "#lib/utils/iep-attachments.ts";
import type { Evidence, EvidenceAttachment } from "#lib/validation/iep-evidence.ts";

// State of the page of a week of a student, to read: the week as it was written in the Plan tab, the weeks of the plan, and the photos.
export class IepEvidenceWeekState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  evidence = $state<Evidence | null>(null);
  week = $state("");
  planWeeks = $state<string[]>([]);
  noSchoolWeeks = $state<string[]>([]);
  previews = $state<Record<string, string>>({});
  readonly #loading = new Set<string>();

  constructor(
    readonly planId: string,
    private readonly today: () => string,
  ) {
    this.week = weekStart(today());
  }

  // Computed when read, because the day comes from the constructor.
  get options() {
    return planWeekOptions(this.planWeeks, this.noSchoolWeeks);
  }

  get attachments(): EvidenceAttachment[] {
    return this.evidence?.attachments ?? [];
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
    this.evidence = result.data;
    this.status = LoadStatus.OK;
  }

  async selectWeek(week: string) {
    if (week !== this.week) await this.load(week);
  }

  // The preview of a photo added, read with the authorization of the page; a file that is not a photo has none.
  async loadPreview(attachment: EvidenceAttachment) {
    if (!isImageType(attachment.content_type) || this.previews[attachment.id] || this.#loading.has(attachment.id)) return;
    this.#loading.add(attachment.id);
    const result = await fetchAttachmentBlob(attachment.id);
    this.#loading.delete(attachment.id);
    if (result.status !== LoadStatus.OK || typeof URL.createObjectURL !== "function") return;
    this.previews = { ...this.previews, [attachment.id]: URL.createObjectURL(result.data) };
  }

  // Lets go of every picture, for when the page is left.
  releasePreviews() {
    for (const url of Object.values(this.previews)) if (typeof URL.revokeObjectURL === "function") URL.revokeObjectURL(url);
    this.previews = {};
  }
}
