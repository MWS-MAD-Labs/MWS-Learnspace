import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { IepNarrativeMessage } from "../constants/iep";
import { LIMITS } from "../constants/limits";
import { prismaClient } from "../lib/prisma";
import type { IepNarrativeTemplateResponse } from "../service/iep-narrative-template-service";
import { MANAGER, READER, WRITER, iepWorld } from "./iep-world";

const world = iepWorld("nt");
const { call, signIn } = world;

beforeAll(() => world.setup());
afterAll(async () => {
  await prismaClient.iepNarrativeTemplate.deleteMany({ where: { title: { startsWith: "Test " } } });
  await world.teardown();
});
beforeEach(async () => {
  await prismaClient.iepNarrativeTemplate.deleteMany({ where: { title: { startsWith: "Test " } } });
  await world.reset();
});

const PATH = "/api/iep/narrative-templates";
const make = async (score: number, title: string, text = "Ananda mulai menunjukkan kemampuan.") => (await call<IepNarrativeTemplateResponse>("POST", PATH, await signIn(world.coordinator, MANAGER), { score, title, text })).body.data!;

describe("the words kept for each score", () => {
  it("are written by the coordinator, one list for every SE teacher and every student, in the order they were added", async () => {
    const first = await make(2, "Test Emerging A");
    const second = await make(2, "Test Emerging B", "Another way to say it.");
    await make(4, "Test Consistent");

    expect([first.position, second.position, first.version, first.is_active]).toEqual([1, 2, 1, true]);
    // Every teacher who reads the IEP reads them, the ones of a score together.
    for (const teacher of [world.teacherOne, world.teacherTwo]) {
      const list = await call<{ items: IepNarrativeTemplateResponse[] }>("GET", `${PATH}?score=2`, await signIn(teacher, WRITER));
      expect(list.status).toBe(200);
      expect(list.body.data!.items.map((item) => item.title)).toEqual(["Test Emerging A", "Test Emerging B"]);
    }
    const all = await call<{ items: IepNarrativeTemplateResponse[] }>("GET", PATH, await signIn(world.teacherOne, READER));
    expect(all.body.data!.items.filter((item) => item.title.startsWith("Test ")).map((item) => item.score)).toEqual([2, 2, 4]);
  });

  it("are written by the coordinator only, and refuse a duplicate title in a score, a score out of range, and a field that is not allowed", async () => {
    const teacher = await signIn(world.teacherOne, WRITER);
    expect((await call("POST", PATH, teacher, { score: 2, title: "Test Nope", text: "x" })).status).toBe(403);

    const coordinator = await signIn(world.coordinator, MANAGER);
    await make(2, "Test Same");
    expect((await call("POST", PATH, coordinator, { score: 2, title: "test same", text: "y" })).status).toBe(409);
    expect((await call("POST", PATH, coordinator, { score: 3, title: "Test Same", text: "y" })).status).toBe(201);
    for (const bad of [{ score: 0 }, { score: 6 }, { score: 2.5 }, { score: "2" }, { title: "" }, { text: "" }, { title: "x".repeat(LIMITS.IEP_NARRATIVE_TITLE_MAX + 1) }, { text: "x".repeat(LIMITS.IEP_NARRATIVE_TEMPLATE_MAX + 1) }, { extra: 1 }]) {
      expect((await call("POST", PATH, coordinator, { score: 2, title: "Test Bad", text: "ok", ...bad })).status).toBe(400);
    }
    expect((await call("GET", `${PATH}?score=9`, coordinator)).status).toBe(400);
  });

  it("are changed with the version that was read, and put away rather than deleted, so they stay out of the list until asked for", async () => {
    const coordinator = await signIn(world.coordinator, MANAGER);
    const item = await make(1, "Test Early", "First words.");

    const renamed = await call<IepNarrativeTemplateResponse>("PUT", `${PATH}/${item.id}`, coordinator, { title: "Test Early Two", text: "New words.", expected_version: 1 });
    expect(renamed.body.data).toMatchObject({ title: "Test Early Two", text: "New words.", version: 2 });
    expect((await call("PUT", `${PATH}/${item.id}`, coordinator, { title: "Test Late", text: "x", expected_version: 1 })).status).toBe(409);
    expect((await call("PUT", `${PATH}/${crypto.randomUUID()}`, coordinator, { title: "Test X", text: "x", expected_version: 1 })).status).toBe(404);

    const off = await call<IepNarrativeTemplateResponse>("PUT", `${PATH}/${item.id}/active`, coordinator, { is_active: false, expected_version: 2 });
    expect(off.body.data).toMatchObject({ is_active: false, version: 3 });
    const teacher = await signIn(world.teacherOne, WRITER);
    const hidden = await call<{ items: IepNarrativeTemplateResponse[] }>("GET", `${PATH}?score=1`, teacher);
    expect(hidden.body.data!.items.map((row) => row.id)).not.toContain(item.id);
    const shown = await call<{ items: IepNarrativeTemplateResponse[] }>("GET", `${PATH}?score=1&include_inactive=true`, teacher);
    expect(shown.body.data!.items.map((row) => row.id)).toContain(item.id);
    expect((await call("PUT", `${PATH}/${item.id}/active`, teacher, { is_active: true, expected_version: 3 })).status).toBe(403);
  });

  it("hold no more than a score can hold", async () => {
    const coordinator = await signIn(world.coordinator, MANAGER);
    await prismaClient.iepNarrativeTemplate.createMany({ data: Array.from({ length: LIMITS.IEP_NARRATIVE_TEMPLATES_MAX }, (_, index) => ({ score: 5, title: `Test Full ${index}`, title_key: `test full ${index}`, text: "x", position: index + 1 })) });

    const refused = await call("POST", PATH, coordinator, { score: 5, title: "Test One More", text: "x" });

    expect(refused.status).toBe(409);
    expect(refused.body.errors).toBe(IepNarrativeMessage.FULL);
  });
});
