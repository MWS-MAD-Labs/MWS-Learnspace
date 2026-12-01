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
const save = async (person: TestPerson, level: number, body: Record<string, unknown>, where: { kind: string; field: string; query: string } = { kind: "MONTHLY", field: "highlight", query: "" }) => call<ClassReportTextResponse>("PUT", `${PATH}/${where.kind}/${where.field}/${level}${where.query}`, await signIn(person, WRITER), body);
const mine = async (person: TestPerson, kind = "MONTHLY") => (await call<{ items: (ClassReportTextResponse & { [key: string]: unknown })[] }>("GET", `${PATH}?kind=${kind}`, await signIn(person, WRITER))).body.data!.items;
const text = (level: number, words: string, version = 1, kind: string = "MONTHLY", field = "highlight", subject_id: string | null = null, grade_id: string | null = null) => ({ kind, field, level, subject_id, grade_id, text: words, version }) as never;

describe("the words each teacher keeps for the parts of the class reports", () => {
  afterAll(async () => {
    for (const person of [one, two]) {
      const user = await prismaClient.user.findFirst({ where: { email: person.email }, select: { id: true } });
      if (user) await prismaClient.classReportText.deleteMany({ where: { owner_id: user.id } });
    }
    await prismaClient.subject.deleteMany({ where: { name: "TEST_TEXT Math" } });
    await people.cleanup();
  });

  it("belongs to the teacher who wrote it, in the order of the levels, and another teacher does not see it", async () => {
    await save(one, 3, { text: "Reached the goal." });
    await save(one, 1, { text: "Is starting." });
    await save(two, 1, { text: "Another teacher." });

    expect(await mine(one)).toEqual([text(1, "Is starting."), text(3, "Reached the goal.")]);
    expect(await mine(two)).toEqual([text(1, "Another teacher.")]);
  });

  it("is changed only with the version that was read, and cleared once", async () => {
    expect((await save(one, 1, { text: "Changed", expected_version: 7 })).status).toBe(409);
    expect((await save(one, 1, { text: "No version" })).status).toBe(409);
    expect((await save(one, 2, { text: "Late", expected_version: 1 })).status).toBe(409);
    const changed = await save(one, 1, { text: "  Changed  ", expected_version: 1 });
    expect(changed.body.data).toEqual(text(1, "Changed", 2));

    expect((await call("DELETE", `${PATH}/MONTHLY/highlight/1`, await signIn(one, WRITER))).status).toBe(200);
    expect((await call("DELETE", `${PATH}/MONTHLY/highlight/1`, await signIn(one, WRITER))).status).toBe(404);
  });

  it("keeps a set for each kind of report, and one for a part with no level", async () => {
    await save(one, 0, { text: "Mid accomplishments." }, { kind: "MID_SEMESTER", field: "accomplishments", query: "" });
    await save(one, 0, { text: "Month closing." }, { kind: "MONTHLY", field: "closing", query: "" });

    expect(await mine(one, "MID_SEMESTER")).toEqual([text(0, "Mid accomplishments.", 1, "MID_SEMESTER", "accomplishments")]);
    expect((await mine(one)).map((row) => row.field)).toEqual(["closing", "highlight"] as never);
  });

  it("keeps a set for the Semester report too, with the parts of the Mid Semester one", async () => {
    await save(one, 0, { text: "Semester accomplishments." }, { kind: "SEMESTER", field: "accomplishments", query: "" });

    expect(await mine(one, "SEMESTER")).toEqual([text(0, "Semester accomplishments.", 1, "SEMESTER", "accomplishments")]);
    expect((await save(one, 0, { text: "x" }, { kind: "SEMESTER", field: "goals_next_month", query: "" })).status).toBe(400);
  });

  it("keeps words for a subject besides the words for every subject, and not for a part about the whole student", async () => {
    const math = await prismaClient.subject.create({ data: { name: "TEST_TEXT Math", name_key: "test_text math", synced_at: new Date() } });
    const forSubject = await save(one, 2, { text: "Math words." }, { kind: "MONTHLY", field: "highlight", query: `?subject_id=${math.id}` });
    expect(forSubject.body.data).toEqual(text(2, "Math words.", 1, "MONTHLY", "highlight", math.id));
    expect((await mine(one)).filter((row) => row.field === "highlight" && row.level === 2).map((row) => row.subject_id)).toEqual([math.id]);
    expect((await save(one, 0, { text: "x" }, { kind: "MONTHLY", field: "closing", query: `?subject_id=${math.id}` })).status).toBe(400);
    expect((await save(one, 2, { text: "x" }, { kind: "MONTHLY", field: "highlight", query: "?subject_id=00000000-0000-4000-8000-000000000000" })).status).toBe(404);
  });

  it("keeps words for a subject in one grade besides the ones for every grade, and refuses a grade with no subject or one that does not exist", async () => {
    const math = await prismaClient.subject.findFirstOrThrow({ where: { name: "TEST_TEXT Math" } });
    const grade = await prismaClient.grade.create({ data: { central_id: `test-text-grade-${Date.now()}`, name: "TEST_TEXT G", synced_at: new Date() } });
    try {
      const forGrade = await save(one, 3, { text: "Grade words." }, { kind: "MONTHLY", field: "highlight", query: `?subject_id=${math.id}&grade_id=${grade.id}` });
      expect(forGrade.body.data).toEqual(text(3, "Grade words.", 1, "MONTHLY", "highlight", math.id, grade.id));
      const same = await save(one, 3, { text: "Subject words." }, { kind: "MONTHLY", field: "highlight", query: `?subject_id=${math.id}` });
      expect(same.body.data).toEqual(text(3, "Subject words.", 1, "MONTHLY", "highlight", math.id, null));
      expect((await mine(one)).filter((row) => row.field === "highlight" && row.level === 3 && row.subject_id === math.id).map((row) => row.grade_id).sort()).toEqual([grade.id, null].sort() as never);
      expect((await save(one, 3, { text: "x" }, { kind: "MONTHLY", field: "highlight", query: `?grade_id=${grade.id}` })).status).toBe(400);
      expect((await save(one, 3, { text: "x" }, { kind: "MONTHLY", field: "highlight", query: `?subject_id=${math.id}&grade_id=00000000-0000-4000-8000-000000000000` })).status).toBe(404);
    } finally {
      const user = await prismaClient.user.findFirst({ where: { email: one.email }, select: { id: true } });
      if (user) await prismaClient.classReportText.deleteMany({ where: { owner_id: user.id } });
      await prismaClient.grade.delete({ where: { id: grade.id } });
    }
  });

  it("refuses a part the kind has not, a level the part has not, an empty or long text, and a field that is not one", async () => {
    expect((await save(one, 0, { text: "x" }, { kind: "MID_SEMESTER", field: "goals_next_month", query: "" })).status).toBe(400);
    expect((await save(one, 0, { text: "x" })).status).toBe(400);
    expect((await save(one, 1, { text: "x" }, { kind: "MONTHLY", field: "closing", query: "" })).status).toBe(400);
    expect((await save(one, 4, { text: "x" })).status).toBe(400);
    expect((await save(one, 2, { text: "x" }, { kind: "MONTHLY", field: "nope", query: "" })).status).toBe(400);
    expect((await save(one, 2, { text: "   " })).status).toBe(400);
    expect((await save(one, 2, { text: "x".repeat(LIMITS.REPORT_LEVEL_TEXT_MAX + 1) })).status).toBe(400);
    expect((await save(one, 2, { text: "x", extra: 1 })).status).toBe(400);
  });

  it("is for the ones who write the reports", async () => {
    expect((await call("GET", PATH, await signIn(reader, [Permission.REPORT_READ]))).status).toBe(403);
    expect((await call("PUT", `${PATH}/MONTHLY/highlight/1`, await signIn(reader, [Permission.REPORT_READ]), { text: "x" })).status).toBe(403);
  });
});
