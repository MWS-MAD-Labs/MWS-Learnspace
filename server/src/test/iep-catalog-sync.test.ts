import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import { IepCatalogKind } from "../generated/prisma/client";
import { SyncStatus } from "../constants/sync";
import { prismaClient } from "../lib/prisma";
import { IepCatalogSyncService } from "../service/iep-catalog-sync-service";
import { IepCatalogService } from "../service/iep-catalog-service";
import { FakeCentral } from "./fake-hub";

const PREFIX = "Sync Test ";
const item = (id: string, label: string, over: Record<string, unknown> = {}) => ({ id: `sync-test-${id}`, kind: IepCatalogKind.EVALUATION_METHOD, label: `${PREFIX}${label}`, position: 1, is_active: true, ...over });
const sync = (dryRun = false) => IepCatalogSyncService.syncIepCatalog({ dryRun });
const rows = () => prismaClient.iepCatalogItem.findMany({ where: { label_key: { startsWith: PREFIX.toLowerCase() } }, orderBy: { label: "asc" } });
const clean = async () => {
  await prismaClient.iepCatalogItem.deleteMany({ where: { OR: [{ label: { startsWith: PREFIX } }, { central_id: { startsWith: "sync-test-" } }] } });
};

describe("IepCatalogSyncService.syncIepCatalog", () => {
  beforeEach(clean);
  afterEach(() => FakeCentral.resetIepCatalog());
  afterAll(clean);

  it("creates what Central names", async () => {
    FakeCentral.iepCatalog([item("a", "Alpha"), item("b", "Beta", { position: 2 })]);
    const result = await sync();

    expect(result).toMatchObject({ status: SyncStatus.COMPLETED, summary: { created: 2, linked: 0, updated: 0, deactivated: 0 } });
    expect((await rows()).map((row) => [row.label, row.central_id])).toEqual([[`${PREFIX}Alpha`, "sync-test-a"], [`${PREFIX}Beta`, "sync-test-b"]]);
  });

  it("gives the id of Central to the local item with the same kind and label, so nothing is doubled", async () => {
    const local = await prismaClient.iepCatalogItem.create({ data: { kind: IepCatalogKind.EVALUATION_METHOD, label: `${PREFIX}Alpha`, label_key: `${PREFIX}alpha`.toLowerCase(), position: 9 } });
    FakeCentral.iepCatalog([item("a", "alpha")]);
    const result = await sync();

    expect(result).toMatchObject({ summary: { created: 0, linked: 1 } });
    const found = await prismaClient.iepCatalogItem.findUniqueOrThrow({ where: { id: local.id } });
    expect(found).toMatchObject({ central_id: "sync-test-a", label: `${PREFIX}alpha`, position: 1 });
    expect(await rows()).toHaveLength(1);
  });

  it("follows a rename by id, and turns off what Central drops without deleting it", async () => {
    FakeCentral.iepCatalog([item("a", "Alpha"), item("b", "Beta")]);
    await sync();
    FakeCentral.iepCatalog([item("a", "Gamma"), item("c", "Delta")]);
    const result = await sync();

    expect(result).toMatchObject({ summary: { created: 1, updated: 1, deactivated: 1 } });
    const byId = new Map((await rows()).map((row) => [row.central_id, row]));
    expect(byId.get("sync-test-a")).toMatchObject({ label: `${PREFIX}Gamma`, is_active: true });
    expect(byId.get("sync-test-b")).toMatchObject({ label: `${PREFIX}Beta`, is_active: false });
  });

  it("changes nothing on a dry run, and leaves the lists as they are when Central gives none", async () => {
    FakeCentral.iepCatalog([item("a", "Alpha")]);
    expect(await sync(true)).toMatchObject({ summary: { created: 1 } });
    expect(await rows()).toHaveLength(0);

    await sync();
    FakeCentral.iepCatalog([]);
    expect(await sync()).toMatchObject({ summary: { created: 0, deactivated: 0 } });
    expect((await rows())[0]!.is_active).toBe(true);
  });

  it("skips without failing when Central cannot give the list", async () => {
    FakeCentral.iepCatalogRaw({ status: 404, body: { success: false } });
    expect(await sync()).toEqual({ status: SyncStatus.SKIPPED });
  });

  it("refuses to add, rename or turn off an item Central keeps", async () => {
    FakeCentral.iepCatalog([item("a", "Alpha")]);
    await sync();
    const [row] = await rows();

    await expect(IepCatalogService.setActive(row!.id, { expected_version: row!.version, is_active: false })).rejects.toMatchObject({ status: 409 });
    await expect(IepCatalogService.update(row!.id, { expected_version: row!.version, label: `${PREFIX}Other` })).rejects.toMatchObject({ status: 409 });
  });
});
