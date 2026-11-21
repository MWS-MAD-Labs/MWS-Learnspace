import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { prismaClient } from "../lib/prisma";
import { Permission } from "../permissions";
import { deleteTestMtssData } from "./class-fixtures";
import { iepWorld } from "./iep-world";
import { TEST_RUN_ID } from "./test-utils";

const world = iepWorld("ms");
const { call, signIn } = world;
const READER = [Permission.USE, Permission.MTSS_READ];
const WRITER = [...READER, Permission.MTSS_WRITE];
const MANAGER = [...READER, Permission.MTSS_MANAGE];

type Strategy = { id: string; name: string; tiers: string[]; focus_areas: { id: string; name: string }[]; tags: string[]; is_active: boolean; version: number; created_by: { person_id: string; name: string } | null };
type Page = { items: Strategy[]; paging: { page: number; size: number; total: number; total_pages: number } };

// The focus areas that come with the system, by the name in lower case.
const area: Record<string, string> = {};

const strategy = (over: Record<string, unknown> = {}) => ({
  name: `${TEST_RUN_ID} Check In Check Out`,
  overview: "A daily check in with an adult.",
  how_it_works: "The student meets the mentor before and after school.",
  tiers: ["TIER_2"],
  focus_area_ids: [area.behavior, area.sel],
  best_for: ["Students who need a predictable start"],
  steps: ["Greet", "Set a goal", "Review"],
  materials: ["Card"],
  duration_minutes: 10,
  group_friendly: false,
  tags: ["mentor"],
  ...over,
});

beforeAll(async () => {
  await world.setup();
  for (const row of await prismaClient.mtssFocusArea.findMany({ select: { id: true, name_key: true } })) area[row.name_key] = row.id;
});
afterAll(async () => {
  await deleteTestMtssData();
  await world.teardown();
});
beforeEach(() => deleteTestMtssData());

describe("the strategy library", () => {
  it("is read by anyone with MTSS read, and by nobody without it", async () => {
    const manager = await signIn(world.coordinator, MANAGER);
    await call("POST", "/api/mtss/strategies", manager, strategy());

    const reader = await call<Page>("GET", "/api/mtss/strategies", await signIn(world.teacherOne, READER));
    const none = await call("GET", "/api/mtss/strategies", await signIn(world.noIep, [Permission.USE]));

    expect(reader.status).toBe(200);
    expect(reader.body.data!.items.some((item) => item.name === `${TEST_RUN_ID} Check In Check Out`)).toBe(true);
    expect(none.status).toBe(403);
  });

  it("is kept by a manager only, and a writer cannot add to it", async () => {
    const created = await call<Strategy>("POST", "/api/mtss/strategies", await signIn(world.coordinator, MANAGER), strategy());
    const refused = await call("POST", "/api/mtss/strategies", await signIn(world.teacherOne, WRITER), strategy({ name: `${TEST_RUN_ID} Other` }));

    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ tiers: ["TIER_2"], tags: ["mentor"], is_active: true, version: 1 });
    expect(created.body.data!.focus_areas.map((item) => item.name)).toEqual(["Behavior", "SEL"]);
    expect(created.body.data!.created_by?.person_id).toBe(world.coordinator.sub);
    expect(refused.status).toBe(403);
  });

  it("holds a name once, whatever its case", async () => {
    const manager = await signIn(world.coordinator, MANAGER);
    await call("POST", "/api/mtss/strategies", manager, strategy());

    const again = await call("POST", "/api/mtss/strategies", manager, strategy({ name: `${TEST_RUN_ID} CHECK IN check out` }));

    expect(again.status).toBe(409);
  });

  it("refuses what the limits and the enums do not allow", async () => {
    const manager = await signIn(world.coordinator, MANAGER);
    const post = (body: Record<string, unknown>) => call("POST", "/api/mtss/strategies", manager, strategy(body));

    expect((await post({ tiers: ["TIER_2", "TIER_2"] })).status).toBe(400);
    expect((await post({ tiers: ["TIER_9"] })).status).toBe(400);
    expect((await post({ focus_area_ids: [] })).status).toBe(400);
    expect((await post({ steps: ["one\ntwo"] })).status).toBe(400);
    expect((await post({ steps: Array.from({ length: 11 }, (_, index) => `Step ${index}`) })).status).toBe(400);
    expect((await post({ duration_minutes: 4 })).status).toBe(400);
    expect((await post({ tags: Array.from({ length: 9 }, (_, index) => `tag${index}`) })).status).toBe(400);
    expect((await post({ extra: true })).status).toBe(400);
    expect((await post({ name: "x".repeat(101) })).status).toBe(400);
  });

  it("writes tags in lower case", async () => {
    const created = await call<Strategy>("POST", "/api/mtss/strategies", await signIn(world.coordinator, MANAGER), strategy({ tags: ["Mentor", "DAILY"] }));

    expect(created.body.data!.tags).toEqual(["mentor", "daily"]);
  });

  it("changes with the version it was read at, and a stale version is refused", async () => {
    const manager = await signIn(world.coordinator, MANAGER);
    const created = await call<Strategy>("POST", "/api/mtss/strategies", manager, strategy());
    const id = created.body.data!.id;

    const changed = await call<Strategy>("PUT", `/api/mtss/strategies/${id}`, manager, { ...strategy({ overview: "Changed" }), expected_version: 1 });
    const stale = await call("PUT", `/api/mtss/strategies/${id}`, manager, { ...strategy({ overview: "Again" }), expected_version: 1 });

    expect(changed.status).toBe(200);
    expect(changed.body.data!.version).toBe(2);
    expect(stale.status).toBe(409);
  });

  it("keeps a name another strategy has", async () => {
    const manager = await signIn(world.coordinator, MANAGER);
    await call("POST", "/api/mtss/strategies", manager, strategy());
    const other = await call<Strategy>("POST", "/api/mtss/strategies", manager, strategy({ name: `${TEST_RUN_ID} Other` }));

    const clash = await call("PUT", `/api/mtss/strategies/${other.body.data!.id}`, manager, { ...strategy(), expected_version: 1 });

    expect(clash.status).toBe(409);
  });

  it("retires a strategy and hides it from readers, while a manager still sees it", async () => {
    const manager = await signIn(world.coordinator, MANAGER);
    const created = await call<Strategy>("POST", "/api/mtss/strategies", manager, strategy());
    const id = created.body.data!.id;

    const retired = await call<Strategy>("PUT", `/api/mtss/strategies/${id}/active`, manager, { is_active: false, expected_version: 1 });
    const reader = await signIn(world.teacherOne, READER);
    const asReader = await call<Page>("GET", "/api/mtss/strategies", reader);
    const asReaderRetired = await call("GET", "/api/mtss/strategies?is_active=false", reader);
    const asManager = await call<Page>("GET", "/api/mtss/strategies?is_active=all", manager);

    expect(retired.body.data).toMatchObject({ is_active: false, version: 2 });
    expect(asReader.body.data!.items.some((item) => item.id === id)).toBe(false);
    expect(asReaderRetired.status).toBe(403);
    expect(asManager.body.data!.items.some((item) => item.id === id)).toBe(true);
  });

  it("filters by tier, area and search, and pages", async () => {
    const manager = await signIn(world.coordinator, MANAGER);
    await call("POST", "/api/mtss/strategies", manager, strategy({ name: `${TEST_RUN_ID} Alpha`, tiers: ["TIER_1"], focus_area_ids: [area.literacy], tags: ["reading"] }));
    await call("POST", "/api/mtss/strategies", manager, strategy({ name: `${TEST_RUN_ID} Beta`, tiers: ["TIER_3"], focus_area_ids: [area.mathematics], tags: ["numbers"] }));
    const names = async (query: string) =>
      (await call<Page>("GET", `/api/mtss/strategies?search=${TEST_RUN_ID}${query}`, manager)).body.data!.items.map((item) => item.name);

    expect(await names("&tier=TIER_1")).toEqual([`${TEST_RUN_ID} Alpha`]);
    expect(await names(`&focus_area_id=${area.mathematics}`)).toEqual([`${TEST_RUN_ID} Beta`]);
    expect((await call<Page>("GET", `/api/mtss/strategies?search=numbers`, manager)).body.data!.items.map((item) => item.name)).toContain(`${TEST_RUN_ID} Beta`);
    const first = await call<Page>("GET", `/api/mtss/strategies?search=${TEST_RUN_ID}&size=1`, manager);
    expect(first.body.data!.items).toHaveLength(1);
    expect(first.body.data!.paging).toMatchObject({ page: 1, size: 1, total: 2, total_pages: 2 });
  });

  it("records who created and changed a strategy", async () => {
    const manager = await signIn(world.coordinator, MANAGER);
    const created = await call<Strategy>("POST", "/api/mtss/strategies", manager, strategy());
    const id = created.body.data!.id;
    await call("PUT", `/api/mtss/strategies/${id}`, manager, { ...strategy({ overview: "Changed" }), expected_version: 1 });
    await call("PUT", `/api/mtss/strategies/${id}/active`, manager, { is_active: false, expected_version: 2 });

    const actions = (await prismaClient.mtssChange.findMany({ where: { strategy_id: id }, orderBy: { created_at: "asc" }, select: { action: true } })).map((row) => row.action);

    expect(actions).toEqual(["STRATEGY_CREATED", "STRATEGY_EDITED", "STRATEGY_ACTIVE_CHANGED"]);
  });

  it("answers 404 for a strategy that is not there", async () => {
    const reader = await signIn(world.teacherOne, READER);

    expect((await call("GET", "/api/mtss/strategies/6a000000-0000-4000-8000-000000000001", reader)).status).toBe(404);
    expect((await call("GET", "/api/mtss/strategies/not-an-id", reader)).status).toBe(400);
  });
});

describe("the strategies that come with the system", () => {
  it("are in the library with no author, each for a focus area and at least one tier, within the limits", async () => {
    const starters = await prismaClient.mtssStrategy.findMany({ where: { created_by_id: null }, include: { focus_areas: true } });

    expect(starters.length).toBeGreaterThanOrEqual(15);
    for (const row of starters) {
      expect(row.is_active).toBe(true);
      expect(row.focus_areas.length).toBeGreaterThan(0);
      expect(row.tiers.length).toBeGreaterThan(0);
      expect(row.name.length).toBeLessThanOrEqual(100);
      expect(row.steps.length).toBeGreaterThan(0);
      expect(row.name_key).toBe(row.name.toLowerCase());
    }
  });

  it("cover every focus area that is not Other, and Universal Support has some that fit every area", async () => {
    const covered = new Set((await prismaClient.mtssStrategyFocusArea.findMany({ where: { strategy: { created_by_id: null } }, select: { focus_area_id: true } })).map((link) => link.focus_area_id));
    for (const key of ["literacy", "mathematics", "indonesian", "english", "behavior", "sel", "attendance", "universal support"]) expect(covered.has(area[key]!)).toBe(true);
  });

  it("show up for a reader, with no author", async () => {
    const cookie = await signIn(world.teacherOne, READER);
    const page = (await call<Page>("GET", `/api/mtss/strategies?focus_area_id=${area.behavior}&size=100`, cookie)).body.data!;

    expect(page.items.some((item) => item.name === "Check-In Check-Out" && item.created_by === null)).toBe(true);
  });
});
