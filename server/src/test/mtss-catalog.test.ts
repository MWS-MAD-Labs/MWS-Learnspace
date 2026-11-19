import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { TeacherRole, WorkforceMemberType } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { Permission } from "../permissions";
import { centralId } from "./academic-fixtures";
import { deleteTestMtssData } from "./class-fixtures";
import { iepWorld } from "./iep-world";
import { TEST_RUN_ID } from "./test-utils";

const world = iepWorld("mk");
const { call, signIn } = world;
const READER = [Permission.USE, Permission.MTSS_READ];
const WRITER = [...READER, Permission.MTSS_WRITE];
const MANAGER = [...READER, Permission.MTSS_MANAGE];

type Rule = { subject: { key: string; name: string } | null; job_position: string | null; role: string | null };
type Area = { id: string; name: string; is_universal: boolean; is_active: boolean; rules: Rule[]; version: number; created_by: { person_id: string } | null };
type Goal = { id: string; focus_area: { id: string; name: string }; tiers: string[]; title: string; mode: string; unit: string | null; direction: string | null; criteria: string[]; is_active: boolean; version: number };
type Page<T> = { items: T[]; paging: { total: number } };

const SUBJECT = `${TEST_RUN_ID} bahasa`;
const JOB = "Teacher Bahasa Indonesia";
const area = (over: Record<string, unknown> = {}) => ({ name: `${TEST_RUN_ID} Bahasa`, is_universal: false, rules: [{ subject_key: SUBJECT, job_position: JOB }], ...over });
const goal = (focusAreaId: string, over: Record<string, unknown> = {}) => ({
  focus_area_id: focusAreaId,
  tiers: ["TIER_2"],
  title: `${TEST_RUN_ID} Reading Speed`,
  mode: "QUANTITATIVE",
  unit: "words per minute",
  direction: "HIGHER_IS_BETTER",
  criteria: ["TARGET_TWICE_IN_ROW"],
  ...over,
});

const classOf = async (label: string) => (await prismaClient.class.findFirstOrThrow({ where: { central_id: centralId(label) } })).id;
const assign = async (label: string, who: { sub: string; email: string }, role: TeacherRole, subjectKey: string | null, jobPosition: string | null) =>
  prismaClient.teachingAssignment.create({
    data: {
      class_id: await classOf(label),
      role,
      subject_id: subjectKey === null ? null : (await prismaClient.subject.findUniqueOrThrow({ where: { name_key: subjectKey } })).id,
      member_type: WorkforceMemberType.EMPLOYEE,
      member_central_id: `${who.sub}-w`,
      member_person_id: who.sub,
      member_email: who.email,
      member_name: "Teacher",
      member_job_position: jobPosition,
      synced_at: new Date(),
    },
  });

const seeded: Record<string, string> = {};

async function clear() {
  await prismaClient.teachingAssignment.deleteMany({ where: { class: { central_id: { startsWith: TEST_RUN_ID } } } });
  await prismaClient.mtssIntervention.deleteMany({ where: { student: { central_id: { startsWith: TEST_RUN_ID } } } });
  await prismaClient.mtssGoalTemplate.deleteMany({ where: { title: { startsWith: TEST_RUN_ID } } });
  await prismaClient.mtssFocusArea.deleteMany({ where: { name: { startsWith: TEST_RUN_ID } } });
  await deleteTestMtssData();
}

beforeAll(async () => {
  await world.setup();
  await prismaClient.subject.create({ data: { name_key: SUBJECT, name: `${TEST_RUN_ID} Bahasa`, synced_at: new Date() } });
  for (const row of await prismaClient.mtssFocusArea.findMany({ select: { id: true, name_key: true } })) seeded[row.name_key] = row.id;
});
afterAll(async () => {
  await clear();
  await world.teardown();
});
beforeEach(clear);

describe("the focus areas that come with the system", () => {
  it("are there, with the rules for who may make an intervention for each", async () => {
    const response = await call<Area[]>("GET", "/api/mtss/focus-areas", await signIn(world.teacherOne, READER));

    expect(response.status).toBe(200);
    const byName = Object.fromEntries(response.body.data!.map((item) => [item.name, item]));
    expect(Object.keys(byName)).toEqual(expect.arrayContaining(["Literacy", "Mathematics", "Indonesian", "English", "Behavior", "SEL", "Attendance", "Universal Support", "Other"]));
    expect(byName["Mathematics"]!.rules.map((rule) => rule.subject?.key)).toEqual(expect.arrayContaining(["mathematics", "matematika"]));
    expect(byName["Behavior"]!.rules.map((rule) => rule.role).sort()).toEqual(["HOMEROOM", "SUPPORTING_HOMEROOM"]);
    expect(byName["Universal Support"]!.is_universal).toBe(true);
    expect(byName["Other"]!.rules).toEqual([]);
    expect(byName["Behavior"]!.created_by).toBeNull();
  });

  it("come with goals for each, measured by a number or by observation", async () => {
    const response = await call<Page<Goal>>("GET", `/api/mtss/goal-templates?focus_area_id=${seeded["mathematics"]}&size=100`, await signIn(world.teacherOne, READER));

    const accuracy = response.body.data!.items.find((item) => item.title === "Computation Accuracy")!;
    const solving = response.body.data!.items.find((item) => item.title === "Problem Solving")!;
    expect(accuracy).toMatchObject({ mode: "QUANTITATIVE", unit: "% correct", direction: "HIGHER_IS_BETTER" });
    expect(accuracy.criteria).toEqual(["TARGET_ONCE", "TARGET_TWICE_IN_ROW", "TARGET_THREE_IN_ROW", "TARGET_HELD_TWO_WEEKS"]);
    expect(solving).toMatchObject({ mode: "QUALITATIVE", unit: null, direction: null });
    expect(solving.criteria).toEqual(["CONSISTENT_TWICE_IN_ROW", "CONSISTENT_THREE_IN_ROW"]);
  });
});

describe("keeping the focus areas", () => {
  const create = (cookie: string, body: unknown = area()) => call<Area>("POST", "/api/mtss/focus-areas", cookie, body);

  it("is for a manager, who writes the rules by subject, job position and role", async () => {
    const created = await create(await signIn(world.coordinator, MANAGER), area({ rules: [{ subject_key: `  ${SUBJECT.toUpperCase()} `, job_position: ` ${JOB.toUpperCase()} ` }, { role: "HOMEROOM" }] }));
    const refused = await create(await signIn(world.teacherOne, WRITER), area({ name: `${TEST_RUN_ID} Other` }));

    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ name: `${TEST_RUN_ID} Bahasa`, is_universal: false, is_active: true, version: 1 });
    expect(created.body.data!.created_by!.person_id).toBe(world.coordinator.sub);
    expect(created.body.data!.rules).toEqual(expect.arrayContaining([{ subject: { key: SUBJECT, name: `${TEST_RUN_ID} Bahasa` }, job_position: JOB.toLowerCase(), role: null }, { subject: null, job_position: null, role: "HOMEROOM" }]));
    expect(refused.status).toBe(403);
  });

  it("shows a job position as Central writes it once a teacher has it", async () => {
    await assign("a", world.teacherOne, TeacherRole.SUBJECT_TEACHER, SUBJECT, JOB);
    const created = await create(await signIn(world.coordinator, MANAGER));

    expect(created.body.data!.rules[0]!.job_position).toBe(JOB);
  });

  it("refuses a rule with no condition, a rule listed twice, a name taken, and an unknown field", async () => {
    const manager = await signIn(world.coordinator, MANAGER);

    expect((await create(manager, area({ rules: [{}] }))).status).toBe(400);
    expect((await create(manager, area({ rules: [{ role: "HOMEROOM" }, { role: "HOMEROOM" }] }))).status).toBe(400);
    expect((await create(manager, area({ rules: [{ role: "TEACHER" }] }))).status).toBe(400);
    expect((await create(manager, area({ name: "" }))).status).toBe(400);
    expect((await create(manager, { ...area(), extra: 1 })).status).toBe(400);
    expect((await create(manager)).status).toBe(201);
    expect((await create(manager, area({ name: `${TEST_RUN_ID} BAHASA` }))).status).toBe(409);
  });

  it("replaces the rules with the version that was read, and refuses an old one", async () => {
    const manager = await signIn(world.coordinator, MANAGER);
    const made = (await create(manager)).body.data!;

    const changed = await call<Area>("PUT", `/api/mtss/focus-areas/${made.id}`, manager, { ...area({ rules: [{ role: "HOMEROOM" }] }), expected_version: made.version });
    const stale = await call("PUT", `/api/mtss/focus-areas/${made.id}`, manager, { ...area(), expected_version: made.version });

    expect(changed.body.data).toMatchObject({ version: 2, rules: [{ subject: null, job_position: null, role: "HOMEROOM" }] });
    expect(stale.status).toBe(409);
    expect((await call("PUT", `/api/mtss/focus-areas/00000000-0000-4000-8000-000000000000`, manager, { ...area(), expected_version: 1 })).status).toBe(404);
  });

  it("retires an area, which only a manager still sees, and brings it back", async () => {
    const manager = await signIn(world.coordinator, MANAGER);
    const made = (await create(manager)).body.data!;

    const retired = await call<Area>("PUT", `/api/mtss/focus-areas/${made.id}/active`, manager, { is_active: false, expected_version: made.version });
    const asReader = await call<Area[]>("GET", "/api/mtss/focus-areas", await signIn(world.teacherOne, READER));
    const retiredAsReader = await call("GET", "/api/mtss/focus-areas?is_active=false", await signIn(world.teacherOne, READER));
    const retiredAsManager = await call<Area[]>("GET", "/api/mtss/focus-areas?is_active=all", manager);

    expect(retired.body.data).toMatchObject({ is_active: false, version: 2 });
    expect(asReader.body.data!.some((item) => item.id === made.id)).toBe(false);
    expect(retiredAsReader.status).toBe(403);
    expect(retiredAsManager.body.data!.some((item) => item.id === made.id)).toBe(true);
  });

  it("offers the subjects, the job positions of the teachers and the roles for a rule, to a manager only", async () => {
    await assign("a", world.teacherOne, TeacherRole.SUBJECT_TEACHER, SUBJECT, JOB);
    const response = await call<{ subjects: { key: string }[]; job_positions: string[]; roles: string[] }>("GET", "/api/mtss/focus-areas/options", await signIn(world.coordinator, MANAGER));

    expect(response.body.data!.subjects.map((item) => item.key)).toContain(SUBJECT);
    expect(response.body.data!.job_positions).toContain(JOB);
    expect(response.body.data!.roles).toEqual(["HOMEROOM", "SUPPORTING_HOMEROOM", "SUBJECT_TEACHER"]);
    expect((await call("GET", "/api/mtss/focus-areas/options", await signIn(world.teacherOne, WRITER))).status).toBe(403);
  });

  it("is read by anyone with MTSS read and by nobody without it", async () => {
    expect((await call("GET", "/api/mtss/focus-areas", await signIn(world.noIep, [Permission.USE]))).status).toBe(403);
    expect((await call("GET", `/api/mtss/focus-areas/${seeded["behavior"]}`, await signIn(world.teacherOne, READER))).status).toBe(200);
    expect((await call("GET", "/api/mtss/focus-areas/nope", await signIn(world.teacherOne, READER))).status).toBe(400);
  });
});

describe("the focus areas a person may make an intervention for in a class", () => {
  const allowed = async (cookie: string, classLabel = "a") => {
    const response = await call<Area[]>("GET", `/api/mtss/focus-areas/allowed?class_id=${await classOf(classLabel)}`, cookie);
    return { status: response.status, names: (response.body.data ?? []).map((item) => item.name) };
  };
  const mine = (names: string[]) => names.filter((name) => name.startsWith(TEST_RUN_ID));

  it("follows the subject and the job position of the teacher in that class", async () => {
    const manager = await signIn(world.coordinator, MANAGER);
    await call("POST", "/api/mtss/focus-areas", manager, area());
    // Neither of these two supports a student, so only their assignments count.
    await assign("a", world.coordinator, TeacherRole.SUBJECT_TEACHER, SUBJECT, JOB);
    await assign("a", world.coordinatorTwo, TeacherRole.SUBJECT_TEACHER, SUBJECT, "Teacher English");

    const right = await allowed(await signIn(world.coordinator, WRITER));
    const wrongPosition = await allowed(await signIn(world.coordinatorTwo, WRITER));

    expect(mine(right.names)).toEqual([`${TEST_RUN_ID} Bahasa`]);
    expect(mine(wrongPosition.names)).toEqual([]);
  });

  it("gives a homeroom teacher the general areas and none of the subjects", async () => {
    await assign("a", world.coordinatorTwo, TeacherRole.HOMEROOM, null, "Homeroom Teacher");

    const response = await allowed(await signIn(world.coordinatorTwo, WRITER));

    expect(response.names).toEqual(expect.arrayContaining(["Behavior", "SEL", "Attendance", "Literacy", "Universal Support"]));
    expect(response.names).not.toContain("Mathematics");
    expect(response.names).not.toContain("Other");
  });

  it("gives a manager of the unit every active area, but not a retired one", async () => {
    const manager = await signIn(world.coordinator, MANAGER);
    const made = (await call<Area>("POST", "/api/mtss/focus-areas", manager, area())).body.data!;
    await call("PUT", `/api/mtss/focus-areas/${made.id}/active`, manager, { is_active: false, expected_version: made.version });

    const response = await allowed(manager);

    expect(response.names).toEqual(expect.arrayContaining(["Mathematics", "Other", "Behavior"]));
    expect(mine(response.names)).toEqual([]);
  });

  it("gives a special education teacher who supports a student of the class every active area", async () => {
    const response = await allowed(await signIn(world.teacherTwo, WRITER));

    expect(response.status).toBe(200);
    expect(response.names).toEqual(expect.arrayContaining(["Mathematics", "Indonesian", "Behavior"]));
  });

  it("gives someone who may only read nothing, and someone with no part in the class no entry", async () => {
    await assign("a", world.teacherOne, TeacherRole.HOMEROOM, null, "Homeroom Teacher");

    expect((await allowed(await signIn(world.teacherOne, READER))).names).toEqual([]);
    expect((await allowed(await signIn(world.noIep, WRITER))).status).toBe(403);
  });

  it("is not found for a class that does not exist, and refuses a bad id", async () => {
    const cookie = await signIn(world.coordinator, MANAGER);

    expect((await call("GET", "/api/mtss/focus-areas/allowed?class_id=00000000-0000-4000-8000-000000000000", cookie)).status).toBe(404);
    expect((await call("GET", "/api/mtss/focus-areas/allowed?class_id=nope", cookie)).status).toBe(400);
    expect((await call("GET", "/api/mtss/focus-areas/allowed", cookie)).status).toBe(400);
  });
});

describe("the goals a teacher picks from", () => {
  const create = (cookie: string, body: unknown) => call<Goal>("POST", "/api/mtss/goal-templates", cookie, body);

  it("are added by a manager, a number with its unit and direction or an observation with neither", async () => {
    const manager = await signIn(world.coordinator, MANAGER);
    const number = await create(manager, goal(seeded["literacy"]!));
    const level = await create(manager, goal(seeded["literacy"]!, { title: `${TEST_RUN_ID} Listening`, mode: "QUALITATIVE", unit: null, direction: null, criteria: ["CONSISTENT_THREE_IN_ROW"] }));
    const refused = await create(await signIn(world.teacherOne, WRITER), goal(seeded["literacy"]!, { title: `${TEST_RUN_ID} Other` }));

    expect(number.status).toBe(201);
    expect(number.body.data).toMatchObject({ focus_area: { name: "Literacy" }, mode: "QUANTITATIVE", unit: "words per minute", direction: "HIGHER_IS_BETTER", version: 1 });
    expect(level.body.data).toMatchObject({ mode: "QUALITATIVE", unit: null, direction: null });
    expect(refused.status).toBe(403);
  });

  it("refuse a goal whose measure and criteria do not fit its mode", async () => {
    const manager = await signIn(world.coordinator, MANAGER);
    const area = seeded["literacy"]!;
    const refused = async (over: Record<string, unknown>) => (await create(manager, goal(area, { title: `${TEST_RUN_ID} X${Math.random()}`, ...over }))).status;

    expect(await refused({ unit: null })).toBe(400);
    expect(await refused({ direction: null })).toBe(400);
    expect(await refused({ criteria: ["CONSISTENT_TWICE_IN_ROW"] })).toBe(400);
    expect(await refused({ mode: "QUALITATIVE", criteria: ["CONSISTENT_TWICE_IN_ROW"] })).toBe(400);
    expect(await refused({ mode: "QUALITATIVE", unit: null, direction: null, criteria: ["TARGET_ONCE"] })).toBe(400);
    expect(await refused({ criteria: [] })).toBe(400);
    expect(await refused({ criteria: ["TARGET_ONCE", "TARGET_ONCE"] })).toBe(400);
    expect(await refused({ tiers: [] })).toBe(400);
    expect(await refused({ mode: "OTHER" })).toBe(400);
    expect(await refused({ unknown: 1 })).toBe(400);
  });

  it("are unique by title within a focus area, and need a focus area that exists", async () => {
    const manager = await signIn(world.coordinator, MANAGER);

    expect((await create(manager, goal(seeded["literacy"]!))).status).toBe(201);
    expect((await create(manager, goal(seeded["literacy"]!, { title: `${TEST_RUN_ID} READING SPEED` }))).status).toBe(409);
    expect((await create(manager, goal(seeded["english"]!))).status).toBe(201);
    expect((await create(manager, goal("00000000-0000-4000-8000-000000000000"))).status).toBe(404);
  });

  it("are changed with the version that was read, and retired and brought back", async () => {
    const manager = await signIn(world.coordinator, MANAGER);
    const made = (await create(manager, goal(seeded["literacy"]!))).body.data!;

    const changed = await call<Goal>("PUT", `/api/mtss/goal-templates/${made.id}`, manager, { ...goal(seeded["literacy"]!, { tiers: ["TIER_1", "TIER_3"], unit: "wpm" }), expected_version: made.version });
    const stale = await call("PUT", `/api/mtss/goal-templates/${made.id}`, manager, { ...goal(seeded["literacy"]!), expected_version: made.version });
    const retired = await call<Goal>("PUT", `/api/mtss/goal-templates/${made.id}/active`, manager, { is_active: false, expected_version: 2 });
    const asReader = await call<Page<Goal>>("GET", `/api/mtss/goal-templates?focus_area_id=${seeded["literacy"]}&size=100`, await signIn(world.teacherOne, READER));
    const retiredAsReader = await call("GET", "/api/mtss/goal-templates?is_active=all", await signIn(world.teacherOne, READER));

    expect(changed.body.data).toMatchObject({ version: 2, tiers: ["TIER_1", "TIER_3"], unit: "wpm" });
    expect(stale.status).toBe(409);
    expect(retired.body.data).toMatchObject({ is_active: false, version: 3 });
    expect(asReader.body.data!.items.some((item) => item.id === made.id)).toBe(false);
    expect(retiredAsReader.status).toBe(403);
  });

  it("are listed by focus area and tier, and paged", async () => {
    const manager = await signIn(world.coordinator, MANAGER);
    await create(manager, goal(seeded["literacy"]!, { title: `${TEST_RUN_ID} One`, tiers: ["TIER_1"] }));
    await create(manager, goal(seeded["literacy"]!, { title: `${TEST_RUN_ID} Three`, tiers: ["TIER_3"] }));
    const titles = async (query: string) => (await call<Page<Goal>>("GET", `/api/mtss/goal-templates?focus_area_id=${seeded["literacy"]}&size=100${query}`, manager)).body.data!.items.map((item) => item.title);

    expect(await titles("&tier=TIER_1")).toContain(`${TEST_RUN_ID} One`);
    expect(await titles("&tier=TIER_1")).not.toContain(`${TEST_RUN_ID} Three`);
    expect(await titles("&tier=TIER_3")).toContain(`${TEST_RUN_ID} Three`);
    const first = await call<Page<Goal>>("GET", "/api/mtss/goal-templates?size=2", manager);
    expect(first.body.data!.items).toHaveLength(2);
    expect((await call("GET", "/api/mtss/goal-templates?size=101", manager)).status).toBe(400);
    expect((await call("GET", "/api/mtss/goal-templates?mode=QUALITATIVE", manager)).status).toBe(400);
  });
});

describe("the strategies for a focus area", () => {
  const strategy = (over: Record<string, unknown> = {}) => ({
    name: `${TEST_RUN_ID} Strategy ${Math.random()}`,
    overview: "Overview",
    how_it_works: "How",
    tiers: ["TIER_2"],
    focus_area_ids: [seeded["behavior"]],
    group_friendly: false,
    ...over,
  });
  const names = async (cookie: string, query: string) => (await call<Page<{ name: string }>>("GET", `/api/mtss/strategies?size=100${query}`, cookie)).body.data!.items.map((item) => item.name);

  it("include those of a universal area when asked, because they fit every area", async () => {
    const manager = await signIn(world.coordinator, MANAGER);
    const own = (await call<{ name: string }>("POST", "/api/mtss/strategies", manager, strategy({ name: `${TEST_RUN_ID} Own`, focus_area_ids: [seeded["mathematics"]] }))).body.data!;
    const universal = (await call<{ name: string }>("POST", "/api/mtss/strategies", manager, strategy({ name: `${TEST_RUN_ID} Everywhere`, focus_area_ids: [seeded["universal support"]] }))).body.data!;
    const other = (await call<{ name: string }>("POST", "/api/mtss/strategies", manager, strategy({ name: `${TEST_RUN_ID} Elsewhere`, focus_area_ids: [seeded["sel"]] }))).body.data!;

    const strict = await names(manager, `&search=${TEST_RUN_ID}&focus_area_id=${seeded["mathematics"]}`);
    const wide = await names(manager, `&search=${TEST_RUN_ID}&focus_area_id=${seeded["mathematics"]}&include_universal=true`);

    expect(strict).toEqual([own.name]);
    expect(wide.sort()).toEqual([own.name, universal.name].sort());
    expect(wide).not.toContain(other.name);
  });

  it("need focus areas that exist, listed once each", async () => {
    const manager = await signIn(world.coordinator, MANAGER);

    expect((await call("POST", "/api/mtss/strategies", manager, strategy({ focus_area_ids: ["00000000-0000-4000-8000-000000000000"] }))).status).toBe(404);
    expect((await call("POST", "/api/mtss/strategies", manager, strategy({ focus_area_ids: [seeded["behavior"], seeded["behavior"]] }))).status).toBe(400);
    expect((await call("POST", "/api/mtss/strategies", manager, strategy({ focus_area_ids: [] }))).status).toBe(400);
    expect((await call("POST", "/api/mtss/strategies", manager, strategy({ areas: ["BEHAVIOR"] }))).status).toBe(400);
  });
});
