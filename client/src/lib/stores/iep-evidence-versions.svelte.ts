import { fetchEvidenceVersions, restoreEvidenceVersion } from "#lib/api/iep-evidence-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepEvidenceVersionText, ToastMessage } from "#lib/constants/copy.ts";
import { changedOnly, diffVersions } from "#lib/utils/iep-evidence-versions.ts";
import type { EvidenceVersion } from "#lib/validation/iep-evidence.ts";
import { confirm } from "./confirm.svelte.ts";
import { toast } from "./toast.svelte.ts";

// The versions of the evidence of one week: the list, the two picked to be set side by side, and writing an older one again.
export class IepEvidenceVersionsState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  items = $state<EvidenceVersion[]>([]);
  // The numbers of the versions picked to compare, at most two.
  picked = $state<number[]>([]);
  onlyChanges = $state(true);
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
    this.picked = this.picked.filter((number) => result.data.some((item) => item.version_number === number));
    this.status = LoadStatus.OK;
  }

  // The version that is the latest: the one a save made last.
  get latest(): number {
    return this.items[0]?.version_number ?? 0;
  }

  // A third pick takes the place of the older of the two picked; picking again takes a pick back.
  toggle(number: number) {
    if (this.picked.includes(number)) this.picked = this.picked.filter((item) => item !== number);
    else this.picked = [...this.picked, number].slice(-2);
  }

  clear() {
    this.picked = [];
  }

  // The two picked, the older first, with what differs between them.
  get comparison() {
    if (this.picked.length !== 2) return null;
    const [older, newer] = [...this.picked].sort((a, b) => a - b).map((number) => this.items.find((item) => item.version_number === number)!);
    if (!older || !newer) return null;
    const all = diffVersions(older.snapshot, newer.snapshot);
    return { older, newer, differences: this.onlyChanges ? changedOnly(all) : all, same: changedOnly(all).length === 0 };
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
      this.picked = [];
      await this.load();
      return true;
    }
    if (result.status === LoadStatus.INVALID || result.status === LoadStatus.CONFLICT) toast.error(result.message);
    else if (result.status !== LoadStatus.REDIRECTING) toast.error(ToastMessage.FAILED);
    return false;
  }
}
