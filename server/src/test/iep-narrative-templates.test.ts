import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { IepNarrativeMessage } from "../constants/iep";
import { LIMITS } from "../constants/limits";
import { prismaClient } from "../lib/prisma";
import type { IepNarrativeTemplateResponse } from "../service/iep-narrative-template-service";
import { READER, WRITER, iepWorld } from "./iep-world";
import type { TestPerson } from "./test-utils";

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
const make = async (teacher: TestPerson, score: number, title: string, text = "Ananda mulai menunjukkan kemampuan.") => (await call<IepNarrativeTemplateResponse>("POST", PATH, await signIn(teacher, WRITER), { score, title, text })).body.data!;
const mine = async (teacher: TestPerson, query = "") => (await call<{ items: IepNarrativeTemplateResponse[] }>("GET", `${PATH}${query}`, await signIn(teacher, WRITER))).body.data!.items.filter((item) => item.title.startsWith("Test "));

describe("the words each SE teacher keeps for each score", () => {
  it("belong to the teacher who wrote them: another teacher does not see them, and they come in the order they were added", async () => {
    const first = await make(world.teacherOne, 2, "Test Emerging A");
    const second = await make(world.teacherOne, 2, "Test Emerging B", "Another way to say it.");
    await make(world.teacherOne, 4, "Test Consistent");
    await make(world.teacherTwo, 2, "Test Other Teacher");

    expect([first.position, second.position, first.version, first.is_active]).toEqual([1, 2, 1, true]);
    expect((await mine(world.teacherOne, "?score=2")).map((item) => item.title)).toEqual(["Test Emerging A", "Test Emerging B"]);
    expect((await mine(world.teacherOne)).map((item) => item.score)).toEqual([2, 2, 4]);
    expect((await mine(world.teacherTwo)).map((item) => item.title)).toEqual(["Test Other Teacher"]);
  });

  it("are written by an SE teacher, and refuse a duplicate title in a score of the same teacher, a score out of range, and a field that is not allowed", async () => {
    expect((await call("POST", PATH, await signIn(world.teacherOne, READER), { score: 2, title: "Test Nope", text: "x" })).status).toBe(403);

    const teacher = await signIn(world.teacherOne, WRITER);
    await make(world.teacherOne, 2, "Test Same");
    expect((await call("POST", PATH, teacher, { score: 2, title: "test same", text: "y" })).status).toBe(409);
    expect((await call("POST", PATH, teacher, { score: 3, title: "Test Same", text: "y" })).status).toBe(201);
    // Another teacher may use the same title.
    expect((await call("POST", PATH, await signIn(world.teacherTwo, WRITER), { score: 2, title: "Test Same", text: "y" })).status).toBe(201);
    for (const bad of [{ score: 0 }, { score: 6 }, { score: 2.5 }, { score: "2" }, { title: "" }, { text: "" }, { title: "x".repeat(LIMITS.IEP_NARRATIVE_TITLE_MAX + 1) }, { text: "x".repeat(LIMITS.IEP_NARRATIVE_TEMPLATE_MAX + 1) }, { extra: 1 }]) {
      expect((await call("POST", PATH, teacher, { score: 2, title: "Test Bad", text: "ok", ...bad })).status).toBe(400);
    }
    expect((await call("GET", `${PATH}?score=9`, teacher)).status).toBe(400);
  });

  it("are changed with the version that was read, by their teacher only, and put away rather than deleted", async () => {
    const teacher = await signIn(world.teacherOne, WRITER);
    const item = await make(world.teacherOne, 1, "Test Early", "First words.");

    const renamed = await call<IepNarrativeTemplateResponse>("PUT", `${PATH}/${item.id}`, teacher, { title: "Test Early Two", text: "New words.", expected_version: 1 });
    expect(renamed.body.data).toMatchObject({ title: "Test Early Two", text: "New words.", version: 2 });
    expect((await call("PUT", `${PATH}/${item.id}`, teacher, { title: "Test Late", text: "x", expected_version: 1 })).status).toBe(409);
    expect((await call("PUT", `${PATH}/${crypto.randomUUID()}`, teacher, { title: "Test X", text: "x", expected_version: 1 })).status).toBe(404);

    // The text of another teacher is as if it were not there.
    const other = await signIn(world.teacherTwo, WRITER);
    expect((await call("PUT", `${PATH}/${item.id}`, other, { title: "Test Mine Now", text: "x", expected_version: 2 })).status).toBe(404);
    expect((await call("PUT", `${PATH}/${item.id}/active`, other, { is_active: false, expected_version: 2 })).status).toBe(404);

    const off = await call<IepNarrativeTemplateResponse>("PUT", `${PATH}/${item.id}/active`, teacher, { is_active: false, expected_version: 2 });
    expect(off.body.data).toMatchObject({ is_active: false, version: 3 });
    expect((await mine(world.teacherOne, "?score=1")).map((row) => row.id)).not.toContain(item.id);
    expect((await mine(world.teacherOne, "?score=1&include_inactive=true")).map((row) => row.id)).toContain(item.id);
  });

  it("hold no more than a score can hold for a teacher", async () => {
    const owner = await prismaClient.user.findFirstOrThrow({ where: { email: world.teacherOne.email } });
    await prismaClient.iepNarrativeTemplate.createMany({ data: Array.from({ length: LIMITS.IEP_NARRATIVE_TEMPLATES_MAX }, (_, index) => ({ owner_id: owner.id, score: 5, title: `Test Full ${index}`, title_key: `test full ${index}`, text: "x", position: index + 1 })) });

    const refused = await call("POST", PATH, await signIn(world.teacherOne, WRITER), { score: 5, title: "Test One More", text: "x" });

    expect(refused.status).toBe(409);
    expect(refused.body.errors).toBe(IepNarrativeMessage.FULL);
    expect((await call("POST", PATH, await signIn(world.teacherTwo, WRITER), { score: 5, title: "Test One More", text: "x" })).status).toBe(201);
  });
});
