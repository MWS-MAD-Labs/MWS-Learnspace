import type { ChangeResult } from "#lib/api/change-result.ts";
import { createCatalogItem, fetchCatalog, renameCatalogItem, setCatalogItemActive } from "#lib/api/iep-program-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepCatalogText, ToastMessage } from "#lib/constants/copy.ts";
import { IepCatalogKind } from "#lib/constants/iep-program.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import type { IepCatalogItem } from "#lib/validation/iep-program.ts";
import { toast } from "./toast.svelte.ts";

// State of the page where the coordinator keeps the lists the IEP of a semester chooses from.
export class IepCatalogState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  items = $state<IepCatalogItem[]>([]);
  saving = $state(false);
  // The kind being added to and what was typed; the item being renamed and its new words.
  adding = $state<IepCatalogKind | null>(null);
  newLabel = $state("");
  renaming = $state<string | null>(null);
  renamed = $state("");

  readonly maxLabel = LIMITS.IEP_CATALOG_LABEL_MAX;
  // Only what a section still chooses from. The subjects are Central's; the other kinds are written by hand now, and their items stay stored.
  readonly kinds: readonly IepCatalogKind[] = [IepCatalogKind.PLACEMENT, IepCatalogKind.EVALUATION_METHOD, IepCatalogKind.PARENT_COMMUNICATION];

  async load() {
    this.status = LoadStatus.LOADING;
    const result = await fetchCatalog({ includeInactive: true });
    if (result.status === LoadStatus.OK) this.items = result.data;
    this.status = result.status;
  }

  // A list Central keeps is read only here.
  fromCentral(kind: IepCatalogKind) {
    return this.of(kind).some((item) => item.from_central);
  }

  of(kind: IepCatalogKind) {
    return this.items.filter((item) => item.kind === kind);
  }

  startAdd(kind: IepCatalogKind) {
    this.adding = kind;
    this.newLabel = "";
  }

  cancelAdd() {
    this.adding = null;
    this.newLabel = "";
  }

  startRename(item: IepCatalogItem) {
    this.renaming = item.id;
    this.renamed = item.label;
  }

  cancelRename() {
    this.renaming = null;
    this.renamed = "";
  }

  get canAdd() {
    return this.newLabel.trim() !== "" && !this.saving;
  }

  canRename(item: IepCatalogItem) {
    return this.renamed.trim() !== "" && this.renamed.trim() !== item.label && !this.saving;
  }

  async add() {
    if (!this.adding || !this.canAdd) return;
    this.saving = true;
    const result = await createCatalogItem(this.adding, this.newLabel.trim());
    this.saving = false;
    if (await this.#settle(result)) this.cancelAdd();
  }

  async rename(item: IepCatalogItem) {
    if (!this.canRename(item)) return;
    this.saving = true;
    const result = await renameCatalogItem(item.id, this.renamed.trim(), item.version);
    this.saving = false;
    if (await this.#settle(result)) this.cancelRename();
  }

  async toggle(item: IepCatalogItem) {
    this.saving = true;
    const result = await setCatalogItemActive(item.id, !item.is_active, item.version);
    this.saving = false;
    await this.#settle(result);
  }

  async #settle(result: ChangeResult<IepCatalogItem>): Promise<boolean> {
    switch (result.status) {
      case LoadStatus.OK:
        toast.success(IepCatalogText.SAVE);
        await this.load();
        return true;
      case LoadStatus.INVALID:
        toast.error(result.message);
        return false;
      case LoadStatus.CONFLICT:
        toast.error(result.message);
        await this.load();
        return false;
      case LoadStatus.REDIRECTING:
        return false;
      default:
        toast.error(ToastMessage.FAILED);
        return false;
    }
  }
}
