import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { IepErrorMessage } from "../constants/iep";
import { LIMITS } from "../constants/limits";
import { prismaClient } from "../lib/prisma";
import type { IepNarrativeTemplateResponse } from "../service/iep-narrative-template-service";
import { READER, WRITER, iepWorld } from "./iep-world";
import type { TestPerson } from "./test-utils";

const world = iepWorld("nt");
const { call, signIn } = world;

const clean = async () => {
  for (const person of [world.teacherOne, world.teacherTwo]) {
    const user = await prismaClient.user.findFirst({ where: { email: person.email }, select: { id: true } });
    if (user) await prismaClient.iepNarrativeTemplate.deleteMany({ where: { owner_id: user.id } });
  }
};

beforeAll(() => world.setup());
afterAll(async () => {
  await clean();
  await world.teardown();
});
beforeEach(async () => {
  await clean();
  await world.reset();
});

const PATH = "/api/iep/narrative-templates";
const save = async (teacher: TestPerson, score: number, body: Record<string, unknown>) => call<IepNarrativeTemplateResponse>("PUT", `${PATH}/${score}`, await signIn(teacher, WRITER), body);
const mine = async (teacher: TestPerson) => (await call<{ items: IepNarrativeTemplateResponse[] }>("GET", PATH, await signIn(teacher, WRITER))).body.data!.items;

describe("the one text each SE teacher keeps for each score", () => {
  it("belongs to the teacher who wrote it, in the order of the scores, and another teacher does not see it", async () => {
    await save(world.teacherOne, 4, { text: "Konsisten." });
    await save(world.teacherOne, 2, { text: "Mulai menunjukkan kemampuan." });
    await save(world.teacherTwo, 2, { text: "Tulisan guru lain." });

    expect(await mine(world.teacherOne)).toEqual([
      { score: 2, text: "Mulai menunjukkan kemampuan.", version: 1 },
      { score: 4, text: "Konsisten.", version: 1 },
    ]);
    expect(await mine(world.teacherTwo)).toEqual([{ score: 2, text: "Tulisan guru lain.", version: 1 }]);
  });

  it("is written by an SE teacher, and refuses a score out of range, an empty or too long text, and a field that is not allowed", async () => {
    expect((await call("PUT", `${PATH}/2`, await signIn(world.teacherOne, READER), { text: "x" })).status).toBe(403);

    const teacher = await signIn(world.teacherOne, WRITER);
    for (const score of ["0", "6", "2.5", "x"]) expect((await call("PUT", `${PATH}/${score}`, teacher, { text: "x" })).status).toBe(400);
    for (const bad of [{ text: "" }, { text: "   " }, { text: "x".repeat(LIMITS.IEP_NARRATIVE_TEMPLATE_MAX + 1) }, { text: "x", extra: 1 }, { text: "x", expected_version: 0 }]) {
      expect((await call("PUT", `${PATH}/2`, teacher, bad)).status).toBe(400);
    }
    expect((await call("PUT", `${PATH}/2`, teacher, { text: "x".repeat(LIMITS.IEP_NARRATIVE_TEMPLATE_MAX) })).status).toBe(200);
  });

  it("is changed with the version that was read, and a stale or missing version is a conflict", async () => {
    const first = await save(world.teacherOne, 3, { text: "First words." });
    expect(first.body.data).toEqual({ score: 3, text: "First words.", version: 1 });
    // Written again without the version it was read at.
    expect((await save(world.teacherOne, 3, { text: "Again." })).status).toBe(409);

    const changed = await save(world.teacherOne, 3, { text: "New words.", expected_version: 1 });
    expect(changed.body.data).toEqual({ score: 3, text: "New words.", version: 2 });
    const stale = await save(world.teacherOne, 3, { text: "Late.", expected_version: 1 });
    expect(stale.status).toBe(409);
    expect(stale.body.errors).toBe(IepErrorMessage.VERSION_CONFLICT);
    // A version for a text that was never written.
    expect((await save(world.teacherOne, 5, { text: "x", expected_version: 1 })).status).toBe(409);
    // Another teacher writes their own for the same score, and the first is untouched.
    expect((await save(world.teacherTwo, 3, { text: "Mine." })).status).toBe(200);
    expect((await mine(world.teacherOne))[0]!.text).toBe("New words.");
  });

  it("is emptied by the teacher only, and is as if it were not there for another", async () => {
    await save(world.teacherOne, 1, { text: "Early words." });

    expect((await call("DELETE", `${PATH}/1`, await signIn(world.teacherTwo, WRITER))).status).toBe(404);
    expect(await mine(world.teacherOne)).toHaveLength(1);
    expect((await call("DELETE", `${PATH}/1`, await signIn(world.teacherOne, READER))).status).toBe(403);
    expect((await call("DELETE", `${PATH}/1`, await signIn(world.teacherOne, WRITER))).status).toBe(200);
    expect(await mine(world.teacherOne)).toEqual([]);
    expect((await call("DELETE", `${PATH}/1`, await signIn(world.teacherOne, WRITER))).status).toBe(404);
  });
});
