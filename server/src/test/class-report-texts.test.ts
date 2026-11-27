import { afterAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { LIMITS } from "../constants/limits";
import { prismaClient } from "../lib/prisma";
import { Permission } from "../permissions";
import type { ClassReportTextResponse } from "../service/class-report-text-service";
import { FakeCentral, hubCookie } from "./fake-hub";
import { createPersonTracker, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const one = people.create("texts-one");
const two = people.create("texts-two");
const reader = people.create("texts-reader");
const WRITER = [Permission.REPORT_READ, Permission.REPORT_WRITE];
const PATH = "/api/class-reports/texts";

async function call<T>(method: "GET" | "PUT" | "DELETE", url: string, cookie: string, body?: unknown) {
  const res = await web.request(url, { method, headers: { cookie, ...(method === "GET" ? {} : { "content-type": "application/json" }) }, ...(method === "GET" ? {} : { body: JSON.stringify(body ?? {}) }) });
  return { status: res.status, body: (await res.json()) as { data?: T; errors?: string } };
}

const signIn = (person: TestPerson, permissions: Permission[]) => {
  FakeCentral.grant(person.sub, { permissions: [Permission.USE, ...permissions] });
  return hubCookie(person);
};
const save = async (person: TestPerson, level: number, body: Record<string, unknown>) => call<ClassReportTextResponse>("PUT", `${PATH}/${level}`, await signIn(person, WRITER), body);
const mine = async (person: TestPerson) => (await call<{ items: ClassReportTextResponse[] }>("GET", PATH, await signIn(person, WRITER))).body.data!.items;

describe("the one text each teacher keeps for each level of the class report", () => {
  afterAll(async () => {
    for (const person of [one, two]) {
      const user = await prismaClient.user.findFirst({ where: { email: person.email }, select: { id: true } });
      if (user) await prismaClient.classReportText.deleteMany({ where: { owner_id: user.id } });
    }
    await people.cleanup();
  });

  it("belongs to the teacher who wrote it, in the order of the levels, and another teacher does not see it", async () => {
    await save(one, 3, { text: "Reached the goal." });
    await save(one, 1, { text: "Is starting." });
    await save(two, 1, { text: "Another teacher." });

    expect(await mine(one)).toEqual([{ level: 1, text: "Is starting.", version: 1 }, { level: 3, text: "Reached the goal.", version: 1 }]);
    expect(await mine(two)).toEqual([{ level: 1, text: "Another teacher.", version: 1 }]);
  });

  it("is changed only with the version that was read, and cleared once", async () => {
    expect((await save(one, 1, { text: "Changed", expected_version: 7 })).status).toBe(409);
    expect((await save(one, 1, { text: "No version" })).status).toBe(409);
    expect((await save(one, 2, { text: "Late", expected_version: 1 })).status).toBe(409);
    const changed = await save(one, 1, { text: "  Changed  ", expected_version: 1 });
    expect(changed.body.data).toEqual({ level: 1, text: "Changed", version: 2 });

    expect((await call("DELETE", `${PATH}/1`, await signIn(one, WRITER))).status).toBe(200);
    expect((await call("DELETE", `${PATH}/1`, await signIn(one, WRITER))).status).toBe(404);
  });

  it("refuses a level outside 1 to 3, an empty or long text, and a field that is not one", async () => {
    for (const level of [0, 4]) expect((await save(one, level, { text: "x" })).status).toBe(400);
    expect((await save(one, 2, { text: "   " })).status).toBe(400);
    expect((await save(one, 2, { text: "x".repeat(LIMITS.REPORT_LEVEL_TEXT_MAX + 1) })).status).toBe(400);
    expect((await save(one, 2, { text: "x", extra: 1 })).status).toBe(400);
  });

  it("is for the ones who write the reports", async () => {
    expect((await call("GET", PATH, await signIn(reader, [Permission.REPORT_READ]))).status).toBe(403);
    expect((await call("PUT", `${PATH}/1`, await signIn(reader, [Permission.REPORT_READ]), { text: "x" })).status).toBe(403);
  });
});
