import { fetchEvidenceVersions, restoreEvidenceVersion } from "#lib/api/iep-evidence-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepEvidenceVersionText, ToastMessage } from "#lib/constants/copy.ts";
import { changedOnly, diffVersions } from "#lib/utils/iep-evidence-versions.ts";
import type { EvidenceVersion } from "#lib/validation/iep-evidence.ts";
import { confirm } from "./confirm.svelte.ts";
import { toast } from "./toast.svelte.ts";

// The versions of the evidence of one week: the list, the change a version made, and writing an older one again.
export class IepEvidenceVersionsState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  items = $state<EvidenceVersion[]>([]);
  // The version whose change is shown, by number; null while none is.
  compared = $state<number | null>(null);
  // Every field of the two versions, not only those that changed.
  showAll = $state(false);
  restoring = $state(false);
  #request = 0;

  constructor(
    readonly planId: string,
    readonly week: string,
  ) {}

  async load() {
    const request = ++this.#request;
    const result = await fetchEvidenceVersions(this.planId, this.week);
    if (request !== this.#request) return;
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.items = result.data;
    if (this.compared !== null && !result.data.some((item) => item.version_number === this.compared)) this.compared = null;
    this.status = LoadStatus.OK;
  }

  // The version that is the latest: the one a save made last.
  get latest(): number {
    return this.items[0]?.version_number ?? 0;
  }

  // Shows what changed from a version to the one made after it; the latest has no later one, so it is set against the one before it.
  compare(number: number) {
    this.compared = this.compared === number ? null : number;
  }

  clear() {
    this.compared = null;
  }

  // The version compared and the one after it, with what differs between them.
  get comparison() {
    if (this.compared === null) return null;
    const index = this.items.findIndex((item) => item.version_number === this.compared);
    if (index < 0) return null;
    // Newest first: the one after it is the item before it in the list, and for the newest the one before it is the next item.
    const [newer, older] = index === 0 ? [this.items[0], this.items[1]] : [this.items[index - 1], this.items[index]];
    if (!older || !newer) return null;
    const all = diffVersions(older.snapshot, newer.snapshot);
    return { older, newer, differences: this.showAll ? all : changedOnly(all), same: changedOnly(all).length === 0 };
  }

  // Asks first, then writes the version again as the newest. Returns true when it was written, for the page to read the week again.
  async restore(number: number, expectedVersion: number): Promise<boolean> {
    if (this.restoring) return false;
    if (!(await confirm.ask({ title: IepEvidenceVersionText.RESTORE_TITLE, message: IepEvidenceVersionText.RESTORE_MESSAGE, confirmLabel: IepEvidenceVersionText.RESTORE }))) return false;
    this.restoring = true;
    const result = await restoreEvidenceVersion(this.planId, number, { week_starting: this.week, expected_version: expectedVersion });
    this.restoring = false;
    if (result.status === LoadStatus.OK) {
      toast.success(IepEvidenceVersionText.RESTORED);
      this.compared = null;
      await this.load();
      return true;
    }
    if (result.status === LoadStatus.INVALID || result.status === LoadStatus.CONFLICT) toast.error(result.message);
    else if (result.status !== LoadStatus.REDIRECTING) toast.error(ToastMessage.FAILED);
    return false;
  }
}
