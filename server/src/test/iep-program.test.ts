import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { IEP_PROGRAM_REQUIRED_SECTIONS, IepAdaptation, IepProgramCommand, IepProgramErrorMessage, IepProgramSection } from "../constants/iep-program";
import { LIMITS } from "../constants/limits";
import { Permission } from "../permissions";
import { prismaClient } from "../lib/prisma";
import type { IepProgramListResponse, IepProgramResponse, IepCatalogItemResponse } from "../model/iep-program-model";
import { emptySections } from "../model/iep-program-model";
import type { IepDesignResponse } from "../model/iep-model";
import { IepProgramService } from "../service/iep-program-service";
import { formatIsoDate, parseIsoDate } from "../utils/date";
import { ageOn, teamOf } from "../utils/iep-program-profile";
import { MANAGER, SECONDARY, WEEK_NOTES, WIDE, WRITER, approveProgram, iepWorld, monday } from "./iep-world";

const world = iepWorld("pg", { programs: false });
const { call, signIn } = world;

beforeAll(() => world.setup());
afterAll(async () => {
  await prismaClient.iepCatalogItem.deleteMany({ where: { label: { startsWith: "Test " } } });
  await world.teardown();
});
beforeEach(() => world.reset());

const semesterId = async () => (await prismaClient.semester.findFirstOrThrow({ orderBy: { position: "asc" } })).id;
const programsPath = (student: string) => `/api/iep/students/${world.id(student)}/programs`;
const section = (id: string, key: IepProgramSection, cookie: string, version: number, data: unknown) => call<IepProgramResponse>("PUT", `/api/iep/programs/${id}/sections/${key}`, cookie, { expected_version: version, data });
const done = (id: string, cookie: string, version: number, key: IepProgramSection) =>
  call<IepProgramResponse>("POST", `/api/iep/programs/${id}/commands`, cookie, { expected_version: version, command: IepProgramCommand.MARK_DONE, section: key });
const reopenSection = (id: string, cookie: string, version: number, key: IepProgramSection) =>
  call<IepProgramResponse>("POST", `/api/iep/programs/${id}/commands`, cookie, { expected_version: version, command: IepProgramCommand.REOPEN_SECTION, section: key });
const command = (id: string, cookie: string, version: number, name: IepProgramCommand, reason?: string) => call<IepProgramResponse>("POST", `/api/iep/programs/${id}/commands`, cookie, { expected_version: version, command: name, ...(reason ? { reason } : {}) });

const goals = (over: Record<string, unknown> = {}) => ({
  goals: [{ statement: "Reads a text alone", short_goals: [{ statement: "Reads a page alone", strategies: [{ title: "Read aloud", description: "Reads aloud with the teacher" }] }, { statement: "Reads two pages alone", strategies: [] }] }, { statement: "Follows steps", short_goals: [{ statement: "Follows two steps", strategies: [] }] }],
  learning: [],
  ...over,
});

async function started() {
  const teacher = await signIn(world.teacherOne, WRITER);
  const created = await call<IepProgramResponse>("POST", programsPath("ana"), teacher, { semester_id: await semesterId() });
  return { teacher, id: created.body.data!.id, program: created.body.data! };
}

describe("starting the IEP of a semester", () => {
  it("is for the SE teacher of the student, once for a semester, and starts with every section empty and in draft", async () => {
    const teacher = await signIn(world.teacherOne, WRITER);
    const body = { semester_id: await semesterId() };

    const created = await call<IepProgramResponse>("POST", programsPath("ana"), teacher, body);

    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ status: "DRAFT", version: 1, can_write: true, can_manage: false, can_record_consent: false });
    expect(created.body.data!.content).toMatchObject({ [IepProgramSection.GOALS]: { goals: [], learning: [] }, [IepProgramSection.CONSENT]: { decision: null } });
    expect((await call("POST", programsPath("ana"), teacher, body)).status).toBe(409);
    expect((await call("POST", programsPath("dee"), teacher, body)).status).toBe(403);
    expect((await call("POST", programsPath("ana"), await signIn(world.coordinator, MANAGER), body)).status).toBe(403);
    expect((await call("POST", programsPath("ana"), teacher, { semester_id: "5d2c0000-0000-4000-8000-000000000001" })).status).toBe(404);
  });

  it("is for the semester that is running or the next one, not for one that ended or comes later", async () => {
    const teacher = await signIn(world.teacherOne, WRITER);
    const [first, second] = await prismaClient.semester.findMany({ orderBy: { start_date: "asc" } });
    const start = (id: string) => call("POST", programsPath("ana"), teacher, { semester_id: id });
    const move = (id: string, from: string, to: string) => prismaClient.semester.update({ where: { id }, data: { start_date: parseIsoDate(from), end_date: parseIsoDate(to) } });
    const later = await prismaClient.semester.create({ data: { academic_year_id: second!.academic_year_id, name: "Semester 3", position: 3, start_date: parseIsoDate("2027-07-01"), end_date: parseIsoDate("2027-07-31"), central_id: crypto.randomUUID(), synced_at: new Date() } });
    try {
      expect((await start(later.id)).body.errors).toBe(IepProgramErrorMessage.SEMESTER_CLOSED);
      const startable = async () => (await call<IepProgramListResponse>("GET", programsPath("ana"), teacher)).body.data!.startable.map((semester) => semester.id);
      expect(await startable()).toEqual([first!.id, second!.id]);
      expect((await start(second!.id)).status).toBe(201);
      expect(await startable()).toEqual([first!.id]);
      await move(first!.id, "2026-07-01", "2026-10-31");
      expect((await start(first!.id)).body.errors).toBe(IepProgramErrorMessage.SEMESTER_CLOSED);
    } finally {
      await prismaClient.semester.delete({ where: { id: later.id } });
      await prismaClient.semester.update({ where: { id: first!.id }, data: { start_date: first!.start_date, end_date: first!.end_date } });
    }
  });

  it("tells for each semester whether it is approved, so a new semester does not close the weeks of the one before", async () => {
    const { teacher, id } = await started();
    const semesters = await prismaClient.semester.findMany({ orderBy: { start_date: "asc" } });
    const read = async (week: string) => (await call<IepDesignResponse>("GET", `/api/iep/students/${world.id("ana")}?week=${week}`, teacher)).body.data!;
    await approveProgram(id);
    await prismaClient.iepPlan.create({ data: { student_id: world.id("ana"), period_start: semesters[0]!.start_date, period_end: semesters[1]!.end_date, weeks: 50 } });

    // The first day of the next semester, whose Plan IEP is not there yet.
    const design = await read(formatIsoDate(semesters[1]!.start_date));

    expect(design.plan_iep_approved).toBe(false);
    expect(design.plan_iep_semesters).toContainEqual({ name: semesters[0]!.name, start_date: formatIsoDate(semesters[0]!.start_date), end_date: formatIsoDate(semesters[0]!.end_date), approved: true });
    expect(design.plan_iep_semesters.map((semester) => semester.approved)).toEqual([true, false]);
    expect(await IepProgramService.approvedFor(world.id("ana"), formatIsoDate(semesters[0]!.end_date))).toBe(true);
    expect(await IepProgramService.approvedFor(world.id("ana"), formatIsoDate(semesters[1]!.start_date))).toBe(false);
  });

  it("lists the IEPs of a student for whoever may read them, with whether the caller may start one", async () => {
    await started();

    const reader = await call<IepProgramListResponse>("GET", programsPath("ana"), await signIn(world.coordinator, MANAGER));
    const teacher = await call<IepProgramListResponse>("GET", programsPath("ana"), await signIn(world.teacherOne, WRITER));

    expect(reader.body.data!.items).toHaveLength(1);
    // The semester comes with its days, so a page can tell which one holds a week.
    expect(reader.body.data!.items[0]!.semester).toMatchObject({ start_date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), end_date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) });
    expect(reader.body.data).toMatchObject({ can_create: false });
    expect(teacher.body.data).toMatchObject({ can_create: true });
  });
});

describe("writing a section", () => {
  it("saves it with the version, raises the version, and gives every goal and short term goal an id and a number", async () => {
    const { teacher, id } = await started();

    const saved = await section(id, IepProgramSection.GOALS, teacher, 1, goals());

    expect(saved.status).toBe(200);
    expect(saved.body.data!.version).toBe(2);
    const read = saved.body.data!.content[IepProgramSection.GOALS].goals;
    expect(read.map((goal) => goal.number)).toEqual(["1", "2"]);
    expect(read[0]!.short_goals.map((short) => short.number)).toEqual(["1.1", "1.2"]);
    expect(read[0]!.id).toMatch(/^[0-9a-f-]{36}$/);
    // Writing it again keeps the ids that came back.
    const again = await section(id, IepProgramSection.GOALS, teacher, 2, { goals: read.map((goal) => ({ id: goal.id, statement: goal.statement, short_goals: goal.short_goals.map((short) => ({ id: short.id, statement: short.statement, strategies: short.strategies })) })), learning: [] });
    expect(again.body.data!.content[IepProgramSection.GOALS].goals[0]!.short_goals[0]!.id).toBe(read[0]!.short_goals[0]!.id);
  });

  it("has no area in a long term goal: one sent is refused, and one stored before is not read and is gone once the goals are saved", async () => {
    const { teacher, id } = await started();
    expect((await section(id, IepProgramSection.GOALS, teacher, 1, goals({ goals: [{ area: "Area Membaca", statement: "Reads", short_goals: [] }] }))).status).toBe(400);
    const before = { id: crypto.randomUUID(), area: "Area Lama", statement: "Reads", short_goals: [] };
    await prismaClient.iepProgram.update({ where: { id }, data: { content: { ...emptySections(), [IepProgramSection.GOALS]: { goals: [before], learning: [] } } } });

    const read = await call<IepProgramResponse>("GET", `/api/iep/programs/${id}`, teacher);
    expect(read.body.data!.content[IepProgramSection.GOALS].goals).toEqual([{ id: before.id, number: "1", statement: "Reads", short_goals: [] }]);

    const saved = await section(id, IepProgramSection.GOALS, teacher, 1, goals({ goals: [{ id: before.id, statement: "Reads", short_goals: [] }] }));
    expect(saved.status).toBe(200);
    expect(JSON.stringify((await prismaClient.iepProgram.findUniqueOrThrow({ where: { id } })).content)).not.toContain("Area Lama");
  });

  it("refuses an old version, a section that does not fit, and someone who does not write this student", async () => {
    const { teacher, id } = await started();
    await section(id, IepProgramSection.HOME, teacher, 1, { items: [{ title: "Focus", text: "Set one simple target" }] });

    expect((await section(id, IepProgramSection.HOME, teacher, 1, { items: [] })).status).toBe(409);
    expect((await section(id, IepProgramSection.HOME, teacher, 2, { items: [], extra: true })).status).toBe(400);
    for (const title of [undefined, "", "  "]) expect((await section(id, IepProgramSection.HOME, teacher, 2, { items: [{ title, text: "Rest" }] })).status).toBe(400);
    expect((await section(id, IepProgramSection.IDENTITY, teacher, 2, { need_basis: "SOMETHING", placement: null })).status).toBe(400);
    expect((await section(id, IepProgramSection.HOME, await signIn(world.teacherTwo, WRITER), 2, { items: [] })).status).toBe(403);
    expect((await section(id, IepProgramSection.HOME, await signIn(world.coordinator, MANAGER), 2, { items: [] })).status).toBe(403);
  });

  it("takes a subject only from Central, by its id, and keeps the name it had when chosen", async () => {
    const { teacher, id } = await started();
    const services = (subjects: unknown[]) => ({ subjects, non_academic: { duration: null, frequency: null, location: "", items: [] }, accommodations: { instructional: [], environment: [], assessment: [] } });
    const chosen = await prismaClient.subject.upsert({ where: { name_key: "test iep pick" }, create: { name_key: "test iep pick", name: "Test IEP Pick", synced_at: new Date() }, update: {} });
    const student = await prismaClient.student.findUniqueOrThrow({ where: { id: world.id("ana") }, select: { class_id: true } });
    const assignment = await prismaClient.teachingAssignment.create({ data: { class_id: student.class_id!, role: "SUBJECT_TEACHER", subject_id: chosen.id, member_type: "EMPLOYEE", member_central_id: "pg-iep-subject", member_person_id: "pg-iep-subject-person", member_email: "iep-subject@test.dev", member_name: "IEP Subject Teacher", synced_at: new Date() } });
    try {
      // A subject not held by the student's class is refused, and so is a name written by hand.
      expect((await section(id, IepProgramSection.SERVICES, teacher, 1, services([{ subject_id: "00000000-0000-4000-8000-000000000000", subject: "Nope", adaptation: null }]))).status).toBe(400);
      expect((await section(id, IepProgramSection.SERVICES, teacher, 1, services([{ subject_id: null, subject: "Written By Hand", adaptation: null }]))).status).toBe(400);
      // The name is the one Central has, whatever the client sends.
      const saved = await section(id, IepProgramSection.SERVICES, teacher, 1, services([{ subject_id: chosen.id, subject: "Other Name", adaptation: "OPTION" }]));
      expect(saved.status).toBe(200);
      expect(saved.body.data!.content.SERVICES.subjects).toEqual([{ subject_id: chosen.id, subject: "Test IEP Pick", adaptation: IepAdaptation.OPTION }]);
      // Central renames it: the IEP keeps the name it was chosen with.
      await prismaClient.subject.update({ where: { id: chosen.id }, data: { name: "Renamed In Central" } });
      const again = await section(id, IepProgramSection.SERVICES, teacher, 2, services([{ subject_id: chosen.id, subject: "Renamed In Central", adaptation: "MODIFICATION" }]));
      expect(again.body.data!.content.SERVICES.subjects).toEqual([{ subject_id: chosen.id, subject: "Test IEP Pick", adaptation: IepAdaptation.MODIFICATION }]);
    } finally {
      await prismaClient.teachingAssignment.delete({ where: { id: assignment.id } });
      await prismaClient.subject.deleteMany({ where: { name_key: "test iep pick" } });
    }
  });

  it("takes a choice only from the list of the school, or one that was already in the document", async () => {
    const { teacher, id } = await started();
    const placement = (label: string) => ({ need_basis: null, placement: label });

    expect((await section(id, IepProgramSection.IDENTITY, teacher, 1, placement("Kelas Reguler dengan bantuan guru pembimbing"))).status).toBe(200);
    expect((await section(id, IepProgramSection.IDENTITY, teacher, 2, placement("Kelas di bulan"))).status).toBe(400);
    const item = await prismaClient.iepCatalogItem.findFirstOrThrow({ where: { label: "Kelas Reguler dengan bantuan guru pembimbing" } });
    const coordinator = await signIn(world.coordinator, MANAGER);
    await call("PUT", `/api/iep/catalog/${item.id}/active`, coordinator, { is_active: false, expected_version: item.version });
    try {
      // Taken out of the list, it stays in the IEP that already chose it.
      expect((await section(id, IepProgramSection.IDENTITY, teacher, 2, placement("Kelas Reguler dengan bantuan guru pembimbing"))).status).toBe(200);
    } finally {
      const now = await prismaClient.iepCatalogItem.findUniqueOrThrow({ where: { id: item.id } });
      await call("PUT", `/api/iep/catalog/${item.id}/active`, coordinator, { is_active: true, expected_version: now.version });
    }
  });

  it("keeps strengths, needs, and impacts in three lists of their own areas, as the document does", async () => {
    const { teacher, id } = await started();
    const strength = { area: "Area Membaca", text: "Reads long texts alone" };
    const need = { area: "Area Regulasi Fokus & Interaksi Social", text: "Loses focus in busy groups" };
    const impact = { area: "Area Regulasi Fokus & Interaksi Social", text: "Needs prompts to follow steps" };

    for (const body of [
      { assessments: "", strengths: [{ ...strength, text: "" }], needs: [] },
      { assessments: "", strengths: [], needs: [{ ...need, text: "  " }] },
      { assessments: "", strengths: [], needs: [], impacts: [{ ...impact, text: "  " }] },
      { assessments: "", strengths: [], needs: [{ ...need, impact: impact.text }], impacts: [] },
      // The old shape with one row for each area is refused.
      { assessments: "", areas: [{ area: "Area Membaca", strengths: "a", needs: "b", impact: "c" }] },
    ]) {
      expect([body, (await section(id, IepProgramSection.PERFORMANCE, teacher, 1, body)).status]).toEqual([body, 400]);
    }
    const saved = await section(id, IepProgramSection.PERFORMANCE, teacher, 1, { assessments: "Observation", strengths: [strength], needs: [need], impacts: [impact] });
    expect(saved.status).toBe(200);
    const read = await call<IepProgramResponse>("GET", `/api/iep/programs/${id}`, teacher);
    expect(read.body.data!.content.PERFORMANCE).toEqual({ assessments: "Observation", strengths: [strength], needs: [need], impacts: [impact] });
    // An area may be both a strength and a need.
    expect((await section(id, IepProgramSection.PERFORMANCE, teacher, 2, { assessments: "", strengths: [strength], needs: [{ ...need, area: strength.area }], impacts: [impact] })).status).toBe(200);
  });

  it("takes the assessments as one line of at most 300 characters", async () => {
    const { teacher, id } = await started();
    const body = (assessments: string) => ({ assessments, strengths: [], needs: [], impacts: [] });
    const max = LIMITS.IEP_PROGRAM_LINE_MAX;

    expect((await section(id, IepProgramSection.PERFORMANCE, teacher, 1, body("a".repeat(max + 1)))).status).toBe(400);
    expect((await section(id, IepProgramSection.PERFORMANCE, teacher, 1, body("Observation\nPortfolio"))).status).toBe(400);
    expect((await section(id, IepProgramSection.PERFORMANCE, teacher, 1, body("a".repeat(max)))).status).toBe(200);
  });

  it("does not take the same area or subject twice", async () => {
    const { teacher, id } = await started();

    const twice = await section(id, IepProgramSection.PERFORMANCE, teacher, 1, { assessments: "", strengths: [{ area: "Area Membaca", text: "a" }, { area: "area membaca", text: "b" }], needs: [], impacts: [] });
    const needTwice = await section(id, IepProgramSection.PERFORMANCE, teacher, 1, { assessments: "", strengths: [], needs: [{ area: "Area Membaca", text: "a" }, { area: "Area Membaca", text: "c" }], impacts: [] });
    const impactTwice = await section(id, IepProgramSection.PERFORMANCE, teacher, 1, { assessments: "", strengths: [], needs: [], impacts: [{ area: "Area Membaca", text: "b" }, { area: "Area Membaca", text: "d" }] });

    expect([twice.status, needTwice.status, impactTwice.status]).toEqual([400, 400, 400]);
  });
});

describe("the way an IEP goes", () => {
  // The sections the coordinator needs, written into the stored content (their choices come from the list of the school, which these tests do not fill).
  const rest = {
    [IepProgramSection.PERFORMANCE]: { assessments: "Reading check", strengths: [], needs: [], impacts: [] },
    [IepProgramSection.SERVICES]: { subjects: [{ subject_id: null, subject: "Matematika", adaptation: null }], non_academic: { duration: null, frequency: null, location: "", items: [] }, accommodations: { instructional: [], environment: [], assessment: [] } },
    [IepProgramSection.SCHEDULE]: { services: [{ name: "One on one", days: [], modification: false, accommodation: false, duration: null, frequency: null, location: "", focus: "" }] },
    [IepProgramSection.MEASURES]: { methods: [], other: "Portfolio", communication: [] },
    [IepProgramSection.HOME]: { items: [{ title: "Focus", text: "Set one target" }] },
  };
  const store = async (id: string, keys: IepProgramSection[]) => {
    const row = await prismaClient.iepProgram.findUniqueOrThrow({ where: { id }, select: { content: true } });
    const content = row.content as Record<string, unknown>;
    for (const key of keys) content[key] = rest[key as keyof typeof rest];
    await prismaClient.iepProgram.update({ where: { id }, data: { content: content as never } });
  };
  const REST = Object.keys(rest) as IepProgramSection[];
  const fill = async (id: string, teacher: string, skip: IepProgramSection[] = []) => {
    await section(id, IepProgramSection.IDENTITY, teacher, 1, { need_basis: "IDENTIFIED", placement: null });
    const goalsSaved = await section(id, IepProgramSection.GOALS, teacher, 2, goals());
    await store(id, REST.filter((key) => !skip.includes(key)));
    return goalsSaved;
  };

  it("is not sent while a section a coordinator needs is empty, and names the sections still empty", async () => {
    for (const empty of REST) {
      const { teacher, id } = await started();
      const filled = await fill(id, teacher, [empty]);

      const refused = await command(id, teacher, filled.body.data!.version, IepProgramCommand.SUBMIT);

      expect([empty, refused.status, refused.body.errors]).toEqual([empty, 400, `${IepProgramErrorMessage.INCOMPLETE} ${empty}`]);
      await world.reset();
    }
  });

  it("is not sent while a long term goal has no short term goal", async () => {
    const { teacher, id } = await started();
    const filled = await fill(id, teacher);
    const withEmpty = await section(id, IepProgramSection.GOALS, teacher, filled.body.data!.version, goals({ goals: [{ statement: "Reads a text alone", short_goals: [] }] }));

    expect((await command(id, teacher, withEmpty.body.data!.version, IepProgramCommand.SUBMIT)).status).toBe(400);
  });

  it("is sent without the consent, which is recorded once it is sent", async () => {
    const { teacher, id } = await started();
    const filled = await fill(id, teacher);

    expect((await command(id, teacher, filled.body.data!.version, IepProgramCommand.SUBMIT)).status).toBe(200);
  });

  it("is sent by the SE teacher only when it holds a reason and a goal with a short term goal, then approved by the coordinator", async () => {
    const { teacher, id } = await started();
    const coordinator = await signIn(world.coordinator, MANAGER);
    expect((await command(id, teacher, 1, IepProgramCommand.SUBMIT)).status).toBe(400);
    const filled = await fill(id, teacher);

    const sent = await command(id, teacher, filled.body.data!.version, IepProgramCommand.SUBMIT);
    expect(sent.body.data).toMatchObject({ status: "IN_REVIEW", can_write: false });
    expect((await section(id, IepProgramSection.HOME, teacher, sent.body.data!.version, { items: [] })).status).toBe(409);
    expect((await command(id, teacher, sent.body.data!.version, IepProgramCommand.APPROVE)).status).toBe(403);

    const approved = await command(id, coordinator, sent.body.data!.version, IepProgramCommand.APPROVE);
    expect(approved.body.data).toMatchObject({ status: "APPROVED", can_manage: true });
    expect(approved.body.data!.approved_by).toBe(world.coordinator.email);
    expect(approved.body.data!.approved_at).not.toBeNull();
  });

  it("is reopened with a reason once approved", async () => {
    const { teacher, id } = await started();
    const coordinator = await signIn(world.coordinator, MANAGER);
    const filled = await fill(id, teacher);
    const sent = await command(id, teacher, filled.body.data!.version, IepProgramCommand.SUBMIT);

    const approved = await command(id, coordinator, sent.body.data!.version, IepProgramCommand.APPROVE);
    expect((await command(id, coordinator, approved.body.data!.version, IepProgramCommand.REOPEN)).status).toBe(400);
    const reopened = await command(id, coordinator, approved.body.data!.version, IepProgramCommand.REOPEN, "A goal changed");
    expect(reopened.body.data).toMatchObject({ status: "DRAFT", approved_at: null, approved_by: null });
    const changes = await prismaClient.iepProgramChange.findMany({ where: { program_id: id }, orderBy: { created_at: "asc" }, select: { action: true } });
    expect(changes.map((change) => change.action)).toContain("REOPENED");
  });

  it("is pulled back by the SE teacher until it is approved: the sections stay done, one is opened, and the last Done sends it again", async () => {
    const { teacher, id } = await started();
    const coordinator = await signIn(world.coordinator, MANAGER);
    const draft = (await fill(id, teacher)).body.data!;
    expect(draft.can_pull_back).toBe(false);
    expect((await command(id, teacher, draft.version, IepProgramCommand.PULL_BACK)).body.errors).toBe(IepProgramErrorMessage.NOT_IN_REVIEW);
    const sent = (await command(id, teacher, draft.version, IepProgramCommand.SUBMIT)).body.data!;
    expect(sent.can_pull_back).toBe(true);
    expect((await call<IepProgramResponse>("GET", `/api/iep/programs/${id}`, coordinator)).body.data!.can_pull_back).toBe(false);

    for (const other of [coordinator, await signIn(world.teacherTwo, WRITER)]) expect((await command(id, other, sent.version, IepProgramCommand.PULL_BACK)).status).toBe(403);
    expect((await command(id, teacher, sent.version - 1, IepProgramCommand.PULL_BACK)).status).toBe(409);
    const back = await command(id, teacher, sent.version, IepProgramCommand.PULL_BACK);
    expect(back.body.data).toMatchObject({ status: "DRAFT", can_write: true, can_pull_back: false, submitted_at: null, done_sections: IEP_PROGRAM_REQUIRED_SECTIONS });
    // The coordinator who had it open does not approve what was taken back.
    expect((await command(id, coordinator, sent.version, IepProgramCommand.APPROVE)).status).toBe(409);

    const opened = await reopenSection(id, teacher, back.body.data!.version, IepProgramSection.HOME);
    const written = await section(id, IepProgramSection.HOME, teacher, opened.body.data!.version, { items: [{ title: "Focus", text: "Two targets" }] });
    const again = await done(id, teacher, written.body.data!.version, IepProgramSection.HOME);
    expect(again.body.data).toMatchObject({ status: "IN_REVIEW", can_pull_back: true });
    // With nothing to change it is sent as it is.
    const twice = await command(id, teacher, again.body.data!.version, IepProgramCommand.PULL_BACK);
    const resent = await command(id, teacher, twice.body.data!.version, IepProgramCommand.SUBMIT);
    const approved = await command(id, coordinator, resent.body.data!.version, IepProgramCommand.APPROVE);
    expect(approved.body.data).toMatchObject({ status: "APPROVED", can_pull_back: false });
    expect((await command(id, teacher, approved.body.data!.version, IepProgramCommand.PULL_BACK)).body.errors).toBe(IepProgramErrorMessage.NOT_IN_REVIEW);
    const changes = await prismaClient.iepProgramChange.findMany({ where: { program_id: id, action: "PULLED_BACK" }, select: { reason: true } });
    expect(changes).toEqual([{ reason: null }, { reason: null }]);
  });

  it("is sent section by section: a done section is closed to writing, and the last one sends it to the coordinator", async () => {
    const { teacher, id } = await started();
    const coordinator = await signIn(world.coordinator, MANAGER);
    let version = (await fill(id, teacher)).body.data!.version;

    const first = await done(id, teacher, version, IepProgramSection.IDENTITY);
    expect(first.status).toBe(200);
    expect(first.body.data).toMatchObject({ status: "DRAFT", done_sections: [IepProgramSection.IDENTITY], required_sections: IEP_PROGRAM_REQUIRED_SECTIONS });
    version = first.body.data!.version;
    const written = await section(id, IepProgramSection.IDENTITY, teacher, version, { need_basis: "NOT_FORMAL", placement: null });
    expect([written.status, written.body.errors]).toEqual([409, IepProgramErrorMessage.SECTION_DONE]);
    expect((await done(id, teacher, version, IepProgramSection.IDENTITY)).body.errors).toBe(IepProgramErrorMessage.SECTION_DONE);
    expect((await done(id, teacher, version, IepProgramSection.TEAM)).body.errors).toBe(IepProgramErrorMessage.SECTION_NOT_REQUIRED);
    expect((await done(id, coordinator, version, IepProgramSection.HOME)).status).toBe(403);
    expect((await command(id, teacher, version, IepProgramCommand.MARK_DONE)).status).toBe(400);
    expect((await call("POST", `/api/iep/programs/${id}/commands`, teacher, { expected_version: version, command: IepProgramCommand.APPROVE, section: IepProgramSection.HOME })).status).toBe(400);

    const rest = IEP_PROGRAM_REQUIRED_SECTIONS.filter((key) => key !== IepProgramSection.IDENTITY);
    let last = first;
    for (const key of rest) {
      last = await done(id, teacher, version, key);
      expect([key, last.status]).toEqual([key, 200]);
      version = last.body.data!.version;
      if (key !== rest.at(-1)) expect(last.body.data!.status).toBe("DRAFT");
    }
    expect(last.body.data).toMatchObject({ status: "IN_REVIEW", can_write: false });
    expect(last.body.data!.submitted_at).not.toBeNull();
    const changes = await prismaClient.iepProgramChange.findMany({ where: { program_id: id }, orderBy: { created_at: "asc" }, select: { action: true } });
    expect(changes.filter((change) => change.action === "SECTION_DONE")).toHaveLength(IEP_PROGRAM_REQUIRED_SECTIONS.length);
    // The last Done and the sending are written in the same moment, so their order says nothing.
    expect(changes.slice(-2).map((change) => change.action).sort()).toEqual(["SECTION_DONE", "SUBMITTED"]);
  });

  it("is not marked done while empty, and a done section is opened again only while the IEP is a draft", async () => {
    const { teacher, id } = await started();
    const empty = await done(id, teacher, 1, IepProgramSection.IDENTITY);
    expect([empty.status, empty.body.errors]).toEqual([400, IepProgramErrorMessage.SECTION_NOT_FILLED]);
    const filled = await fill(id, teacher);
    const marked = await done(id, teacher, filled.body.data!.version, IepProgramSection.HOME);

    const opened = await reopenSection(id, teacher, marked.body.data!.version, IepProgramSection.HOME);

    expect(opened.body.data!.done_sections).toEqual([]);
    expect((await section(id, IepProgramSection.HOME, teacher, opened.body.data!.version, { items: [{ title: "Focus", text: "Read at home" }] })).status).toBe(200);
    expect((await reopenSection(id, teacher, opened.body.data!.version + 1, IepProgramSection.HOME)).body.errors).toBe(IepProgramErrorMessage.SECTION_NOT_DONE);
    const changes = await prismaClient.iepProgramChange.findMany({ where: { program_id: id }, select: { action: true, section: true } });
    expect(changes).toContainEqual({ action: "SECTION_REOPENED", section: IepProgramSection.HOME });
  });

  it("starts over section by section when the coordinator reopens it", async () => {
    const { teacher, id } = await started();
    const coordinator = await signIn(world.coordinator, MANAGER);
    let version = (await fill(id, teacher)).body.data!.version;
    for (const key of IEP_PROGRAM_REQUIRED_SECTIONS) version = (await done(id, teacher, version, key)).body.data!.version;

    const approved = await command(id, coordinator, version, IepProgramCommand.APPROVE);
    const reopened = await command(id, coordinator, approved.body.data!.version, IepProgramCommand.REOPEN, "A goal changed");
    expect(reopened.body.data).toMatchObject({ status: "DRAFT", done_sections: [] });
  });

  const inReview = async () => {
    const { teacher, id } = await started();
    const coordinator = await signIn(world.coordinator, MANAGER);
    const sent = await command(id, teacher, (await fill(id, teacher)).body.data!.version, IepProgramCommand.SUBMIT);
    return { teacher, coordinator, id, version: sent.body.data!.version };
  };
  const GOAL_POINT = { section: IepProgramSection.GOALS, text: "Goal 1.2 needs a baseline" };
  const HOME_POINT = { section: IepProgramSection.HOME, text: "Say how often" };
  const addNote = (id: string, cookie: string, body: unknown = GOAL_POINT) => call<IepProgramResponse>("POST", `/api/iep/programs/${id}/notes`, cookie, body);
  const editNote = (noteId: string, cookie: string, text: string) => call<IepProgramResponse>("PUT", `/api/iep/program-notes/${noteId}`, cookie, { text });
  const resolveNote = (noteId: string, cookie: string) => call<IepProgramResponse>("PUT", `/api/iep/program-notes/${noteId}/resolve`, cookie, {});
  const askNote = (noteId: string, cookie: string, text = "Which baseline?") => call<IepProgramResponse>("PUT", `/api/iep/program-notes/${noteId}/ask`, cookie, { text });
  const closeNote = (noteId: string, cookie: string) => call<IepProgramResponse>("PUT", `/api/iep/program-notes/${noteId}/close`, cookie, {});
  const withdrawNote = (noteId: string, cookie: string) => call<IepProgramResponse>("DELETE", `/api/iep/program-notes/${noteId}`, cookie);
  const read = async (id: string, cookie: string) => (await call<IepProgramResponse>("GET", `/api/iep/programs/${id}`, cookie)).body.data!;
  // Sent back for a point on the goals and one on the home.
  const revising = async () => {
    const world = await inReview();
    await addNote(world.id, world.coordinator);
    await addNote(world.id, world.coordinator, HOME_POINT);
    const back = (await command(world.id, world.coordinator, world.version, IepProgramCommand.REQUEST_REVISION)).body.data!;
    return { ...world, back, goal: back.notes[0]!.id, home: back.notes[1]!.id };
  };

  it("takes a point on a section from the coordinator only, only while the IEP is with them, and hides it from the SE teacher until it is sent", async () => {
    const { teacher, id: draft } = await started();
    const coordinator = await signIn(world.coordinator, MANAGER);
    expect((await addNote(draft, coordinator)).body.errors).toBe(IepProgramErrorMessage.NOT_IN_REVIEW);
    const sent = await command(draft, teacher, (await fill(draft, teacher)).body.data!.version, IepProgramCommand.SUBMIT);
    const version = sent.body.data!.version;

    const added = await addNote(draft, coordinator);

    expect(added.status).toBe(201);
    expect(added.body.data).toMatchObject({ version, notes: [{ ...GOAL_POINT, status: "OPEN", sent_at: null, round: null, question: null }] });
    expect((await addNote(draft, teacher)).status).toBe(403);
    expect((await call("POST", `/api/iep/programs/${draft}/notes`, "", GOAL_POINT)).status).toBe(401);
    expect((await addNote("5d2c0000-0000-4000-8000-000000000001", coordinator)).status).toBe(404);
    expect((await read(draft, teacher)).notes).toEqual([]);
    expect((await read(draft, coordinator)).notes).toHaveLength(1);
  });

  it("refuses a point with no words, too many, a section that is not revised, or a field that is not known", async () => {
    const { coordinator, id } = await inReview();
    const text = "Fine";
    for (const body of [{ section: IepProgramSection.GOALS }, { section: IepProgramSection.GOALS, text: "  " }, { section: IepProgramSection.GOALS, text: "x".repeat(LIMITS.IEP_NOTE_MAX + 1) }, { section: "NOPE", text }, { section: IepProgramSection.TEAM, text }, { section: IepProgramSection.CONSENT, text }, { text }, { section: IepProgramSection.GOALS, text, extra: 1 }]) {
      expect((await addNote(id, coordinator, body)).status).toBe(400);
    }
    expect((await addNote(id, coordinator, { section: IepProgramSection.GOALS, text: "x".repeat(LIMITS.IEP_NOTE_MAX) })).status).toBe(201);
  });

  it("is not approved while a point waits to be sent, and the coordinator changes or removes it until then", async () => {
    const { teacher, coordinator, id, version } = await inReview();
    expect((await command(id, coordinator, version, IepProgramCommand.REQUEST_REVISION)).body.errors).toBe(IepProgramErrorMessage.NO_POINTS);
    const point = (await addNote(id, coordinator)).body.data!.notes[0]!;

    const held = await command(id, coordinator, version, IepProgramCommand.APPROVE);
    expect([held.status, held.body.errors]).toEqual([409, IepProgramErrorMessage.POINTS_NOT_SENT]);
    expect((await editNote(point.id, coordinator, "Goal 1.2 needs a number")).body.data!.notes[0]!.text).toBe("Goal 1.2 needs a number");
    expect((await editNote(point.id, coordinator, " ")).status).toBe(400);
    expect((await editNote(point.id, teacher, "Mine")).status).toBe(403);
    expect((await withdrawNote(point.id, teacher)).status).toBe(403);
    expect((await resolveNote(point.id, teacher)).status).toBe(404);
    expect((await withdrawNote(point.id, coordinator)).body.data!.notes).toEqual([]);
    expect((await withdrawNote(point.id, coordinator)).status).toBe(404);
    expect((await command(id, coordinator, version, IepProgramCommand.APPROVE)).body.data).toMatchObject({ status: "APPROVED" });
  });

  it("opens only the sections of the points when the revision is requested, and is sent again by the last Done", async () => {
    const { teacher, coordinator, id, back, goal, home } = await revising();
    const asked = [IepProgramSection.GOALS, IepProgramSection.HOME];
    expect(back).toMatchObject({ status: "DRAFT", revision_requested: true, done_sections: IEP_PROGRAM_REQUIRED_SECTIONS.filter((key) => !asked.includes(key)) });
    const seen = await read(id, teacher);
    expect(seen.notes.map((note) => [note.section, note.status, note.round])).toEqual([[IepProgramSection.GOALS, "OPEN", 1], [IepProgramSection.HOME, "OPEN", 1]]);
    const list = await call<IepProgramListResponse>("GET", programsPath("ana"), teacher);
    expect(list.body.data!.items[0]).toMatchObject({ status: "DRAFT", revision_requested: true });

    let version = back.version;
    expect((await reopenSection(id, teacher, version, IepProgramSection.IDENTITY)).body.errors).toBe(IepProgramErrorMessage.SECTION_NOT_ASKED);
    expect((await done(id, teacher, version, IepProgramSection.GOALS)).body.errors).toBe(IepProgramErrorMessage.OPEN_NOTES);
    expect((await command(id, teacher, version, IepProgramCommand.SUBMIT)).body.errors).toBe(IepProgramErrorMessage.OPEN_NOTES);
    expect((await editNote(goal, coordinator, "Late")).body.errors).toBe(IepProgramErrorMessage.NOTE_SENT);
    expect((await withdrawNote(goal, coordinator)).body.errors).toBe(IepProgramErrorMessage.NOTE_SENT);
    expect((await resolveNote(goal, coordinator)).status).toBe(403);
    expect((await resolveNote(goal, await signIn(world.teacherTwo, WRITER))).status).toBe(403);

    expect((await resolveNote(goal, teacher)).body.data).toMatchObject({ version });
    expect((await resolveNote(goal, teacher)).body.errors).toBe(IepProgramErrorMessage.NOTE_ANSWERED);
    version = (await done(id, teacher, version, IepProgramSection.GOALS)).body.data!.version;
    // A section of the revision may be opened again.
    version = (await reopenSection(id, teacher, version, IepProgramSection.GOALS)).body.data!.version;
    version = (await done(id, teacher, version, IepProgramSection.GOALS)).body.data!.version;
    await resolveNote(home, teacher);
    const sent = await done(id, teacher, version, IepProgramSection.HOME);
    expect(sent.body.data).toMatchObject({ status: "IN_REVIEW", revision_requested: false });
    expect((await command(id, coordinator, sent.body.data!.version, IepProgramCommand.APPROVE)).body.data).toMatchObject({ status: "APPROVED" });
  });

  it("lets the SE teacher ask what a point means, and waits for the coordinator to reply or close it", async () => {
    const { teacher, coordinator, id, back, goal, home } = await revising();
    expect((await askNote(goal, teacher, " ")).status).toBe(400);
    expect((await askNote(goal, coordinator)).status).toBe(403);
    expect((await askNote(goal, teacher)).body.data!.notes[0]).toMatchObject({ status: "UNCLEAR", question: "Which baseline?" });
    expect((await askNote(goal, teacher)).body.errors).toBe(IepProgramErrorMessage.NOTE_ANSWERED);
    expect((await closeNote(goal, coordinator)).body.errors).toBe(IepProgramErrorMessage.NOT_IN_REVIEW);
    await askNote(home, teacher, "Every day?");
    let version = (await done(id, teacher, back.version, IepProgramSection.GOALS)).body.data!.version;
    version = (await done(id, teacher, version, IepProgramSection.HOME)).body.data!.version;

    for (const decision of [IepProgramCommand.APPROVE, IepProgramCommand.REQUEST_REVISION]) expect((await command(id, coordinator, version, decision)).body.errors).toBe(IepProgramErrorMessage.UNCLEAR_LEFT);
    expect((await closeNote(home, teacher)).status).toBe(403);
    expect((await closeNote(home, coordinator)).body.data!.notes[1]!.status).toBe("CLOSED");
    expect((await addNote(id, coordinator, { ...HOME_POINT, reply_to: goal })).status).toBe(404);
    expect((await addNote(id, coordinator, { ...HOME_POINT, reply_to: home })).body.errors).toBe(IepProgramErrorMessage.NOTE_NOT_UNCLEAR);

    // A reply is a new point; taken back, the point it answers is unclear again.
    const reply = { section: IepProgramSection.GOALS, text: "The one of September", reply_to: goal };
    const first = (await addNote(id, coordinator, reply)).body.data!.notes;
    expect(first.map((note) => note.status)).toEqual(["REPLIED", "CLOSED", "OPEN"]);
    expect((await withdrawNote(first[2]!.id, coordinator)).body.data!.notes.map((note) => note.status)).toEqual(["UNCLEAR", "CLOSED"]);
    await addNote(id, coordinator, reply);
    // The SE teacher does not learn of the reply before it is sent.
    expect((await read(id, teacher)).notes.map((note) => note.status)).toEqual(["UNCLEAR", "CLOSED"]);

    const again = (await command(id, coordinator, version, IepProgramCommand.REQUEST_REVISION)).body.data!;
    expect(again.done_sections).toEqual(IEP_PROGRAM_REQUIRED_SECTIONS.filter((key) => key !== IepProgramSection.GOALS));
    expect((await read(id, teacher)).notes.map((note) => [note.status, note.round])).toEqual([["REPLIED", 1], ["CLOSED", 1], ["OPEN", 2]]);
    // The home was of the round before.
    expect((await reopenSection(id, teacher, again.version, IepProgramSection.HOME)).body.errors).toBe(IepProgramErrorMessage.SECTION_NOT_ASKED);
  });

  it("does not hold back or tell the SE teacher who pulls the IEP back while points wait to be sent", async () => {
    const { teacher, coordinator, id, version } = await inReview();
    await addNote(id, coordinator);
    const pulled = (await command(id, teacher, version, IepProgramCommand.PULL_BACK)).body.data!;
    expect(pulled).toMatchObject({ status: "DRAFT", revision_requested: false, notes: [] });
    expect((await command(id, teacher, pulled.version, IepProgramCommand.SUBMIT)).body.data).toMatchObject({ status: "IN_REVIEW", notes: [] });
    expect((await read(id, coordinator)).notes).toHaveLength(1);
  });

  it("opens the weekly work of its semester once approved, and keeps it open while the coordinator reopens it", async () => {
    const { teacher, id } = await started();
    const coordinator = await signIn(world.coordinator, MANAGER);
    const { planId, design } = await world.api.readyPlan("ana", world.teacherOne, { period_start: monday(-1) });
    const goalId = design.goals[0]!.id;
    const week = { week_starting: monday(-1), expected_version: 0, ...WEEK_NOTES, entries: [{ goal_id: goalId, expected_goal_lifecycle_version: 1, score: 3, achievement_confirmed: false, strategy_support: "Picture cards", response_outcome: "Greeted a classmate" }] };
    const save = () => call("PUT", `/api/iep/plans/${planId}/evidence`, teacher, week);
    const opened = async () => (await world.api.plan(planId, teacher)).body.data!.plan_iep_approved;

    expect(await opened()).toBe(false);
    const locked = await save();
    expect([locked.status, locked.body.errors]).toEqual([409, IepProgramErrorMessage.PLAN_IEP_NOT_APPROVED]);

    let version = (await fill(id, teacher)).body.data!.version;
    for (const key of IEP_PROGRAM_REQUIRED_SECTIONS) version = (await done(id, teacher, version, key)).body.data!.version;
    expect(await opened()).toBe(false);
    const approved = await command(id, coordinator, version, IepProgramCommand.APPROVE);

    expect(await opened()).toBe(true);
    expect((await save()).status).toBe(200);
    await command(id, coordinator, approved.body.data!.version, IepProgramCommand.REOPEN, "A goal changed");
    expect(await opened()).toBe(true);
  });

  it("records the consent once the IEP has left the draft, by the SE teacher or the coordinator, and not before", async () => {
    const { teacher, id } = await started();
    const consent = { decision: "AGREE", name: "Raden Soerjo Subiandono", date: "2026-11-23" };
    const early = await section(id, IepProgramSection.CONSENT, teacher, 1, consent);
    expect(early.status).toBe(409);
    const filled = await fill(id, teacher);
    const sent = await command(id, teacher, filled.body.data!.version, IepProgramCommand.SUBMIT);

    // Whole or not at all.
    for (const part of [{ decision: null }, { name: "  " }, { date: null }]) expect((await section(id, IepProgramSection.CONSENT, teacher, sent.body.data!.version, { ...consent, ...part })).status).toBe(400);

    const recorded = await section(id, IepProgramSection.CONSENT, await signIn(world.coordinator, MANAGER), sent.body.data!.version, consent);

    expect(recorded.status).toBe(200);
    expect(recorded.body.data!.content[IepProgramSection.CONSENT]).toMatchObject({ decision: "AGREE", name: "Raden Soerjo Subiandono" });
    expect(recorded.body.data!.can_record_consent).toBe(true);
    expect((await section(id, IepProgramSection.CONSENT, await signIn(world.coordinatorWide, WIDE, null), recorded.body.data!.version, { ...consent, date: "2026-11-24" })).status).toBe(200);
  });

  it("is read only by someone who may read the student, and by no other unit", async () => {
    const { id } = await started();

    expect((await call("GET", `/api/iep/programs/${id}`, await signIn(world.coordinator, MANAGER))).status).toBe(200);
    expect((await call("GET", `/api/iep/programs/${id}`, await signIn(world.teacherTwo, WRITER))).status).toBe(403);
    expect((await call("GET", `/api/iep/programs/${id}`, await signIn(world.coordinatorSecondary, MANAGER, SECONDARY))).status).toBe(403);
    expect((await call("GET", `/api/iep/programs/5d2c0000-0000-4000-8000-000000000001`, await signIn(world.coordinator, MANAGER))).status).toBe(404);
  });
});

describe("what Central holds", () => {
  it("is read into the IEP, not written: the gender, the unit, the parents, the birth date and age, the address and phone, and the team of the student", async () => {
    const { teacher, id } = await started();
    const ana = world.id("ana");
    await prismaClient.student.update({ where: { id: ana }, data: { birth_date: new Date("2012-03-14T00:00:00Z"), address: "Jl. Merpati No. 12", phone: "0811111", iep_principal_name: "Mahrukh Bashir", iep_se_head_name: "Hana Nuzula" } });
    await prismaClient.guardian.create({ data: { central_id: "pg-parent-ana", student_id: ana, full_name: "Raden Soerjo", email: "raden.pg@parents.test", relationship: "FATHER", is_primary: true, synced_at: new Date() } });
    const student = await prismaClient.student.findUniqueOrThrow({ where: { id: ana }, select: { class_id: true } });
    const assignment = await prismaClient.teachingAssignment.create({ data: { class_id: student.class_id!, role: "HOMEROOM", member_type: "EMPLOYEE", member_central_id: "pg-homeroom", member_person_id: "pg-homeroom-person", member_email: "homeroom.pg@test.dev", member_name: "Najmi Silmi", synced_at: new Date() } });
    try {
      const read = await call<IepProgramResponse>("GET", `/api/iep/programs/${id}`, teacher);

      expect(read.body.data!.profile).toMatchObject({ birth_date: "2012-03-14", address: "Jl. Merpati No. 12", phone: "0811111", parents: [{ name: "Raden Soerjo", relationship: "FATHER" }] });
      const synced = await prismaClient.student.findUniqueOrThrow({ where: { id: ana }, select: { gender: true, grade: { select: { name: true, unit: { select: { name: true } } } } } });
      expect(read.body.data!.profile).toMatchObject({ gender: synced.gender, grade: synced.grade?.name ?? null, unit: synced.grade?.unit?.name ?? null });
      expect(read.body.data!.profile.age!.years).toBeGreaterThanOrEqual(14);
      expect(read.body.data!.profile.team.map((row) => [row.role, row.name, row.relationship])).toEqual([
        ["PRINCIPAL", "Mahrukh Bashir", null],
        ["CLASS_TEACHER", "Najmi Silmi", null],
        ["SE_TEACHER", expect.any(String), null],
        ["SE_HEAD", "Hana Nuzula", null],
        ["PARENT", "Raden Soerjo", "FATHER"],
      ]);
      // They are not part of what the sections hold, and are refused if written.
      expect((await section(id, IepProgramSection.IDENTITY, teacher, 1, { need_basis: null, placement: null, birth_date: "2012-03-14", address: "x", phone: "1" })).status).toBe(400);
      expect((await section(id, IepProgramSection.TEAM, teacher, 1, { start_date: null, members: [] })).status).toBe(400);
      // The team is read from Central: nothing is written, not even an empty section.
      expect((await section(id, IepProgramSection.TEAM, teacher, 1, {})).status).toBe(400);
    } finally {
      await prismaClient.teachingAssignment.delete({ where: { id: assignment.id } });
      await prismaClient.guardian.deleteMany({ where: { central_id: "pg-parent-ana" } });
      await prismaClient.student.update({ where: { id: ana }, data: { birth_date: null, address: null, phone: null, iep_principal_name: null, iep_se_head_name: null } });
    }
  });

  it("leaves a role with no one in Central as one row with no name", async () => {
    const { teacher, id } = await started();

    const read = await call<IepProgramResponse>("GET", `/api/iep/programs/${id}`, teacher);

    expect(read.body.data!.profile).toMatchObject({ birth_date: null, age: null, address: null, phone: null, parents: [] });
    expect(read.body.data!.profile.team.filter((row) => row.name === null).map((row) => row.role)).toEqual(expect.arrayContaining(["PRINCIPAL", "SE_HEAD", "PARENT"]));
  });
});

describe("how long and how often", () => {
  const services = (over: Record<string, unknown>) => ({
    subjects: [],
    non_academic: { duration: null, frequency: null, location: "", items: [], ...over },
    accommodations: { instructional: [], environment: [], assessment: [] },
  });

  it("is a number or a range with a unit, in the non-academic services and in the schedule", async () => {
    const { teacher, id } = await started();

    const saved = await section(id, IepProgramSection.SERVICES, teacher, 1, services({ duration: { from: 10, to: 30, unit: "MINUTES" }, frequency: { times_from: 2, times_to: 3, every: 1, per: "WEEK" } }));
    expect(saved.status).toBe(200);
    expect(saved.body.data!.content[IepProgramSection.SERVICES].non_academic).toMatchObject({ duration: { from: 10, to: 30, unit: "MINUTES" }, frequency: { times_from: 2, times_to: 3, every: 1, per: "WEEK" } });

    const schedule = await section(id, IepProgramSection.SCHEDULE, teacher, 2, { services: [{ name: "Weekly reflection", days: ["FRIDAY"], modification: true, accommodation: true, duration: { from: 5, to: null, unit: "MINUTES" }, frequency: { times_from: 1, times_to: null, every: 2, per: "WEEK" }, location: "", focus: "" }] });
    expect(schedule.status).toBe(200);
  });

  it("takes a scheduled service by its days, whether it follows the services, and a duration or frequency that is the school's timetable", async () => {
    const { teacher, id } = await started();
    const service = (over: Record<string, unknown>) => ({ name: "One on one", days: ["MONDAY", "TUESDAY"], modification: true, accommodation: false, duration: "TIMETABLE", frequency: "TIMETABLE", location: "Room", focus: "Targets", ...over });
    const attempt = (over: Record<string, unknown>, version = 1) => section(id, IepProgramSection.SCHEDULE, teacher, version, { services: [service(over)] });

    const saved = await attempt({});
    expect(saved.status).toBe(200);
    expect(saved.body.data!.content[IepProgramSection.SCHEDULE].services[0]).toMatchObject({ days: ["MONDAY", "TUESDAY"], duration: "TIMETABLE", frequency: "TIMETABLE" });
    expect((await attempt({ days: ["MONDAY", "MONDAY"] }, 2)).status).toBe(400);
    expect((await attempt({ days: ["FUNDAY"] }, 2)).status).toBe(400);
    expect((await attempt({ duration: "WHENEVER" }, 2)).status).toBe(400);
    expect((await attempt({ time: "Friday" }, 2)).status).toBe(400);
    expect((await attempt({ modification: "yes" }, 2)).status).toBe(400);
  });

  it("refuses a second number below the first, a unit that is not one, and words where numbers go", async () => {
    const { teacher, id } = await started();
    const attempt = (over: Record<string, unknown>) => section(id, IepProgramSection.SERVICES, teacher, 1, services(over));

    expect((await attempt({ duration: { from: 30, to: 10, unit: "MINUTES" } })).status).toBe(400);
    expect((await attempt({ frequency: { times_from: 3, times_to: 2, every: 1, per: "WEEK" } })).status).toBe(400);
    expect((await attempt({ duration: { from: 10, to: null, unit: "YEARS" } })).status).toBe(400);
    expect((await attempt({ frequency: { times_from: 2, times_to: null, every: 1, per: "FORTNIGHT" } })).status).toBe(400);
    expect((await attempt({ duration: "10-30 menit" })).status).toBe(400);
    expect((await attempt({ duration: { from: 0, to: null, unit: "MINUTES" } })).status).toBe(400);
    expect((await attempt({ duration: { from: 1000, to: null, unit: "MINUTES" } })).status).toBe(400);
  });

  it("clears the words written before, moves the schedule and the home support to their new shape, and empties the team section, when the data is moved", async () => {
    const { id } = await started();
    const old = emptySections() as Record<string, unknown>;
    old.TEAM = { start_date: "2026-07-01" };
    old.SERVICES = { subjects: [], non_academic: { duration: "10-30 menit", frequency: "2-3 kali", location: "Ruang khusus", items: [] }, accommodations: { instructional: [], environment: [], assessment: [] } };
    old.SCHEDULE = { services: [{ name: "Refleksi", time: "Jumat", duration: "5 menit", frequency: "1 kali", location: "", focus: "" }] };
    old.HOME = { points: ["Fokus – Tetapkan satu target", "Tanpa judul"] };
    await prismaClient.iepProgram.update({ where: { id }, data: { content: old as never } });

    for (const name of ["20261203090000_iep_program_structured_services", "20261205090000_iep_program_schedule_home"]) {
      await prismaClient.$executeRawUnsafe(readFileSync(new URL(`../../prisma/migrations/${name}/migration.sql`, import.meta.url), "utf8"));
    }

    const content = (await prismaClient.iepProgram.findUniqueOrThrow({ where: { id } })).content as unknown as ReturnType<typeof emptySections>;
    expect(content.TEAM).toEqual({});
    expect(content.SERVICES.non_academic).toEqual({ duration: null, frequency: null, location: "Ruang khusus", items: [] });
    expect(content.SCHEDULE.services[0]).toEqual({ name: "Refleksi", days: [], modification: false, accommodation: false, duration: null, frequency: null, location: "", focus: "" });
    expect(content.HOME).toEqual({ items: [{ title: "Fokus", text: "Tetapkan satu target" }, { title: "", text: "Tanpa judul" }] });
  });
});

describe("the lists of the school", () => {
  it("come with what the school's IEP chooses from, and the coordinator adds, renames and takes out", async () => {
    const coordinator = await signIn(world.coordinator, MANAGER);
    const list = await call<{ items: IepCatalogItemResponse[] }>("GET", "/api/iep/catalog?kind=EVALUATION_METHOD", await signIn(world.teacherOne, WRITER));
    expect(list.body.data!.items.map((item) => item.label)).toContain("Portofolio");

    const created = await call<IepCatalogItemResponse>("POST", "/api/iep/catalog", coordinator, { kind: "ACCOMMODATION_ENVIRONMENT", label: "Test Seni" });
    expect(created.status).toBe(201);
    expect((await call("POST", "/api/iep/catalog", coordinator, { kind: "ACCOMMODATION_ENVIRONMENT", label: "test seni" })).status).toBe(409);
    const renamed = await call<IepCatalogItemResponse>("PUT", `/api/iep/catalog/${created.body.data!.id}`, coordinator, { label: "Test Seni Rupa", expected_version: 1 });
    expect(renamed.body.data).toMatchObject({ label: "Test Seni Rupa", version: 2 });
    expect((await call("PUT", `/api/iep/catalog/${created.body.data!.id}`, coordinator, { label: "Test Lagi", expected_version: 1 })).status).toBe(409);
    const off = await call<IepCatalogItemResponse>("PUT", `/api/iep/catalog/${created.body.data!.id}/active`, coordinator, { is_active: false, expected_version: 2 });
    expect(off.body.data!.is_active).toBe(false);
    const active = await call<{ items: IepCatalogItemResponse[] }>("GET", "/api/iep/catalog?kind=ACCOMMODATION_ENVIRONMENT", coordinator);
    expect(active.body.data!.items.map((item) => item.label)).not.toContain("Test Seni Rupa");
    const all = await call<{ items: IepCatalogItemResponse[] }>("GET", "/api/iep/catalog?kind=ACCOMMODATION_ENVIRONMENT&include_inactive=true", coordinator);
    expect(all.body.data!.items.map((item) => item.label)).toContain("Test Seni Rupa");
  });

  it("take the subjects from Central: they are listed from the subjects synced and cannot be added here", async () => {
    const coordinator = await signIn(world.coordinator, MANAGER);
    await prismaClient.subject.upsert({ where: { name_key: "test iep subject" }, create: { name_key: "test iep subject", name: "Test IEP Subject", synced_at: new Date() }, update: {} });
    try {
      const list = await call<{ items: IepCatalogItemResponse[] }>("GET", "/api/iep/catalog?kind=SUBJECT", coordinator);
      expect(list.body.data!.items.map((item) => item.label)).toContain("Test IEP Subject");
      // The list of every kind does not repeat them.
      const every = await call<{ items: IepCatalogItemResponse[] }>("GET", "/api/iep/catalog", coordinator);
      expect(every.body.data!.items.filter((item) => item.kind === "SUBJECT").map((item) => item.label)).toContain("Test IEP Subject");
      expect((await call("POST", "/api/iep/catalog", coordinator, { kind: "SUBJECT", label: "Test Seni" })).status).toBe(400);
    } finally {
      await prismaClient.subject.deleteMany({ where: { name_key: "test iep subject" } });
    }
  });

  it("are changed by the coordinator only", async () => {
    expect((await call("POST", "/api/iep/catalog", await signIn(world.teacherOne, WRITER), { kind: "SUBJECT", label: "Test Musik" })).status).toBe(403);
    expect((await call("POST", "/api/iep/catalog", await signIn(world.noIep, [Permission.USE, Permission.IEP_READ]), { kind: "SUBJECT", label: "Test Musik" })).status).toBe(403);
    expect((await call("POST", "/api/iep/catalog", await signIn(world.coordinator, MANAGER), { kind: "NOPE", label: "Test Musik" })).status).toBe(400);
  });
});

describe("a new IEP", () => {
  it("has every section empty so the form has something to show", () => {
    expect(Object.keys(emptySections())).toEqual(Object.values(IepProgramSection));
  });
});

describe("the age and the team of the profile", () => {
  it("counts whole years and months, and none before the birth", () => {
    expect(ageOn("2011-11-20", "2026-06-19")).toEqual({ years: 14, months: 6 });
    expect(ageOn("2011-11-20", "2026-06-20")).toEqual({ years: 14, months: 7 });
    expect(ageOn("2026-06-20", "2026-06-19")).toBeNull();
  });

  it("lists the roles in the order of the document, each with a row", () => {
    const team = teamOf({ principal: null, classTeachers: [{ name: "A" }, { name: "B" }], seTeachers: [], seHead: "H", parents: [] });

    expect(team.map((row) => [row.role, row.name])).toEqual([["PRINCIPAL", null], ["CLASS_TEACHER", "A"], ["CLASS_TEACHER", "B"], ["SE_TEACHER", null], ["SE_HEAD", "H"], ["PARENT", null]]);
  });
});
