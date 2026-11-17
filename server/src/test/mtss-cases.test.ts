import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { prismaClient } from "../lib/prisma";
import { Permission } from "../permissions";
import { deleteTestMtssData } from "./class-fixtures";
import { iepWorld } from "./iep-world";

const world = iepWorld("mc");
const { call, signIn } = world;
const READER = [Permission.USE, Permission.MTSS_READ];
const WRITER = [...READER, Permission.MTSS_WRITE];
const MANAGER = [...READER, Permission.MTSS_MANAGE];
const WIDE = [...MANAGER, Permission.SCOPE_ORGANIZATION];

type Person = { person_id: string; name: string };
type Case = {
  id: string;
  case_number: string;
  student: { id: string; full_name: string };
  areas: string[];
  status: string;
  tier: string | null;
  concern: string;
  lead: Person;
  team: (Person & { role: string })[];
  safety: { outcome: string; pathway_reference: string | null } | null;
  version: number;
  can_edit: boolean;
  can_manage: boolean;
  can_team: boolean;
};
type Page<T> = { items: T[]; paging: { total: number } };

// Signs the person in and makes one request, so their user row exists with these permissions before someone else names them.
const appear = async (person: Parameters<typeof signIn>[0], permissions: Permission[], unit?: string | null) => {
  const cookie = await signIn(person, permissions, unit);
  await call("GET", "/api/mtss/strategies", cookie);
  return cookie;
};

const clear = {
  immediate_danger: false,
  safeguarding: false,
  self_harm_or_threat: false,
  medical_concern: false,
  developmental_need: false,
  formal_request: false,
};
const open = (student: string, over: Record<string, unknown> = {}) => ({
  student_id: world.id(student),
  areas: ["LITERACY"],
  concern: "Reads well below the class",
  strengths: "Curious and kind",
  safety: clear,
  ...over,
});

beforeAll(() => world.setup());
afterAll(async () => {
  await deleteTestMtssData();
  await world.teardown();
});
beforeEach(() => deleteTestMtssData());

describe("opening a case", () => {
  it("is done by a teacher for a student they support, who becomes lead and the team", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);

    const response = await call<Case>("POST", "/api/mtss/cases", cookie, open("ana", { student_voice: "I like stories" }));

    expect(response.status).toBe(201);
    const made = response.body.data!;
    expect(made.case_number).toMatch(/^MTSS-\d{4}-\d{4}$/);
    expect(made).toMatchObject({ status: "INTAKE", tier: null, areas: ["LITERACY"], can_edit: true, can_manage: false, can_team: true, version: 1 });
    expect(made.student.full_name).toBe("Ana");
    expect(made.lead.person_id).toBe(world.teacherOne.sub);
    expect(made.team).toEqual([expect.objectContaining({ person_id: world.teacherOne.sub, role: "LEAD" })]);
    expect(made.safety).toMatchObject({ outcome: "CLEAR_FOR_MTSS", pathway_reference: null });
  });

  it("numbers the cases of the year in order", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);
    const first = await call<Case>("POST", "/api/mtss/cases", cookie, open("ana"));
    const second = await call<Case>("POST", "/api/mtss/cases", cookie, open("ana", { areas: ["MATHEMATICS"] }));

    const number = (value: string) => Number(value.slice(-4));
    expect(number(second.body.data!.case_number)).toBe(number(first.body.data!.case_number) + 1);
  });

  it("is refused for a student out of reach, a student that is not there, and without the permission", async () => {
    const teacherTwo = await signIn(world.teacherTwo, WRITER);
    const reader = await signIn(world.noIep, READER);

    expect((await call("POST", "/api/mtss/cases", teacherTwo, open("ana"))).status).toBe(403);
    expect((await call("POST", "/api/mtss/cases", teacherTwo, open("dee", { student_id: "6a000000-0000-4000-8000-000000000001" }))).status).toBe(404);
    expect((await call("POST", "/api/mtss/cases", reader, open("ana"))).status).toBe(403);
  });

  it("is open to a manager for the students of their unit only, and to a wide manager for all", async () => {
    const manager = await signIn(world.coordinator, MANAGER);
    const wide = await signIn(world.coordinatorWide, WIDE);

    expect((await call("POST", "/api/mtss/cases", manager, open("ana"))).status).toBe(201);
    expect((await call("POST", "/api/mtss/cases", manager, open("bo"))).status).toBe(403);
    expect((await call("POST", "/api/mtss/cases", wide, open("bo"))).status).toBe(201);
  });

  it("lets a student have one open case per area, but another for a different area", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);
    await call("POST", "/api/mtss/cases", cookie, open("ana", { areas: ["LITERACY", "SEL"] }));

    const clash = await call("POST", "/api/mtss/cases", cookie, open("ana", { areas: ["SEL"] }));
    const other = await call("POST", "/api/mtss/cases", cookie, open("ana", { areas: ["BEHAVIOR"] }));

    expect(clash.status).toBe(409);
    expect(other.status).toBe(201);
  });

  it("refuses what the limits and the enums do not allow", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);
    const post = (over: Record<string, unknown>) => call("POST", "/api/mtss/cases", cookie, open("ana", over));

    expect((await post({ areas: [] })).status).toBe(400);
    expect((await post({ areas: ["LITERACY", "LITERACY"] })).status).toBe(400);
    expect((await post({ areas: ["LITERACY", "MATHEMATICS", "SEL", "BEHAVIOR", "ENGLISH"] })).status).toBe(400);
    expect((await post({ areas: ["COOKING"] })).status).toBe(400);
    expect((await post({ concern: "" })).status).toBe(400);
    expect((await post({ concern: "x".repeat(2001) })).status).toBe(400);
    expect((await post({ extra: 1 })).status).toBe(400);
    expect((await post({ safety: { ...clear, immediate_danger: "yes" } })).status).toBe(400);
    expect((await post({ safety: { immediate_danger: false } })).status).toBe(400);
  });
});

describe("the safety screen", () => {
  const casesOf = (student: string) => prismaClient.mtssCase.count({ where: { student_id: world.id(student) } });

  it("stops a case when there is danger, safeguarding, self-harm or a medical concern, and keeps nothing", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);

    for (const fact of ["immediate_danger", "safeguarding", "self_harm_or_threat", "medical_concern"]) {
      const response = await call("POST", "/api/mtss/cases", cookie, open("ana", { safety: { ...clear, [fact]: true } }));
      expect(response.status).toBe(422);
    }

    expect(await casesOf("ana")).toBe(0);
    expect(await prismaClient.mtssSafetyScreen.count({ where: { case: { student_id: world.id("ana") } } })).toBe(0);
  });

  it("lets a developmental need or a formal request run beside MTSS, with the reference of the other pathway", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);

    const response = await call<Case>("POST", "/api/mtss/cases", cookie, open("ana", { safety: { ...clear, developmental_need: true, pathway_reference: "SE-2026-14" } }));

    expect(response.status).toBe(201);
    expect(response.body.data!.safety).toMatchObject({ outcome: "PARALLEL_FORMAL_PATHWAY", pathway_reference: "SE-2026-14" });
  });

  it("takes a pathway reference only when there is a formal pathway", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);

    const response = await call("POST", "/api/mtss/cases", cookie, open("ana", { safety: { ...clear, pathway_reference: "SE-1" } }));

    expect(response.status).toBe(400);
    expect(await casesOf("ana")).toBe(0);
  });

  it("is judged by the server, not by an outcome the client sends", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);

    const response = await call("POST", "/api/mtss/cases", cookie, open("ana", { safety: { ...clear, immediate_danger: true, outcome: "CLEAR_FOR_MTSS" } }));

    expect(response.status).toBe(400);
  });
});

describe("reading cases", () => {
  it("shows a case to the teachers of the student and the manager of the unit, and to nobody else", async () => {
    const made = (await call<Case>("POST", "/api/mtss/cases", await signIn(world.teacherOne, WRITER), open("ana"))).body.data!;

    expect((await call("GET", `/api/mtss/cases/${made.id}`, await signIn(world.teacherOne, READER))).status).toBe(200);
    expect((await call("GET", `/api/mtss/cases/${made.id}`, await signIn(world.coordinator, MANAGER))).status).toBe(200);
    expect((await call("GET", `/api/mtss/cases/${made.id}`, await signIn(world.teacherTwo, READER))).status).toBe(403);
    expect((await call("GET", `/api/mtss/cases/${made.id}`, await signIn(world.coordinatorSecondary, MANAGER, "secondary"))).status).toBe(403);
    expect((await call("GET", "/api/mtss/cases/6a000000-0000-4000-8000-000000000001", await signIn(world.coordinator, MANAGER))).status).toBe(404);
  });

  it("lists only the cases in reach, and filters them", async () => {
    const teacherOne = await signIn(world.teacherOne, WRITER);
    const teacherTwo = await signIn(world.teacherTwo, WRITER);
    await call("POST", "/api/mtss/cases", teacherOne, open("ana"));
    await call("POST", "/api/mtss/cases", teacherTwo, open("dee", { areas: ["BEHAVIOR"] }));

    const mine = await call<Page<Case>>("GET", "/api/mtss/cases", teacherOne);
    const unit = await call<Page<Case>>("GET", "/api/mtss/cases", await signIn(world.coordinator, MANAGER));
    const byArea = await call<Page<Case>>("GET", "/api/mtss/cases?area=BEHAVIOR", await signIn(world.coordinator, MANAGER));
    const byLead = await call<Page<Case>>("GET", `/api/mtss/cases?lead_person_id=${world.teacherOne.sub}`, await signIn(world.coordinator, MANAGER));

    expect(mine.body.data!.items.map((item) => item.student.full_name)).toEqual(["Ana"]);
    expect(unit.body.data!.items.map((item) => item.student.full_name).sort()).toEqual(["Ana", "Dee"]);
    expect(byArea.body.data!.items.map((item) => item.student.full_name)).toEqual(["Dee"]);
    expect(byLead.body.data!.items.map((item) => item.student.full_name)).toEqual(["Ana"]);
    expect(unit.body.data!.paging.total).toBe(2);
  });

  it("lists the students in reach with their open cases", async () => {
    const teacherTwo = await signIn(world.teacherTwo, WRITER);
    await call("POST", "/api/mtss/cases", teacherTwo, open("dee"));

    const all = await call<Page<{ full_name: string; open_cases: { areas: string[] }[] }>>("GET", "/api/mtss/students", teacherTwo);
    const withCase = await call<Page<{ full_name: string }>>("GET", "/api/mtss/students?has_open_case=true", teacherTwo);
    const without = await call<Page<{ full_name: string }>>("GET", "/api/mtss/students?has_open_case=false", teacherTwo);
    const search = await call<Page<{ full_name: string }>>("GET", "/api/mtss/students?search=bo", teacherTwo);

    expect(all.body.data!.items.map((item) => item.full_name).sort()).toEqual(["Bo", "Dee"]);
    expect(all.body.data!.items.find((item) => item.full_name === "Dee")!.open_cases[0]!.areas).toEqual(["LITERACY"]);
    expect(withCase.body.data!.items.map((item) => item.full_name)).toEqual(["Dee"]);
    expect(without.body.data!.items.map((item) => item.full_name)).toEqual(["Bo"]);
    expect(search.body.data!.items.map((item) => item.full_name)).toEqual(["Bo"]);
  });
});

describe("editing the intake", () => {
  it("is done by the lead with the version it read, and a stale version is refused", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);
    const made = (await call<Case>("POST", "/api/mtss/cases", cookie, open("ana"))).body.data!;
    const body = { areas: ["LITERACY", "SEL"], concern: "Changed", strengths: "Same", student_voice: null, family_input: "Parents agree", expected_version: 1 };

    const changed = await call<Case>("PUT", `/api/mtss/cases/${made.id}`, cookie, body);
    const stale = await call("PUT", `/api/mtss/cases/${made.id}`, cookie, body);

    expect(changed.status).toBe(200);
    expect(changed.body.data).toMatchObject({ concern: "Changed", family_input: "Parents agree", areas: ["LITERACY", "SEL"], version: 2 });
    expect(stale.status).toBe(409);
  });

  it("refuses an area another open case of the student already has", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);
    await call("POST", "/api/mtss/cases", cookie, open("ana", { areas: ["MATHEMATICS"] }));
    const made = (await call<Case>("POST", "/api/mtss/cases", cookie, open("ana"))).body.data!;

    const clash = await call("PUT", `/api/mtss/cases/${made.id}`, cookie, { areas: ["MATHEMATICS"], concern: "x", strengths: "y", expected_version: 1 });

    expect(clash.status).toBe(409);
  });

  it("is refused for a teacher who is not on the team, and goes through for a manager", async () => {
    const made = (await call<Case>("POST", "/api/mtss/cases", await signIn(world.teacherOne, WRITER), open("ana"))).body.data!;
    const body = { areas: ["LITERACY"], concern: "By the manager", strengths: "Same", expected_version: 1 };

    expect((await call("PUT", `/api/mtss/cases/${made.id}`, await signIn(world.teacherTwo, WRITER), body)).status).toBe(403);
    expect((await call("PUT", `/api/mtss/cases/${made.id}`, await signIn(world.coordinator, MANAGER), body)).status).toBe(200);
  });

  it("is refused once the case is past intake", async () => {
    const cookie = await signIn(world.teacherOne, WRITER);
    const made = (await call<Case>("POST", "/api/mtss/cases", cookie, open("ana"))).body.data!;
    await prismaClient.mtssCase.update({ where: { id: made.id }, data: { status: "PLANNING" } });

    const response = await call("PUT", `/api/mtss/cases/${made.id}`, cookie, { areas: ["LITERACY"], concern: "x", strengths: "y", expected_version: 1 });

    expect(response.status).toBe(409);
  });
});

describe("the lead and the team", () => {
  it("hands the case to another teacher only through a manager", async () => {
    const made = (await call<Case>("POST", "/api/mtss/cases", await signIn(world.teacherOne, WRITER), open("ana"))).body.data!;
    await appear(world.teacherTwo, WRITER);

    const byTeacher = await call("PUT", `/api/mtss/cases/${made.id}/lead`, await signIn(world.teacherOne, WRITER), { lead_person_id: world.teacherTwo.sub, expected_version: 1 });
    const byManager = await call<Case>("PUT", `/api/mtss/cases/${made.id}/lead`, await signIn(world.coordinator, MANAGER), { lead_person_id: world.teacherTwo.sub, expected_version: 1 });

    expect(byTeacher.status).toBe(403);
    expect(byManager.status).toBe(200);
    expect(byManager.body.data!.lead.person_id).toBe(world.teacherTwo.sub);
    expect(byManager.body.data!.team.map((member) => [member.person_id, member.role])).toEqual(
      expect.arrayContaining([[world.teacherTwo.sub, "LEAD"], [world.teacherOne.sub, "MEMBER"]]),
    );
  });

  it("wants a lead who may write MTSS cases", async () => {
    const made = (await call<Case>("POST", "/api/mtss/cases", await signIn(world.teacherOne, WRITER), open("ana"))).body.data!;
    await appear(world.noIep, READER);

    const response = await call("PUT", `/api/mtss/cases/${made.id}/lead`, await signIn(world.coordinator, MANAGER), { lead_person_id: world.noIep.sub, expected_version: 1 });
    const unknown = await call("PUT", `/api/mtss/cases/${made.id}/lead`, await signIn(world.coordinator, MANAGER), { lead_person_id: "nobody", expected_version: 1 });

    expect(response.status).toBe(400);
    expect(unknown.status).toBe(400);
  });

  it("lets the lead or a manager set the team, and the team reaches the student", async () => {
    const lead = await signIn(world.teacherOne, WRITER);
    const made = (await call<Case>("POST", "/api/mtss/cases", lead, open("ana"))).body.data!;
    const teacherTwo = await appear(world.teacherTwo, READER);
    expect((await call("GET", `/api/mtss/cases/${made.id}`, teacherTwo)).status).toBe(403);

    const set = await call<Case>("PUT", `/api/mtss/cases/${made.id}/team`, lead, { members: [world.teacherTwo.sub, world.teacherOne.sub], expected_version: 1 });
    const outsider = await call("PUT", `/api/mtss/cases/${made.id}/team`, teacherTwo, { members: [], expected_version: 2 });

    expect(set.status).toBe(200);
    expect(set.body.data!.team.map((member) => [member.person_id, member.role])).toEqual(
      expect.arrayContaining([[world.teacherOne.sub, "LEAD"], [world.teacherTwo.sub, "MEMBER"]]),
    );
    expect(set.body.data!.team).toHaveLength(2);
    expect((await call("GET", `/api/mtss/cases/${made.id}`, teacherTwo)).status).toBe(200);
    expect(outsider.status).toBe(403);
  });

  it("wants team members who may see MTSS, no duplicates, and at most eight", async () => {
    const lead = await signIn(world.teacherOne, WRITER);
    const made = (await call<Case>("POST", "/api/mtss/cases", lead, open("ana"))).body.data!;
    await appear(world.noIep, [Permission.USE]);
    await appear(world.teacherTwo, READER);
    const put = (members: string[]) => call("PUT", `/api/mtss/cases/${made.id}/team`, lead, { members, expected_version: 1 });

    expect((await put([world.noIep.sub])).status).toBe(400);
    expect((await put([world.teacherTwo.sub, world.teacherTwo.sub])).status).toBe(400);
    expect((await put(Array.from({ length: 9 }, (_, index) => `p${index}`))).status).toBe(400);
  });
});

describe("the people to pick", () => {
  type Row = { person_id: string; name: string; email: string };

  it("lists who may lead a case, and who may sit on its team, by name or email", async () => {
    await appear(world.teacherOne, WRITER);
    await appear(world.teacherTwo, READER);
    await appear(world.noIep, [Permission.USE]);
    const cookie = await signIn(world.coordinator, MANAGER);
    const ids = async (query: string) => (await call<Page<Row>>("GET", `/api/mtss/people?${query}`, cookie)).body.data!.items.map((row) => row.person_id);

    const leads = await ids("role=LEAD&size=100");
    const members = await ids("role=MEMBER&size=100");

    expect(leads).toContain(world.teacherOne.sub);
    expect(leads).not.toContain(world.teacherTwo.sub);
    expect(members).toEqual(expect.arrayContaining([world.teacherOne.sub, world.teacherTwo.sub]));
    expect(members).not.toContain(world.noIep.sub);
    expect(await ids(`role=MEMBER&search=${encodeURIComponent(world.teacherTwo.email.slice(0, 12))}&size=100`)).toContain(world.teacherTwo.sub);
  });

  it("is for readers only, and refuses an unknown role", async () => {
    expect((await call("GET", "/api/mtss/people", await signIn(world.noIep, [Permission.USE]))).status).toBe(403);
    expect((await call("GET", "/api/mtss/people?role=BOSS", await signIn(world.coordinator, MANAGER))).status).toBe(400);
  });
});

describe("the record of changes", () => {
  it("notes who opened, edited, handed over and changed the team of a case", async () => {
    const lead = await signIn(world.teacherOne, WRITER);
    const made = (await call<Case>("POST", "/api/mtss/cases", lead, open("ana"))).body.data!;
    await appear(world.teacherTwo, WRITER);
    await call("PUT", `/api/mtss/cases/${made.id}`, lead, { areas: ["LITERACY"], concern: "Changed", strengths: "Same", expected_version: 1 });
    await call("PUT", `/api/mtss/cases/${made.id}/team`, lead, { members: [world.teacherTwo.sub], expected_version: 2 });
    await call("PUT", `/api/mtss/cases/${made.id}/lead`, await signIn(world.coordinator, MANAGER), { lead_person_id: world.teacherTwo.sub, expected_version: 3 });

    const actions = (await prismaClient.mtssChange.findMany({ where: { case_id: made.id }, orderBy: { created_at: "asc" }, select: { action: true } })).map((row) => row.action);

    expect(actions).toEqual(["CASE_OPENED", "CASE_EDITED", "TEAM_CHANGED", "LEAD_CHANGED"]);
  });
});
