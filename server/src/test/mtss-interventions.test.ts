import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { TeacherRole, WorkforceMemberType } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { Permission } from "../permissions";
import { addDays, todayIn } from "../utils/date";
import { centralId } from "./academic-fixtures";
import { deleteTestMtssData } from "./class-fixtures";
import { iepWorld, SECONDARY } from "./iep-world";
import { TEST_RUN_ID } from "./test-utils";

const world = iepWorld("mv");
const { call, signIn } = world;
const READER = [Permission.USE, Permission.MTSS_READ];
const WRITER = [...READER, Permission.MTSS_WRITE];
const MANAGER = [...READER, Permission.MTSS_MANAGE];

type Person = { person_id: string; name: string };
type Intervention = {
  id: string;
  student: { id: string; nis: string | null; full_name: string; gender: string; grade: { id: string; name: string } | null; se_teachers: Person[] };
  class: { id: string; name: string } | null;
  focus_area: { id: string; name: string };
  tier: string;
  status: string;
  owner: Person;
  goal: { template_id: string; title: string; mode: string; unit: string | null; direction: string | null };
  baseline: { value: number | null; signal: string | null };
  target_value: number | null;
  criterion: string;
  frequency: string;
  duration_weeks: number;
  started_on: string;
  review_on: string;
  strategies: { id: string; name: string; overview: string; duration_minutes: number | null; group_friendly: boolean }[];
  safety: { outcome: string; pathway_reference: string | null } | null;
  pause_reason: string | null;
  outcome: string | null;
  next_step: string | null;
  progress: { baseline: number | string | null; latest: number | string | null; target: number | null; unit: string | null; direction: string | null };
  check_ins_done: number;
  criterion_met: boolean;
  next_check_in_due: string | null;
  can_check_in: boolean;
  can_edit: boolean;
  can_end: boolean;
  version: number;
  resumed_on: string | null;
  history?: { action: string; at: string; by: Person; reason: string | null }[];
};
type CheckIn = { id: string; date: string; performed: boolean; value: number | null; signal: string | null; weekly_focus: string | null; author: Person; version: number; can_edit: boolean };
type Page<T> = { items: T[]; paging: { total: number } };

const SUBJECT = `${TEST_RUN_ID} bahasa`;
const JOB = "Teacher Bahasa Indonesia";
const TODAY = () => todayIn(SCHOOL_TIME_ZONE);
const CLEAR = { immediate_danger: false, safeguarding: false, self_harm_or_threat: false, medical_concern: false, developmental_need: false, formal_request: false };

// The area and the goals and strategies of this run: a Bahasa area open to the teachers of its subject with the job position.
const ids: { area: string; number: string; level: string; strategy: string; universal: string; behavior: string; behaviorGoal: string; behaviorStrategy: string; universalArea: string } = {} as never;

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

async function clear() {
  await prismaClient.teachingAssignment.deleteMany({ where: { class: { central_id: { startsWith: TEST_RUN_ID } } } });
  await deleteTestMtssData();
  await prismaClient.mtssGoalTemplate.deleteMany({ where: { title: { startsWith: TEST_RUN_ID } } });
  await prismaClient.mtssFocusArea.deleteMany({ where: { name: { startsWith: TEST_RUN_ID } } });
}

beforeAll(async () => {
  await world.setup();
  await prismaClient.subject.create({ data: { name_key: SUBJECT, name: `${TEST_RUN_ID} Bahasa`, synced_at: new Date() } });
});
afterAll(async () => {
  await clear();
  await world.teardown();
});

// Every test starts from the same catalog and the same teachers.
beforeEach(async () => {
  await clear();
  const manager = await signIn(world.coordinator, MANAGER);
  const seeded = Object.fromEntries((await prismaClient.mtssFocusArea.findMany({ select: { id: true, name_key: true } })).map((row) => [row.name_key, row.id]));
  const area = await call<{ id: string }>("POST", "/api/mtss/focus-areas", manager, { name: `${TEST_RUN_ID} Bahasa`, is_universal: false, rules: [{ subject_key: SUBJECT, job_position: JOB }] });
  ids.area = area.body.data!.id;
  ids.behavior = seeded["behavior"]!;
  ids.universalArea = seeded["universal support"]!;
  const goal = (over: Record<string, unknown>) => call<{ id: string }>("POST", "/api/mtss/goal-templates", manager, { focus_area_id: ids.area, tiers: ["TIER_1", "TIER_2", "TIER_3"], ...over });
  ids.number = (await goal({ title: `${TEST_RUN_ID} Reading Speed`, mode: "QUANTITATIVE", unit: "words per minute", direction: "HIGHER_IS_BETTER", criteria: ["TARGET_ONCE", "TARGET_THREE_IN_ROW"] })).body.data!.id;
  ids.level = (await goal({ title: `${TEST_RUN_ID} Listening`, mode: "QUALITATIVE", unit: null, direction: null, criteria: ["CONSISTENT_TWICE_IN_ROW"] })).body.data!.id;
  ids.behaviorGoal = (await prismaClient.mtssGoalTemplate.findFirstOrThrow({ where: { focus_area_id: ids.behavior, title: "On-Task Behavior" } })).id;
  const strategy = (name: string, areas: string[], tiers = ["TIER_1", "TIER_2", "TIER_3"]) =>
    call<{ id: string }>("POST", "/api/mtss/strategies", manager, { name: `${TEST_RUN_ID} ${name}`, overview: "o", how_it_works: "h", tiers, focus_area_ids: areas, group_friendly: false });
  ids.strategy = (await strategy("Read Aloud", [ids.area])).body.data!.id;
  ids.universal = (await strategy("Everywhere", [ids.universalArea])).body.data!.id;
  ids.behaviorStrategy = (await strategy("Check In", [ids.behavior])).body.data!.id;
  // The Bahasa teacher with the right job position, a teacher with the same subject and another job position, and a homeroom teacher.
  await assign("a", world.coordinatorTwo, TeacherRole.SUBJECT_TEACHER, SUBJECT, JOB);
  await assign("a", world.noIep, TeacherRole.HOMEROOM, null, "Homeroom Teacher");
});

const bahasa = () => signIn(world.coordinatorTwo, WRITER);
const homeroom = () => signIn(world.noIep, WRITER);

const tier2 = (student: string, over: Record<string, unknown> = {}) => ({
  student_id: world.id(student),
  focus_area_id: ids.area,
  tier: "TIER_2",
  goal_template_id: ids.number,
  baseline_value: 40,
  target_value: 60,
  criterion: "TARGET_THREE_IN_ROW",
  duration_weeks: 6,
  frequency: "WEEKLY",
  strategy_ids: [ids.strategy],
  safety: CLEAR,
  ...over,
});
const tier1 = (student: string, over: Record<string, unknown> = {}) => ({
  student_id: world.id(student),
  focus_area_id: ids.area,
  tier: "TIER_1",
  goal_template_id: ids.number,
  criterion: "TARGET_ONCE",
  duration_weeks: 4,
  frequency: "BIWEEKLY",
  strategy_ids: [],
  ...over,
});
const start = (cookie: string, body: unknown) => call<Intervention>("POST", "/api/mtss/interventions", cookie, body);
const get = async (cookie: string, id: string) => (await call<Intervention>("GET", `/api/mtss/interventions/${id}`, cookie)).body.data!;
const startedDaysAgo = async (id: string, days: number) => {
  const row = await prismaClient.mtssIntervention.findUniqueOrThrow({ where: { id }, select: { duration_weeks: true } });
  await prismaClient.mtssIntervention.update({ where: { id }, data: { started_on: new Date(`${addDays(TODAY(), -days)}T00:00:00.000Z`), review_on: new Date(`${addDays(TODAY(), -days + row.duration_weeks * 7)}T00:00:00.000Z`) } });
};
const checkIn = (cookie: string, id: string, body: Record<string, unknown>) => call<CheckIn>("POST", `/api/mtss/interventions/${id}/check-ins`, cookie, body);
const done = (daysAgo: number, value: number, over: Record<string, unknown> = {}) => ({ date: addDays(TODAY(), -daysAgo), performed: true, value, weekly_focus: "CONTINUE", ...over });

describe("starting an intervention", () => {
  it("is done by a teacher for the focus area their subject and job position open, and keeps what the goal measures", async () => {
    const response = await start(await bahasa(), tier2("cy"));

    expect(response.status).toBe(201);
    const made = response.body.data!;
    expect(made).toMatchObject({
      tier: "TIER_2",
      status: "ACTIVE",
      focus_area: { id: ids.area },
      goal: { title: `${TEST_RUN_ID} Reading Speed`, mode: "QUANTITATIVE", unit: "words per minute", direction: "HIGHER_IS_BETTER" },
      baseline: { value: 40, signal: null },
      target_value: 60,
      criterion: "TARGET_THREE_IN_ROW",
      frequency: "WEEKLY",
      duration_weeks: 6,
      started_on: TODAY(),
      review_on: addDays(TODAY(), 42),
      safety: { outcome: "CLEAR_FOR_MTSS", pathway_reference: null },
      check_ins_done: 0,
      criterion_met: false,
      next_check_in_due: addDays(TODAY(), 7),
      can_check_in: true,
      can_edit: true,
      can_end: true,
      version: 1,
    });
    expect(made.owner.person_id).toBe(world.coordinatorTwo.sub);
    expect(made.strategies.map((item) => item.id)).toEqual([ids.strategy]);
    expect(made.class?.name).toContain("Class a");
    expect(made.progress).toEqual({ baseline: 40, latest: null, target: 60, unit: "words per minute", direction: "HIGHER_IS_BETTER" });
  });

  it("is not for a focus area the person's assignments do not open", async () => {
    const wrongPosition = await assign("a", world.coordinator, TeacherRole.SUBJECT_TEACHER, SUBJECT, "Teacher English");
    expect(wrongPosition.id).toBeTruthy();

    expect((await start(await homeroom(), tier2("cy"))).status).toBe(403);
    expect((await start(await signIn(world.coordinator, WRITER), tier2("cy"))).status).toBe(403);
  });

  it("gives a homeroom teacher the general areas", async () => {
    const response = await start(await homeroom(), tier1("cy", { focus_area_id: ids.behavior, goal_template_id: ids.behaviorGoal, strategy_ids: [ids.behaviorStrategy] }));

    expect(response.status).toBe(201);
    expect(response.body.data!.focus_area.id).toBe(ids.behavior);
  });

  it("gives a manager any area, and a special education teacher any area for the students they support only", async () => {
    expect((await start(await signIn(world.coordinator, MANAGER), tier2("cy"))).status).toBe(201);
    expect((await start(await signIn(world.teacherOne, WRITER), tier2("ana"))).status).toBe(201);
    expect((await start(await signIn(world.teacherOne, WRITER), tier2("dee"))).status).toBe(403);
  });

  it("is not for someone who may only read, who has no part in the class, or for a student who does not exist", async () => {
    expect((await start(await signIn(world.coordinatorTwo, READER), tier2("cy"))).status).toBe(403);
    expect((await start(await signIn(world.teacherTwo, WRITER), tier2("cy"))).status).toBe(403);
    // A manager of another unit may work on any area, but the student is out of reach.
    expect((await start(await signIn(world.coordinatorSecondary, MANAGER, SECONDARY), tier2("cy"))).status).toBe(403);
    expect(await prismaClient.mtssIntervention.count({ where: { student_id: world.id("cy") } })).toBe(0);
    expect((await start(await bahasa(), tier2("cy", { student_id: "00000000-0000-4000-8000-000000000000" }))).status).toBe(404);
    expect((await start(await bahasa(), { ...tier2("cy"), extra: 1 })).status).toBe(400);
  });

  it("allows one intervention for a student and focus area while it runs or is paused, and another for another area", async () => {
    const cookie = await bahasa();
    const first = (await start(cookie, tier2("cy"))).body.data!;

    expect((await start(cookie, tier2("cy"))).status).toBe(409);
    await call("PUT", `/api/mtss/interventions/${first.id}/pause`, cookie, { reason: "SCHOOL_BREAK", expected_version: 1 });
    expect((await start(cookie, tier2("cy"))).status).toBe(409);
    expect((await start(cookie, tier2("ana"))).status).toBe(201);
    expect((await start(await homeroom(), tier1("cy", { focus_area_id: ids.behavior, goal_template_id: ids.behaviorGoal, strategy_ids: [ids.behaviorStrategy] }))).status).toBe(201);
  });

  it("lets a new one start once the last has ended", async () => {
    const cookie = await bahasa();
    const first = (await start(cookie, tier2("cy"))).body.data!;
    await call("POST", `/api/mtss/interventions/${first.id}/end`, cookie, { outcome: "NO_LONGER_NEEDED", next_step: "CLOSE", expected_version: 1 });

    expect((await start(cookie, tier2("cy"))).status).toBe(201);
  });

  it("is held to one at a time by the database too", async () => {
    const made = (await start(await bahasa(), tier2("cy"))).body.data!;
    const row = await prismaClient.mtssIntervention.findUniqueOrThrow({ where: { id: made.id } });
    const { id: _id, created_at: _created, updated_at: _updated, ...copy } = row;

    await expect((async () => prismaClient.mtssIntervention.create({ data: copy }))()).rejects.toThrow();
    expect(await prismaClient.mtssIntervention.count({ where: { student_id: world.id("cy"), focus_area_id: ids.area } })).toBe(1);
  });
});

describe("what a tier asks of an intervention", () => {
  const refused = async (body: unknown) => (await start(await bahasa(), body)).status;

  it("allows the durations and frequencies of its tier only", async () => {
    expect(await refused(tier2("cy", { duration_weeks: 4 }))).toBe(400);
    expect(await refused(tier2("cy", { frequency: "BIWEEKLY" }))).toBe(400);
    expect(await refused(tier2("cy", { frequency: "DAILY" }))).toBe(400);
    expect(await refused(tier1("cy", { duration_weeks: 8 }))).toBe(400);
    expect(await refused(tier2("cy", { tier: "TIER_3", duration_weeks: 8, frequency: "DAILY" }))).toBe(400);
    expect(await refused(tier2("cy", { tier: "TIER_3", duration_weeks: 4, frequency: "DAILY" }))).toBe(201);
  });

  it("lets a custom schedule last a few weeks and start on an earlier day, within limits", async () => {
    const cookie = await bahasa();
    const made = await start(cookie, tier2("cy", { custom_schedule: true, duration_weeks: 1, started_on: addDays(TODAY(), -10) }));

    expect(made.status).toBe(201);
    expect(made.body.data).toMatchObject({ duration_weeks: 1, started_on: addDays(TODAY(), -10), review_on: addDays(TODAY(), -3) });
  });

  it("starts today and lasts as the tier allows unless the schedule is custom", async () => {
    const cookie = await bahasa();
    const made = await start(cookie, tier2("cy", { custom_schedule: true, duration_weeks: 3 }));

    expect(made.body.data).toMatchObject({ duration_weeks: 3, started_on: TODAY(), review_on: addDays(TODAY(), 21) });
  });

  it("refuses a custom schedule past 12 weeks, a start in the future or more than 30 days back, and a start date without a custom schedule", async () => {
    expect(await refused(tier2("cy", { custom_schedule: true, duration_weeks: 13 }))).toBe(400);
    expect(await refused(tier2("cy", { custom_schedule: true, started_on: addDays(TODAY(), 1) }))).toBe(400);
    expect(await refused(tier2("cy", { custom_schedule: true, started_on: addDays(TODAY(), -31) }))).toBe(400);
    expect(await refused(tier2("cy", { started_on: addDays(TODAY(), -3) }))).toBe(400);
    expect(await refused(tier2("cy", { custom_schedule: true, started_on: addDays(TODAY(), -30), duration_weeks: 12 }))).toBe(201);
  });

  it("still holds the frequencies of the tier for a custom schedule", async () => {
    expect(await refused(tier2("cy", { custom_schedule: true, duration_weeks: 2, frequency: "DAILY" }))).toBe(400);
  });

  it("asks a baseline and a target of Tier 2 and 3, both or neither of Tier 1, and a target better than the baseline", async () => {
    expect(await refused(tier2("cy", { baseline_value: null, target_value: null }))).toBe(400);
    expect(await refused(tier2("cy", { target_value: null }))).toBe(400);
    expect(await refused(tier2("cy", { target_value: 40 }))).toBe(400);
    expect(await refused(tier2("cy", { target_value: 30 }))).toBe(400);
    expect(await refused(tier1("cy", { baseline_value: 40 }))).toBe(400);
    expect(await refused(tier1("cy", { baseline_value: 40, target_value: 60 }))).toBe(201);
  });

  it("counts a lower value as better when the goal says so", async () => {
    const manager = await signIn(world.coordinator, MANAGER);
    const lower = (await call<{ id: string }>("POST", "/api/mtss/goal-templates", manager, {
      focus_area_id: ids.area,
      tiers: ["TIER_2"],
      title: `${TEST_RUN_ID} Incidents`,
      mode: "QUANTITATIVE",
      unit: "incidents per week",
      direction: "LOWER_IS_BETTER",
      criteria: ["TARGET_ONCE"],
    })).body.data!.id;

    expect(await refused(tier2("cy", { goal_template_id: lower, criterion: "TARGET_ONCE", baseline_value: 8, target_value: 3 }))).toBe(201);
    expect(await refused(tier2("ana", { goal_template_id: lower, criterion: "TARGET_ONCE", baseline_value: 8, target_value: 12 }))).toBe(400);
  });

  it("takes a baseline level for an observation goal and refuses numbers for it", async () => {
    const level = (over: Record<string, unknown>) => tier2("cy", { goal_template_id: ids.level, criterion: "CONSISTENT_TWICE_IN_ROW", baseline_value: null, target_value: null, baseline_signal: "EMERGING", ...over });

    expect(await refused(level({ baseline_signal: null }))).toBe(400);
    expect(await refused(level({ baseline_value: 3 }))).toBe(400);
    expect(await refused(level({ target_value: 3 }))).toBe(400);
    expect(await refused(tier2("cy", { baseline_signal: "EMERGING" }))).toBe(400);
    expect((await start(await bahasa(), level({}))).body.data).toMatchObject({ goal: { mode: "QUALITATIVE", unit: null }, baseline: { value: null, signal: "EMERGING" }, progress: { baseline: "EMERGING", latest: null, target: null } });
  });

  it("asks strategies that fit the tier and the focus area, from none to three, with Tier 2 and 3 needing one", async () => {
    const manager = await signIn(world.coordinator, MANAGER);
    const other = (await call<{ id: string }>("POST", "/api/mtss/strategies", manager, { name: `${TEST_RUN_ID} Elsewhere`, overview: "o", how_it_works: "h", tiers: ["TIER_2"], focus_area_ids: [ids.behavior], group_friendly: false })).body.data!.id;
    const onlyTierOne = (await call<{ id: string }>("POST", "/api/mtss/strategies", manager, { name: `${TEST_RUN_ID} Light`, overview: "o", how_it_works: "h", tiers: ["TIER_1"], focus_area_ids: [ids.area], group_friendly: false })).body.data!.id;
    const retired = (await call<{ id: string; version: number }>("POST", "/api/mtss/strategies", manager, { name: `${TEST_RUN_ID} Old`, overview: "o", how_it_works: "h", tiers: ["TIER_2"], focus_area_ids: [ids.area], group_friendly: false })).body.data!;
    await call("PUT", `/api/mtss/strategies/${retired.id}/active`, manager, { is_active: false, expected_version: retired.version });

    expect(await refused(tier2("cy", { strategy_ids: [] }))).toBe(400);
    expect(await refused(tier2("cy", { strategy_ids: [other] }))).toBe(400);
    expect(await refused(tier2("cy", { strategy_ids: [onlyTierOne] }))).toBe(400);
    expect(await refused(tier2("cy", { strategy_ids: [retired.id] }))).toBe(400);
    expect(await refused(tier2("cy", { strategy_ids: [ids.strategy, ids.universal, onlyTierOne, other] }))).toBe(400);
    expect(await refused(tier2("cy", { strategy_ids: [ids.strategy, ids.strategy] }))).toBe(400);
    expect(await refused(tier2("cy", { strategy_ids: [ids.strategy, ids.universal] }))).toBe(201);
    expect(await refused(tier1("ana", { strategy_ids: [onlyTierOne] }))).toBe(201);
  });

  it("asks the goal to be of the focus area, in use, for the tier, with a criterion it offers", async () => {
    const manager = await signIn(world.coordinator, MANAGER);
    const retired = (await call<{ id: string; version: number }>("POST", "/api/mtss/goal-templates", manager, { focus_area_id: ids.area, tiers: ["TIER_2"], title: `${TEST_RUN_ID} Gone`, mode: "QUANTITATIVE", unit: "x", direction: "HIGHER_IS_BETTER", criteria: ["TARGET_ONCE"] })).body.data!;
    await call("PUT", `/api/mtss/goal-templates/${retired.id}/active`, manager, { is_active: false, expected_version: retired.version });
    const tierOne = (await call<{ id: string }>("POST", "/api/mtss/goal-templates", manager, { focus_area_id: ids.area, tiers: ["TIER_1"], title: `${TEST_RUN_ID} Light`, mode: "QUANTITATIVE", unit: "x", direction: "HIGHER_IS_BETTER", criteria: ["TARGET_ONCE"] })).body.data!.id;

    expect(await refused(tier2("cy", { goal_template_id: ids.behaviorGoal }))).toBe(400);
    expect(await refused(tier2("cy", { goal_template_id: retired.id, criterion: "TARGET_ONCE" }))).toBe(409);
    expect(await refused(tier2("cy", { goal_template_id: tierOne, criterion: "TARGET_ONCE" }))).toBe(400);
    expect(await refused(tier2("cy", { criterion: "TARGET_TWICE_IN_ROW" }))).toBe(400);
    expect(await refused(tier2("cy", { criterion: "CONSISTENT_TWICE_IN_ROW" }))).toBe(400);
    expect(await refused(tier2("cy", { goal_template_id: "00000000-0000-4000-8000-000000000000" }))).toBe(404);
  });

  it("asks a safety screen of Tier 2 and 3 and stops one that needs a formal pathway first, keeping nothing", async () => {
    const before = await prismaClient.mtssIntervention.count({ where: { student_id: world.id("cy") } });

    expect(await refused(tier2("cy", { safety: null }))).toBe(400);
    expect(await refused(tier2("cy", { safety: { ...CLEAR, immediate_danger: true } }))).toBe(422);
    expect(await refused(tier2("cy", { safety: { ...CLEAR, medical_concern: true } }))).toBe(422);
    expect(await refused(tier2("cy", { safety: { ...CLEAR, pathway_reference: "SE-1" } }))).toBe(400);
    expect(await refused(tier1("cy", { safety: CLEAR }))).toBe(400);
    expect(await prismaClient.mtssIntervention.count({ where: { student_id: world.id("cy") } })).toBe(before);
    const parallel = await start(await bahasa(), tier2("cy", { safety: { ...CLEAR, developmental_need: true, pathway_reference: "SE-2026-14" } }));
    expect(parallel.body.data!.safety).toEqual(expect.objectContaining({ outcome: "PARALLEL_FORMAL_PATHWAY", pathway_reference: "SE-2026-14" }));
  });

  it("refuses a focus area that is retired", async () => {
    const manager = await signIn(world.coordinator, MANAGER);
    await call("PUT", `/api/mtss/focus-areas/${ids.area}/active`, manager, { is_active: false, expected_version: 1 });

    expect((await start(await bahasa(), tier2("cy"))).status).toBe(409);
  });
});

describe("seeing the interventions", () => {
  it("lists them for a class, filtered and paged, with what each person may do", async () => {
    const cookie = await bahasa();
    const one = (await start(cookie, tier2("cy"))).body.data!;
    await start(cookie, tier1("ana"));
    await start(await homeroom(), tier1("cy", { focus_area_id: ids.behavior, goal_template_id: ids.behaviorGoal, strategy_ids: [ids.behaviorStrategy] }));
    const klass = await classOf("a");
    const list = (who: string, query = "") => call<Page<Intervention>>("GET", `/api/mtss/interventions?class_id=${klass}${query}`, who);

    const all = await list(cookie);
    expect(all.body.data!.items.map((item) => [item.student.full_name, item.tier]).sort()).toEqual([["Ana", "TIER_1"], ["Cy", "TIER_1"], ["Cy", "TIER_2"]]);
    expect((await list(cookie, `&focus_area_id=${ids.behavior}`)).body.data!.items).toHaveLength(1);
    expect((await list(cookie, "&tier=TIER_2")).body.data!.items.map((item) => item.id)).toEqual([one.id]);
    expect((await list(cookie, `&student_id=${world.id("ana")}`)).body.data!.items).toHaveLength(1);
    expect((await list(cookie, "&status=PAUSED")).body.data!.items).toHaveLength(0);
    expect((await list(cookie, "&size=2")).body.data!.items).toHaveLength(2);
    expect((await list(cookie, "&size=101")).status).toBe(400);
    expect((await list(cookie, "&extra=1")).status).toBe(400);
    const mine = all.body.data!.items.find((item) => item.id === one.id)!;
    expect(mine).toMatchObject({ can_check_in: true, can_edit: true });
    const asHomeroom = (await list(await homeroom())).body.data!.items.find((item) => item.id === one.id)!;
    expect(asHomeroom).toMatchObject({ can_check_in: false, can_edit: false, can_end: false });
  });

  it("is seen by the teachers of the class and by a manager of the unit, and by nobody else", async () => {
    const made = (await start(await bahasa(), tier2("cy"))).body.data!;

    expect((await call("GET", `/api/mtss/interventions/${made.id}`, await homeroom())).status).toBe(200);
    expect((await call("GET", `/api/mtss/interventions/${made.id}`, await signIn(world.coordinator, MANAGER))).status).toBe(200);
    expect((await call("GET", `/api/mtss/interventions/${made.id}`, await signIn(world.coordinatorSecondary, MANAGER, SECONDARY))).status).toBe(403);
    expect((await call("GET", `/api/mtss/interventions/${made.id}`, await signIn(world.teacherTwo, READER))).status).toBe(403);
    expect((await call("GET", `/api/mtss/interventions/00000000-0000-4000-8000-000000000000`, await bahasa())).status).toBe(404);
    expect((await call("GET", `/api/mtss/interventions/nope`, await bahasa())).status).toBe(400);
  });

  it("says which areas a person may start in a class and which areas each student already has", async () => {
    const cookie = await bahasa();
    await start(cookie, tier2("cy"));
    const response = await call<{ areas: { id: string }[]; students: { student_id: string; active_area_ids: string[] }[] }>("GET", `/api/mtss/interventions/options?class_id=${await classOf("a")}`, cookie);

    expect(response.status).toBe(200);
    expect(response.body.data!.areas.map((item) => item.id)).toContain(ids.area);
    expect(response.body.data!.areas.map((item) => item.id)).not.toContain(ids.behavior);
    expect(Object.fromEntries(response.body.data!.students.map((item) => [item.student_id, item.active_area_ids]))[world.id("cy")]).toEqual([ids.area]);
    expect((await call("GET", "/api/mtss/interventions/options", cookie)).status).toBe(400);
  });
});

describe("changing an intervention", () => {
  const body = (over: Record<string, unknown> = {}) => ({ target_value: 70, criterion: "TARGET_ONCE", frequency: "TWICE_WEEKLY", strategy_ids: [ids.strategy, ids.universal], expected_version: 1, ...over });
  const put = (cookie: string, id: string, over: Record<string, unknown> = {}) => call<Intervention>("PUT", `/api/mtss/interventions/${id}`, cookie, body(over));

  it("is done by its owner or a manager with the version that was read, and stale ones are refused", async () => {
    const made = (await start(await bahasa(), tier2("cy"))).body.data!;

    const changed = await put(await bahasa(), made.id);
    expect(changed.body.data).toMatchObject({ target_value: 70, criterion: "TARGET_ONCE", frequency: "TWICE_WEEKLY", version: 2 });
    expect(changed.body.data!.strategies).toHaveLength(2);
    expect((await put(await bahasa(), made.id)).status).toBe(409);
    expect((await put(await signIn(world.coordinator, MANAGER), made.id, { expected_version: 2, target_value: 75 })).body.data!.target_value).toBe(75);
  });

  it("is not for another teacher, and keeps the rules of the tier", async () => {
    const made = (await start(await bahasa(), tier2("cy"))).body.data!;
    const cookie = await bahasa();

    expect((await put(await homeroom(), made.id)).status).toBe(403);
    expect((await put(cookie, made.id, { target_value: 30 })).status).toBe(400);
    expect((await put(cookie, made.id, { target_value: null })).status).toBe(400);
    expect((await put(cookie, made.id, { criterion: "CONSISTENT_TWICE_IN_ROW" })).status).toBe(400);
    expect((await put(cookie, made.id, { frequency: "BIWEEKLY" })).status).toBe(400);
    expect((await put(cookie, made.id, { strategy_ids: [] })).status).toBe(400);
    expect((await put(cookie, made.id, { duration_weeks: 8 })).status).toBe(400);
  });

  it("pauses, resumes and ends with a reason or a result, and not once it has ended", async () => {
    const cookie = await bahasa();
    const made = (await start(cookie, tier2("cy"))).body.data!;

    const paused = await call<Intervention>("PUT", `/api/mtss/interventions/${made.id}/pause`, cookie, { reason: "SCHOOL_BREAK", expected_version: 1 });
    expect(paused.body.data).toMatchObject({ status: "PAUSED", pause_reason: "SCHOOL_BREAK", next_check_in_due: null, can_check_in: false, version: 2 });
    expect((await call("PUT", `/api/mtss/interventions/${made.id}/pause`, cookie, { reason: "SCHOOL_BREAK", expected_version: 2 })).status).toBe(409);
    expect((await call("PUT", `/api/mtss/interventions/${made.id}/pause`, cookie, { reason: "BORED", expected_version: 2 })).status).toBe(400);
    const resumed = await call<Intervention>("PUT", `/api/mtss/interventions/${made.id}/resume`, cookie, { expected_version: 2 });
    expect(resumed.body.data).toMatchObject({ status: "ACTIVE", pause_reason: null, version: 3 });
    expect((await call("PUT", `/api/mtss/interventions/${made.id}/resume`, cookie, { expected_version: 3 })).status).toBe(409);
    const ended = await call<Intervention>("POST", `/api/mtss/interventions/${made.id}/end`, cookie, { outcome: "PARTIAL_PROGRESS", next_step: "CONTINUE_SAME_SUPPORT", expected_version: 3 });
    expect(ended.body.data).toMatchObject({ status: "COMPLETED", outcome: "PARTIAL_PROGRESS", next_step: "CONTINUE_SAME_SUPPORT", can_edit: false, can_end: false, can_check_in: false, next_check_in_due: null });
    expect((await call("POST", `/api/mtss/interventions/${made.id}/end`, cookie, { outcome: "NO_PROGRESS", next_step: "FADE", expected_version: 4 })).status).toBe(409);
    expect((await put(cookie, made.id, { expected_version: 4 })).status).toBe(409);
    expect((await call("PUT", `/api/mtss/interventions/${made.id}/pause`, cookie, { reason: "OTHER", expected_version: 4 })).status).toBe(409);
  });

  it("is not paused, resumed or ended by someone who is not the owner or a manager, or with an old version", async () => {
    const made = (await start(await bahasa(), tier2("cy"))).body.data!;

    expect((await call("PUT", `/api/mtss/interventions/${made.id}/pause`, await homeroom(), { reason: "OTHER", expected_version: 1 })).status).toBe(403);
    expect((await call("POST", `/api/mtss/interventions/${made.id}/end`, await homeroom(), { outcome: "NO_PROGRESS", next_step: "FADE", expected_version: 1 })).status).toBe(403);
    expect((await call("PUT", `/api/mtss/interventions/${made.id}/pause`, await bahasa(), { reason: "OTHER", expected_version: 7 })).status).toBe(409);
    expect((await call("POST", `/api/mtss/interventions/${made.id}/end`, await signIn(world.coordinator, MANAGER), { outcome: "NO_LONGER_NEEDED", next_step: "CLOSE", expected_version: 1 })).status).toBe(200);
  });

  it("calls the goal met only after the check-ins the tier asks for", async () => {
    const cookie = await bahasa();
    const made = (await start(cookie, tier2("cy"))).body.data!;
    await startedDaysAgo(made.id, 10);
    const end = () => call<Intervention>("POST", `/api/mtss/interventions/${made.id}/end`, cookie, { outcome: "GOAL_MET", next_step: "FADE", expected_version: 1 });

    expect((await end()).status).toBe(409);
    await checkIn(cookie, made.id, done(6, 45));
    await checkIn(cookie, made.id, done(3, 50));
    await checkIn(cookie, made.id, { date: addDays(TODAY(), -2), performed: false, skip_reason: "STUDENT_ABSENT" });
    expect((await end()).status).toBe(409);
    await checkIn(cookie, made.id, done(1, 55));
    expect((await end()).body.data).toMatchObject({ status: "COMPLETED", outcome: "GOAL_MET" });
  });

  it("is handed to another teacher by a manager only, and to someone who may write and work on it", async () => {
    const made = (await start(await bahasa(), tier2("cy"))).body.data!;
    await assign("a", world.teacherOne, TeacherRole.SUBJECT_TEACHER, SUBJECT, JOB);
    const to = (who: string, person: string, version = 1) => call<Intervention>("PUT", `/api/mtss/interventions/${made.id}/owner`, who, { owner_person_id: person, expected_version: version });
    // Someone who may only read is no candidate: their user is made, with read access only, by one request.
    await call("GET", "/api/mtss/focus-areas", await signIn(world.teacherTwo, READER));
    await call("GET", "/api/mtss/focus-areas", await signIn(world.noIep, WRITER));
    await signIn(world.teacherOne, WRITER);
    await call("GET", "/api/mtss/focus-areas", await signIn(world.teacherOne, WRITER));

    expect((await to(await bahasa(), world.teacherOne.sub)).status).toBe(403);
    const manager = await signIn(world.coordinator, MANAGER);
    expect((await to(manager, "nobody-here")).status).toBe(400);
    expect((await to(manager, world.teacherTwo.sub)).status).toBe(400);
    expect((await to(manager, world.noIep.sub)).status).toBe(400);
    const moved = await to(manager, world.teacherOne.sub);
    expect(moved.body.data!.owner.person_id).toBe(world.teacherOne.sub);
    expect((await get(await signIn(world.teacherOne, WRITER), made.id)).can_edit).toBe(true);
    expect((await get(await bahasa(), made.id)).can_edit).toBe(false);
  });
});

describe("recording check-ins", () => {
  async function running(over: Record<string, unknown> = {}, days = 10) {
    const cookie = await bahasa();
    const made = (await start(cookie, tier2("cy", over))).body.data!;
    await startedDaysAgo(made.id, days);
    return { cookie, made };
  }

  it("records a number for a number goal with the focus for next, and tells the progress and when the next is due", async () => {
    const { cookie, made } = await running();

    const first = await checkIn(cookie, made.id, done(6, 45, { note: "Read two pages" }));
    await checkIn(cookie, made.id, done(1, 52));

    expect(first.status).toBe(201);
    expect(first.body.data).toMatchObject({ date: addDays(TODAY(), -6), performed: true, value: 45, signal: null, weekly_focus: "CONTINUE", can_edit: true, version: 1 });
    expect(first.body.data!.author.person_id).toBe(world.coordinatorTwo.sub);
    const after = await get(cookie, made.id);
    expect(after).toMatchObject({ check_ins_done: 2, next_check_in_due: addDays(TODAY(), 6), progress: { baseline: 40, latest: 52, target: 60 }, criterion_met: false });
  });

  it("works out when the criterion is met from the check-ins, skipped ones leaving a run as it was", async () => {
    const { cookie, made } = await running();
    await checkIn(cookie, made.id, done(6, 61));
    await checkIn(cookie, made.id, { date: addDays(TODAY(), -5), performed: false, skip_reason: "SCHOOL_HOLIDAY" });
    await checkIn(cookie, made.id, done(4, 62));
    expect((await get(cookie, made.id)).criterion_met).toBe(false);

    await checkIn(cookie, made.id, done(2, 65));

    expect((await get(cookie, made.id)).criterion_met).toBe(true);
  });

  it("records a level for an observation goal and refuses a number for it", async () => {
    const cookie = await bahasa();
    const made = (await start(cookie, tier2("cy", { goal_template_id: ids.level, criterion: "CONSISTENT_TWICE_IN_ROW", baseline_value: null, target_value: null, baseline_signal: "EMERGING" }))).body.data!;
    await startedDaysAgo(made.id, 10);

    expect((await checkIn(cookie, made.id, done(5, 3))).status).toBe(400);
    expect((await checkIn(cookie, made.id, { date: addDays(TODAY(), -5), performed: true, signal: "DEVELOPING", weekly_focus: "TRY_SOMETHING_NEW" })).status).toBe(201);
    await checkIn(cookie, made.id, { date: addDays(TODAY(), -3), performed: true, signal: "CONSISTENT", weekly_focus: "CONTINUE" });
    await checkIn(cookie, made.id, { date: addDays(TODAY(), -1), performed: true, signal: "CONSISTENT", weekly_focus: "CONTINUE" });
    expect(await get(cookie, made.id)).toMatchObject({ criterion_met: true, progress: { baseline: "EMERGING", latest: "CONSISTENT" } });
  });

  it("refuses what does not fit: a number and a level together, none, a skip without a reason, a reason for one that was done", async () => {
    const { cookie, made } = await running();
    const bad = async (body: Record<string, unknown>) => (await checkIn(cookie, made.id, { date: addDays(TODAY(), -1), ...body })).status;

    expect(await bad({ performed: true, weekly_focus: "CONTINUE" })).toBe(400);
    expect(await bad({ performed: true, value: 50, signal: "CONSISTENT", weekly_focus: "CONTINUE" })).toBe(400);
    expect(await bad({ performed: true, signal: "CONSISTENT", weekly_focus: "CONTINUE" })).toBe(400);
    expect(await bad({ performed: true, value: 50 })).toBe(400);
    expect(await bad({ performed: true, value: 50, weekly_focus: "CONTINUE", skip_reason: "STUDENT_ABSENT" })).toBe(400);
    expect(await bad({ performed: false })).toBe(400);
    expect(await bad({ performed: false, skip_reason: "STUDENT_ABSENT", value: 3 })).toBe(400);
    expect(await bad({ performed: false, skip_reason: "STUDENT_ABSENT", weekly_focus: "CONTINUE" })).toBe(400);
    expect(await bad({ performed: false, skip_reason: "BORED" })).toBe(400);
    expect(await bad({ performed: true, value: -1, weekly_focus: "CONTINUE" })).toBe(400);
    expect(await bad({ performed: true, value: 50, weekly_focus: "CONTINUE", note: "x".repeat(501) })).toBe(400);
    expect(await bad({ performed: true, value: 50, weekly_focus: "CONTINUE", extra: 1 })).toBe(400);
  });

  it("is for a day since the start, not in the future and not more than a week back, once a day", async () => {
    const { cookie, made } = await running({}, 10);
    const on = (days: number) => checkIn(cookie, made.id, done(days, 50));

    expect((await on(-1)).status).toBe(400);
    expect((await on(8)).status).toBe(400);
    expect((await on(7)).status).toBe(201);
    expect((await on(7)).status).toBe(409);
    expect((await on(0)).status).toBe(201);
    const fresh = (await start(cookie, tier2("ana"))).body.data!;
    expect((await checkIn(cookie, fresh.id, done(1, 50))).status).toBe(400);
  });

  it("is for the owner, a teacher whose assignment opens the area, a supporting teacher and a manager, and only while it runs", async () => {
    const { cookie, made } = await running();
    const as = async (who: string) => (await checkIn(who, made.id, done(Math.floor(Math.random() * 6) + 1, 50))).status;

    expect(await as(await homeroom())).toBe(403);
    expect(await as(await signIn(world.teacherTwo, WRITER))).toBe(403);
    expect(await as(await signIn(world.coordinator, MANAGER))).toBe(201);
    await call("PUT", `/api/mtss/interventions/${made.id}/pause`, cookie, { reason: "OTHER", expected_version: 1 });
    expect((await checkIn(cookie, made.id, done(8 - 7, 50))).status).toBe(409);
    expect((await checkIn(await signIn(world.coordinatorTwo, READER), made.id, done(2, 50))).status).toBe(403);
  });

  it("lets a supporting teacher record check-ins for the student they support", async () => {
    const owner = await signIn(world.teacherOne, WRITER);
    const made = (await start(owner, tier2("ana"))).body.data!;
    await startedDaysAgo(made.id, 5);
    await assign("a", world.coordinatorTwo, TeacherRole.SUBJECT_TEACHER, SUBJECT, JOB);

    expect((await checkIn(await bahasa(), made.id, done(2, 50))).status).toBe(201);
    expect((await get(await bahasa(), made.id)).can_check_in).toBe(true);
  });

  it("is listed with who wrote it and what its author may still change", async () => {
    const { cookie, made } = await running();
    await checkIn(cookie, made.id, done(6, 45));
    await checkIn(await signIn(world.coordinator, MANAGER), made.id, done(2, 50));

    const list = await call<CheckIn[]>("GET", `/api/mtss/interventions/${made.id}/check-ins`, cookie);

    expect(list.body.data!.map((item) => [item.date, item.value, item.can_edit])).toEqual([[addDays(TODAY(), -2), 50, false], [addDays(TODAY(), -6), 45, true]]);
    expect((await call("GET", `/api/mtss/interventions/${made.id}/check-ins`, await signIn(world.teacherTwo, READER))).status).toBe(403);
  });

  it("is changed by its author with the version that was read, within a week and while the intervention runs", async () => {
    const { cookie, made } = await running();
    const entry = (await checkIn(cookie, made.id, done(6, 45))).body.data!;
    const update = (who: string, over: Record<string, unknown> = {}) =>
      call<CheckIn>("PUT", `/api/mtss/check-ins/${entry.id}`, who, { performed: true, value: 47, signal: null, skip_reason: null, note: null, weekly_focus: "TRY_SOMETHING_NEW", expected_version: 1, ...over });

    expect((await update(await signIn(world.coordinator, MANAGER))).status).toBe(403);
    expect((await update(cookie, { value: null })).status).toBe(400);
    const changed = await update(cookie);
    expect(changed.body.data).toMatchObject({ value: 47, weekly_focus: "TRY_SOMETHING_NEW", version: 2 });
    expect((await update(cookie)).status).toBe(409);
    await prismaClient.mtssCheckIn.update({ where: { id: entry.id }, data: { date: new Date(`${addDays(TODAY(), -9)}T00:00:00.000Z`) } });
    expect((await update(cookie, { expected_version: 2 })).status).toBe(409);
    expect((await call("PUT", `/api/mtss/check-ins/00000000-0000-4000-8000-000000000000`, cookie, { performed: false, skip_reason: "STUDENT_ABSENT", expected_version: 1 })).status).toBe(404);
  });

  it("is not changed after the intervention has ended", async () => {
    const { cookie, made } = await running();
    const entry = (await checkIn(cookie, made.id, done(6, 45))).body.data!;
    await call("POST", `/api/mtss/interventions/${made.id}/end`, cookie, { outcome: "NO_LONGER_NEEDED", next_step: "CLOSE", expected_version: 1 });

    const response = await call("PUT", `/api/mtss/check-ins/${entry.id}`, cookie, { performed: true, value: 47, weekly_focus: "CONTINUE", expected_version: 1 });

    expect(response.status).toBe(409);
  });
});

describe("the record of an intervention", () => {
  it("logs who started, changed, paused, resumed and ended it, and recorded check-ins", async () => {
    const cookie = await bahasa();
    const made = (await start(cookie, tier2("cy"))).body.data!;
    await startedDaysAgo(made.id, 3);
    await checkIn(cookie, made.id, done(1, 45));
    await call("PUT", `/api/mtss/interventions/${made.id}`, cookie, { target_value: 70, criterion: "TARGET_ONCE", frequency: "WEEKLY", strategy_ids: [ids.strategy], expected_version: 1 });
    await call("PUT", `/api/mtss/interventions/${made.id}/pause`, cookie, { reason: "SCHOOL_BREAK", expected_version: 2 });
    await call("PUT", `/api/mtss/interventions/${made.id}/resume`, cookie, { expected_version: 3 });
    await call("POST", `/api/mtss/interventions/${made.id}/end`, cookie, { outcome: "NO_LONGER_NEEDED", next_step: "CLOSE", expected_version: 4 });

    const changes = await prismaClient.mtssChange.findMany({ where: { intervention_id: made.id }, orderBy: { created_at: "asc" }, select: { action: true, reason: true } });

    expect(changes.map((change) => change.action)).toEqual(["INTERVENTION_STARTED", "CHECK_IN_RECORDED", "INTERVENTION_EDITED", "INTERVENTION_PAUSED", "INTERVENTION_RESUMED", "INTERVENTION_ENDED"]);
    expect(changes[3]!.reason).toBe("SCHOOL_BREAK");
    expect(changes[5]!.reason).toBe("NO_LONGER_NEEDED");
  });
});

describe("what the detail tells about an intervention", () => {
  const act = (cookie: string, id: string, path: string, body: unknown, method = "PUT") => call<Intervention>(method, `/api/mtss/interventions/${id}/${path}`, cookie, body);

  it("gives the student with the grade, the gender and who supports them, and each strategy with what a teacher reads to choose it", async () => {
    const made = (await start(await bahasa(), tier2("cy"))).body.data!;
    const detail = await get(await bahasa(), made.id);

    expect(detail.student).toMatchObject({ id: world.id("cy"), full_name: expect.any(String), gender: expect.any(String) });
    expect(detail.student.se_teachers).toEqual([]);
    expect(Object.keys(detail.student).sort()).toEqual(["full_name", "gender", "grade", "id", "nis", "se_teachers"]);
    expect(detail.strategies).toEqual([{ id: ids.strategy, name: `${TEST_RUN_ID} Read Aloud`, overview: "o", duration_minutes: null, group_friendly: false }]);
  });

  it("names the special education teachers who support the student", async () => {
    const made = (await start(await bahasa(), tier2("ana"))).body.data!;
    const detail = await get(await bahasa(), made.id);

    expect(detail.student.se_teachers.map((teacher) => teacher.person_id)).toEqual([world.teacherOne.sub]);
  });

  it("lists what was done to it, newest first, with who did it and the reason or result", async () => {
    const cookie = await bahasa();
    const made = (await start(cookie, tier2("cy"))).body.data!;
    const manager = await signIn(world.coordinator, MANAGER);
    await assign("a", world.teacherOne, TeacherRole.SUBJECT_TEACHER, SUBJECT, JOB);
    await call("GET", "/api/mtss/focus-areas", await signIn(world.teacherOne, WRITER));
    expect((await act(cookie, made.id, "pause", { reason: "SCHOOL_BREAK", expected_version: 1 })).status).toBe(200);
    expect((await act(cookie, made.id, "resume", { expected_version: 2 })).status).toBe(200);
    expect((await act(manager, made.id, "owner", { owner_person_id: world.teacherOne.sub, expected_version: 3 })).status).toBe(200);
    await startedDaysAgo(made.id, 10);
    const history = (await get(manager, made.id)).history!;

    expect(history.map((change) => change.action)).toEqual(["INTERVENTION_OWNER_CHANGED", "INTERVENTION_RESUMED", "INTERVENTION_PAUSED", "INTERVENTION_STARTED"]);
    expect(history.map((change) => change.reason)).toEqual([expect.any(String), null, "SCHOOL_BREAK", null]);
    expect(history[0]!.reason).not.toBe(world.teacherOne.sub);
    expect(history[0]!.by.person_id).toBe(world.coordinator.sub);
    expect(history[3]!.by.person_id).toBe(world.coordinatorTwo.sub);
    expect(history.map((change) => change.at)).toEqual([...history.map((change) => change.at)].sort().reverse());
  });

  it("records the end with its outcome, the change of the plan and the check-ins", async () => {
    const cookie = await bahasa();
    const made = (await start(cookie, tier1("cy"))).body.data!;
    await startedDaysAgo(made.id, 10);
    await checkIn(cookie, made.id, done(1, 55));
    expect((await call<Intervention>("PUT", `/api/mtss/interventions/${made.id}`, cookie, { target_value: null, criterion: "TARGET_ONCE", frequency: "WEEKLY", strategy_ids: [], expected_version: 1 })).status).toBe(200);
    expect((await act(cookie, made.id, "end", { outcome: "PARTIAL_PROGRESS", next_step: "FADE", expected_version: 2 }, "POST")).status).toBe(200);

    const history = (await get(cookie, made.id)).history!;
    expect(history.map((change) => [change.action, change.reason])).toEqual([["INTERVENTION_ENDED", "PARTIAL_PROGRESS"], ["INTERVENTION_EDITED", null], ["CHECK_IN_RECORDED", null], ["INTERVENTION_STARTED", null]]);
  });

  it("gives the history of one intervention, not of the rows of a list", async () => {
    const cookie = await bahasa();
    await start(cookie, tier2("cy"));
    const list = await call<Page<Intervention>>("GET", `/api/mtss/interventions?class_id=${await classOf("a")}`, cookie);

    expect(list.body.data!.items.length).toBeGreaterThan(0);
    expect(list.body.data!.items.every((item) => item.history === undefined)).toBe(true);
  });
});

describe("what a pause does to the plan", () => {
  const pausedFor = async (id: string, days: number) => prismaClient.mtssIntervention.update({ where: { id }, data: { paused_at: new Date(Date.now() - days * 86_400_000) } });
  const pause = (cookie: string, id: string, version: number) => call<Intervention>("PUT", `/api/mtss/interventions/${id}/pause`, cookie, { reason: "SCHOOL_BREAK", expected_version: version });
  const resume = (cookie: string, id: string, version: number) => call<Intervention>("PUT", `/api/mtss/interventions/${id}/resume`, cookie, { expected_version: version });

  it("gives the days of the pause back: the review moves by them, and the next check-in counts from the day it was resumed", async () => {
    const cookie = await bahasa();
    const made = (await start(cookie, tier2("cy"))).body.data!;
    await startedDaysAgo(made.id, 20);
    expect((await get(cookie, made.id)).next_check_in_due).toBe(addDays(TODAY(), -13));
    const review = (await get(cookie, made.id)).review_on;
    await pause(cookie, made.id, 1);
    await pausedFor(made.id, 15);

    const resumed = (await resume(cookie, made.id, 2)).body.data!;

    expect(resumed.review_on).toBe(addDays(review, 15));
    expect(resumed.resumed_on).toBe(TODAY());
    expect(resumed.next_check_in_due).toBe(addDays(TODAY(), 7));
    expect(resumed.status).toBe("ACTIVE");
  });

  it("counts the next check-in from the last one when it was written after the resume", async () => {
    const cookie = await bahasa();
    const made = (await start(cookie, tier2("cy"))).body.data!;
    await startedDaysAgo(made.id, 10);
    await pause(cookie, made.id, 1);
    await pausedFor(made.id, 3);
    await resume(cookie, made.id, 2);
    await checkIn(cookie, made.id, done(0, 50));

    expect((await get(cookie, made.id)).next_check_in_due).toBe(addDays(TODAY(), 7));
  });

  it("gives back every pause, one after the other, and a pause that began today gives back no days", async () => {
    const cookie = await bahasa();
    const made = (await start(cookie, tier2("cy"))).body.data!;
    const review = (await get(cookie, made.id)).review_on;
    await pause(cookie, made.id, 1);
    expect((await resume(cookie, made.id, 2)).body.data!.review_on).toBe(review);
    await pause(cookie, made.id, 3);
    await pausedFor(made.id, 4);
    expect((await resume(cookie, made.id, 4)).body.data!.review_on).toBe(addDays(review, 4));
    await pause(cookie, made.id, 5);
    await pausedFor(made.id, 2);

    expect((await resume(cookie, made.id, 6)).body.data!.review_on).toBe(addDays(review, 6));
  });

  it("keeps the plan of an intervention that was never paused", async () => {
    const cookie = await bahasa();
    const made = (await start(cookie, tier2("cy"))).body.data!;

    expect(made.resumed_on).toBeNull();
    expect(made.next_check_in_due).toBe(addDays(TODAY(), 7));
  });
});
