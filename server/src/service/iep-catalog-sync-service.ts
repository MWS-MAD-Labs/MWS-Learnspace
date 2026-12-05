import { CacheKey, cacheKey } from "../constants/cache";
import { CentralPath } from "../constants/central";
import { SyncJob, SYNC_LOCK_TTL_SECONDS, SYNC_TRANSACTION_TIMEOUT_MS, SyncStatus } from "../constants/sync";
import type { Prisma } from "../generated/prisma/client";
import { withLock } from "../lib/lock";
import { logger } from "../lib/logger";
import { prismaClient } from "../lib/prisma";
import type { IepCatalogSyncResult, IepCatalogSyncSummary } from "../model/academic-sync-model";
import { centralIepCatalogItemSchema } from "../validation/central-iep-catalog-validation";
import { fetchAllPages } from "./central-sync-fetch";

type Tx = Prisma.TransactionClient;
const keyOf = (label: string) => label.trim().toLowerCase();
const slot = (kind: string, labelKey: string) => `${kind}:${labelKey}`;

// The lists the IEP chooses from, as Central keeps them. An item Central names takes its label, order and state; an item here with the same kind and label
// becomes the item of Central, so no IEP loses what it chose. An item Central no longer names is turned off, never deleted. A list Central cannot give (an
// older Central) or gives empty leaves everything as it is.
async function run(dryRun: boolean): Promise<IepCatalogSyncSummary> {
  const summary: IepCatalogSyncSummary = { created: 0, linked: 0, updated: 0, deactivated: 0, conflicts: 0 };
  const incoming = await fetchAllPages(CentralPath.IEP_CATALOG, centralIepCatalogItemSchema);
  if (incoming.length === 0) return summary;

  const existing = await prismaClient.iepCatalogItem.findMany({ select: { id: true, central_id: true, kind: true, label: true, label_key: true, position: true, is_active: true } });
  const byCentral = new Map(existing.filter((row) => row.central_id !== null).map((row) => [row.central_id!, row]));
  const byLabel = new Map(existing.filter((row) => row.central_id === null).map((row) => [slot(row.kind, row.label_key), row]));
  // Who holds each label of a kind now, so a label never lands on one that is taken.
  const taken = new Map(existing.map((row) => [slot(row.kind, row.label_key), row.id]));
  const writes: ((tx: Tx) => Promise<unknown>)[] = [];
  const seen = new Set<string>();

  for (const item of incoming) {
    seen.add(item.id);
    const key = keyOf(item.label);
    const data = { kind: item.kind, label: item.label, label_key: key, position: item.position, is_active: item.is_active };
    const own = byCentral.get(item.id);
    const local = own ?? byLabel.get(slot(item.kind, key));
    const holder = taken.get(slot(item.kind, key));
    if (local) {
      if (holder !== undefined && holder !== local.id) {
        summary.conflicts += 1;
        continue;
      }
      const same = local.label === item.label && local.position === item.position && local.is_active === item.is_active;
      if (own && same) continue;
      if (!own) summary.linked += 1;
      else summary.updated += 1;
      taken.delete(slot(local.kind, local.label_key));
      taken.set(slot(item.kind, key), local.id);
      writes.push((tx) => tx.iepCatalogItem.update({ where: { id: local.id }, data: { ...data, central_id: item.id, version: { increment: 1 } } }));
    } else {
      if (holder !== undefined) {
        summary.conflicts += 1;
        continue;
      }
      summary.created += 1;
      taken.set(slot(item.kind, key), item.id);
      writes.push((tx) => tx.iepCatalogItem.create({ data: { ...data, central_id: item.id } }));
    }
  }

  const gone = existing.filter((row) => row.central_id !== null && !seen.has(row.central_id) && row.is_active);
  summary.deactivated = gone.length;
  if (gone.length > 0) writes.push((tx) => tx.iepCatalogItem.updateMany({ where: { id: { in: gone.map((row) => row.id) } }, data: { is_active: false } }));

  if (dryRun || writes.length === 0) return summary;
  await prismaClient.$transaction(async (tx) => {
    for (const write of writes) await write(tx);
  }, { timeout: SYNC_TRANSACTION_TIMEOUT_MS });
  return summary;
}

export class IepCatalogSyncService {
  static async syncIepCatalog({ dryRun = false }: { dryRun?: boolean } = {}): Promise<IepCatalogSyncResult> {
    try {
      const lock = await withLock(cacheKey(CacheKey.SYNC_LOCK, SyncJob.IEP_CATALOG), SYNC_LOCK_TTL_SECONDS, () => run(dryRun));
      if (!lock.acquired) {
        logger.info("IEP catalog sync skipped, another run holds the lock");
        return { status: SyncStatus.SKIPPED };
      }
      logger.info("IEP catalog sync finished", { dryRun, ...lock.value });
      return { status: SyncStatus.COMPLETED, dry_run: dryRun, summary: lock.value };
    } catch (error) {
      // An older Central has no such list: the lists stay as they are and the other syncs go on.
      logger.warn("The IEP lists could not be synced from Central", { error: String(error) });
      return { status: SyncStatus.SKIPPED };
    }
  }
}
