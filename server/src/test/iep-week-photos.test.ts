import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import sharp from "sharp";
import { web } from "../application/web";
import { env } from "../lib/env";
import { IepErrorMessage } from "../constants/iep";
import { IepWeekPlanStatus } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { goal, iepWorld, MANAGER, monday, WRITER } from "./iep-world";

const world = iepWorld("iepph");
const { api, signIn, call } = world;

beforeAll(() => world.setup());
afterAll(() => world.teardown());
beforeEach(() => world.reset());

const WEEK = monday(0);

type Photo = { key: string; name: string; students: { student_id: string; attachment_id: string }[] };
type Listing = { week_starting: string; photos: Photo[] };
type Result<T> = { status: number; body: { data?: T; errors?: string } };

let PHOTO = new Uint8Array();
let OTHER = new Uint8Array();
beforeAll(async () => {
  PHOTO = new Uint8Array(await sharp({ create: { width: 1200, height: 900, channels: 3, background: { r: 180, g: 40, b: 50 } } }).jpeg().toBuffer());
  OTHER = new Uint8Array(await sharp({ create: { width: 1200, height: 900, channels: 3, background: { r: 20, g: 90, b: 200 } } }).jpeg().toBuffer());
});

// Dee and Bo are supported by teacher two: both get a plan whose week the coordinator approved.
async function approvedWeek() {
  const teacher = await signIn(world.teacherTwo, WRITER);
  const manager = await signIn(world.coordinator, MANAGER);
  for (const student of ["dee", "bo"]) {
    const created = await api.createPlan(student, teacher, { period_start: WEEK });
    const planId = created.body.data!.plan!.id;
    await api.addGoal(planId, teacher, goal({ week_starting: WEEK }));
    await call("POST", `/api/iep/plans/${planId}/week-plans/${WEEK}/submit`, teacher);
    await prismaClient.iepWeekPlan.updateMany({ where: { plan_id: planId }, data: { status: IepWeekPlanStatus.APPROVED } });
  }
  return { teacher, manager, dee: world.id("dee"), bo: world.id("bo") };
}

async function upload(cookie: string, bytes: Uint8Array | null, studentIds: string[], week = WEEK): Promise<Result<Listing>> {
  const form = new FormData();
  form.set("week_starting", week);
  for (const id of studentIds) form.append("student_ids", id);
  if (bytes) form.set("file", new File([bytes as Uint8Array<ArrayBuffer>], "work.jpg", { type: "application/octet-stream" }));
  const res = await web.request("/api/iep/week-photos", { method: "POST", headers: { cookie, origin: env.APP_BASE_URL }, body: form });
  return { status: res.status, body: (await res.json()) as Result<Listing>["body"] };
}
const list = (cookie: string) => call<Listing>("GET", `/api/iep/week-photos?week_starting=${WEEK}`, cookie);
const retag = (cookie: string, key: string, studentIds: string[]) => call<Listing>("PUT", "/api/iep/week-photos/students", cookie, { week_starting: WEEK, key, student_ids: studentIds });
const remove = (cookie: string, key: string) => call<Listing>("DELETE", `/api/iep/week-photos?week_starting=${WEEK}&key=${key}`, cookie);
const countOf = (student: string) => prismaClient.iepAttachment.count({ where: { student_id: student } });

describe("the photos of the week for many students", () => {
  it("keeps one copy of a photo for each student chosen, listed as one photo", async () => {
    const { teacher, dee, bo } = await approvedWeek();

    const res = await upload(teacher, PHOTO, [dee, bo]);

    expect(res.status).toBe(201);
    expect(res.body.data!.photos).toHaveLength(1);
    expect(res.body.data!.photos[0]!.students.map((s) => s.student_id).sort()).toEqual([dee, bo].sort());
    expect(await countOf(dee)).toBe(1);
    expect(await countOf(bo)).toBe(1);
    expect((await list(teacher)).body.data!.photos).toHaveLength(1);
  });

  it("can leave a student out, and add or take one away later", async () => {
    const { teacher, dee, bo } = await approvedWeek();
    const key = (await upload(teacher, PHOTO, [dee])).body.data!.photos[0]!.key;
    await upload(teacher, OTHER, [bo]);

    expect(await countOf(bo)).toBe(1);
    const both = (await retag(teacher, key, [dee, bo])).body.data!;
    expect(both.photos.find((p) => p.key === key)!.students).toHaveLength(2);
    expect(await countOf(bo)).toBe(2);

    const only = (await retag(teacher, key, [bo])).body.data!;
    expect(only.photos.find((p) => p.key === key)!.students.map((s) => s.student_id)).toEqual([bo]);
    expect(await countOf(dee)).toBe(0);
    expect((await retag(teacher, key, [])).status).toBe(400);
  });

  it("takes every copy away when the photo is removed", async () => {
    const { teacher, dee, bo } = await approvedWeek();
    const key = (await upload(teacher, PHOTO, [dee, bo])).body.data!.photos[0]!.key;

    const res = await remove(teacher, key);

    expect(res.body.data!.photos).toHaveLength(0);
    expect(await countOf(dee)).toBe(0);
    expect((await remove(teacher, key)).status).toBe(404);
  });

  it("refuses a student that is not the teacher's, a week with no approved plan, and a file that is not a photo", async () => {
    const { teacher, dee } = await approvedWeek();
    const own = await signIn(world.teacherOne, WRITER);

    expect((await upload(own, PHOTO, [dee])).body.errors).toBe(IepErrorMessage.PHOTO_STUDENT_UNKNOWN);
    expect((await upload(teacher, PHOTO, [world.id("cy")])).status).toBe(400);
    expect((await upload(teacher, new TextEncoder().encode("%PDF-1.4"), [dee])).body.errors).toBe(IepErrorMessage.ATTACHMENT_TYPE);
    expect((await upload(teacher, null, [dee])).body.errors).toBe(IepErrorMessage.ATTACHMENT_NO_FILE);
    expect((await upload(teacher, PHOTO, [])).status).toBe(400);
    expect(await countOf(dee)).toBe(0);
  });

  it("keeps all or none: a student who has the most photos stops the whole upload", async () => {
    const { teacher, dee, bo } = await approvedWeek();
    for (let i = 0; i < 6; i += 1) {
      const bytes = new Uint8Array(await sharp({ create: { width: 1000 + i, height: 800, channels: 3, background: { r: i * 30, g: 40, b: 50 } } }).jpeg().toBuffer());
      expect((await upload(teacher, bytes, [dee])).status).toBe(201);
    }

    const res = await upload(teacher, PHOTO, [bo, dee]);

    expect(res.body.errors).toBe(IepErrorMessage.ATTACHMENT_TOO_MANY);
    expect(await countOf(bo)).toBe(0);
    expect(await countOf(dee)).toBe(6);
  });

  it("refuses to change a week that was submitted", async () => {
    const { teacher, dee, bo } = await approvedWeek();
    const key = (await upload(teacher, PHOTO, [dee])).body.data!.photos[0]!.key;
    await prismaClient.iepWeeklyEvidence.updateMany({ where: { student_id: dee }, data: { status: "SUBMITTED" } });

    expect((await upload(teacher, OTHER, [dee])).body.errors).toBe(IepErrorMessage.EVIDENCE_LOCKED);
    expect((await retag(teacher, key, [bo])).body.errors).toBe(IepErrorMessage.EVIDENCE_LOCKED);
    expect((await remove(teacher, key)).body.errors).toBe(IepErrorMessage.EVIDENCE_LOCKED);
  });

  it("needs a photo before the week can be sent", async () => {
    const { teacher, dee } = await approvedWeek();
    const goalId = (await prismaClient.iepGoal.findFirstOrThrow({ where: { plan: { student_id: dee } }, select: { id: true } })).id;
    await call("PUT", "/api/iep/week-scores", teacher, { week_starting: WEEK, scores: [{ goal_id: goalId, score: 3 }] });
    await call("PUT", "/api/iep/week-narrative", teacher, { week_starting: WEEK, expected_version: 0, groups: [{ key: "rest", is_rest: true, student_ids: [], response_outcome: "#N greeted a classmate", strengths: "Calm", challenges: "Noise", special_note: null, observation: "A steady month", recommendations: ["Read together"], home_school_points: ["Practice"] }] });
    const status = () => call<{ items: { student: { id: string }; ready: boolean; documents: number }[] }>("GET", `/api/iep/week-submit?week_starting=${WEEK}`, teacher);
    const row = async () => (await status()).body.data!.items.find((i) => i.student.id === dee)!;

    expect(await row()).toMatchObject({ ready: false, documents: 0 });
    await upload(teacher, PHOTO, [dee]);
    expect(await row()).toMatchObject({ ready: true, documents: 1 });
  });
});
