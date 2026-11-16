import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { web } from "../application/web";
import { IepErrorMessage } from "../constants/iep";
import { LIMITS } from "../constants/limits";
import { env } from "../lib/env";
import { prismaClient } from "../lib/prisma";
import type { IepEvidenceResponse } from "../model/iep-evidence-model";
import { IepReportAutomationService } from "../service/iep-report-automation-service";
import { cleanFileName } from "../service/iep-attachment-service";
import { sniffAttachmentType } from "../utils/file-type";
import { DIRECTOR, iepWorld, MANAGER, READER, SECONDARY, THIS_MONDAY, WRITER } from "./iep-world";

const world = iepWorld("at");
const { api, signIn, call } = world;

beforeAll(() => world.setup());
afterAll(() => world.teardown());
beforeEach(() => world.reset());

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82]);
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70]);
const PDF = new TextEncoder().encode("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n");
const WEBP = new Uint8Array([...new TextEncoder().encode("RIFF"), 0, 0, 0, 0, ...new TextEncoder().encode("WEBP"), 0, 0]);

type Result<T> = { status: number; body: { data?: T; errors?: string } };

async function upload(planId: string, cookie: string, file: { bytes: Uint8Array; name: string } | null, fields: Record<string, string> = { week_starting: THIS_MONDAY, consent: "true" }): Promise<Result<IepEvidenceResponse>> {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  if (file) form.set("file", new File([file.bytes as Uint8Array<ArrayBuffer>], file.name, { type: "application/octet-stream" }));
  const res = await web.request(`/api/iep/plans/${planId}/evidence/attachments`, { method: "POST", headers: { cookie, origin: env.APP_BASE_URL }, body: form });
  return { status: res.status, body: (await res.json()) as Result<IepEvidenceResponse>["body"] };
}
const download = async (id: string, cookie: string) => web.request(`/api/iep/attachments/${id}`, { headers: { cookie } });
const pathOf = async (id: string) => (await prismaClient.iepAttachment.findUniqueOrThrow({ where: { id }, select: { storage_key: true } })).storage_key;

const ready = () => api.readyPlan("ana", world.teacherOne, { period_start: THIS_MONDAY });
const entry = (goalId: string) => ({ goal_id: goalId, expected_goal_lifecycle_version: 1, score: 3, achievement_confirmed: false, strategy_support: "Cards", response_outcome: "Greeted", strengths: "Warm", support_needs: "A reminder", home_school_connection: "Practise" });

describe("what a file is", () => {
  it("is told by its first bytes, whatever its name says", () => {
    expect(sniffAttachmentType(PNG)).toBe("PNG");
    expect(sniffAttachmentType(JPEG)).toBe("JPEG");
    expect(sniffAttachmentType(WEBP)).toBe("WEBP");
    expect(sniffAttachmentType(PDF)).toBe("PDF");
    expect(sniffAttachmentType(new TextEncoder().encode("MZ executable"))).toBeNull();
    expect(sniffAttachmentType(new Uint8Array())).toBeNull();
  });

  it("keeps only the name of a file, without folders or control characters", () => {
    expect(cleanFileName("C:\\Users\\x\\photo.png")).toBe("photo.png");
    expect(cleanFileName("../../etc/passwd")).toBe("passwd");
    expect(cleanFileName("a\u0000b\nc.pdf")).toBe("abc.pdf");
    expect(cleanFileName("   ")).toBe("file");
    expect(cleanFileName("x".repeat(400)).length).toBe(LIMITS.IEP_ATTACHMENT_NAME_MAX);
  });
});

describe("adding a file to the evidence of a week", () => {
  it("keeps a photo for the week, tells who added it, and never tells where it is kept", async () => {
    const { planId } = await ready();
    const cookie = await signIn(world.teacherOne, WRITER);

    const res = await upload(planId, cookie, { bytes: PNG, name: "work.png" });

    expect(res.status).toBe(201);
    const [file] = res.body.data!.attachments;
    expect(file).toMatchObject({ name: "work.png", content_type: "PNG", size_bytes: PNG.length, uploaded_by: world.teacherOne.email, can_delete: true });
    expect(JSON.stringify(res.body)).not.toContain("storage_key");
    expect(res.body.data).toMatchObject({ state: "DRAFT", version: 1 });
    const stored = await prismaClient.iepAttachment.findUniqueOrThrow({ where: { id: file!.id } });
    expect(stored).toMatchObject({ consent_confirmed: true, content_type: "PNG" });
    expect(stored.checksum_sha256).toHaveLength(64);
    expect(stored.storage_key).not.toContain("work");
    expect(await prismaClient.iepChange.count({ where: { action: "ATTACHMENT_ADDED", reason: "work.png" } })).toBe(1);
  });

  it("goes with the draft of the week: the version of the evidence is not moved by it", async () => {
    const { planId, design } = await ready();
    const cookie = await signIn(world.teacherOne, WRITER);
    const body = { week_starting: THIS_MONDAY, expected_version: 0, entries: [entry(design.goals[0]!.id)] };
    await call("PUT", `/api/iep/plans/${planId}/evidence`, cookie, body);

    const res = await upload(planId, cookie, { bytes: PDF, name: "sheet.pdf" });

    expect(res.status).toBe(201);
    expect(res.body.data!.version).toBe(1);
    expect(res.body.data!.entries).toHaveLength(1);
  });

  it("refuses a file that is not a photo or a PDF, even when its name says it is", async () => {
    const { planId } = await ready();
    const cookie = await signIn(world.teacherOne, WRITER);

    const res = await upload(planId, cookie, { bytes: new TextEncoder().encode("MZ not an image"), name: "photo.jpg" });

    expect(res.status).toBe(400);
    expect(res.body.errors).toBe(IepErrorMessage.ATTACHMENT_TYPE);
    expect(await prismaClient.iepAttachment.count()).toBe(0);
  });

  it("refuses a file that is too big, one that is empty, a missing file, and the consent left out", async () => {
    const { planId } = await ready();
    const cookie = await signIn(world.teacherOne, WRITER);
    const big = new Uint8Array(LIMITS.IEP_ATTACHMENT_BYTES_MAX + 1);
    big.set(PNG);

    expect((await upload(planId, cookie, { bytes: big, name: "big.png" })).body.errors).toBe(IepErrorMessage.ATTACHMENT_TOO_BIG);
    expect((await upload(planId, cookie, { bytes: new Uint8Array(), name: "empty.png" })).body.errors).toBe(IepErrorMessage.ATTACHMENT_NO_FILE);
    expect((await upload(planId, cookie, null)).body.errors).toBe(IepErrorMessage.ATTACHMENT_NO_FILE);
    expect((await upload(planId, cookie, { bytes: PNG, name: "x.png" }, { week_starting: THIS_MONDAY })).status).toBe(400);
    expect((await upload(planId, cookie, { bytes: PNG, name: "x.png" }, { week_starting: THIS_MONDAY, consent: "false" })).body.errors).toBe(IepErrorMessage.ATTACHMENT_CONSENT);
    expect((await upload(planId, cookie, { bytes: PNG, name: "x.png" }, { week_starting: THIS_MONDAY, consent: "true", extra: "1" })).status).toBe(400);
    expect(await prismaClient.iepAttachment.count()).toBe(0);
  });

  it("keeps a week to three files, and removes the file that did not make it", async () => {
    const { planId } = await ready();
    const cookie = await signIn(world.teacherOne, WRITER);
    for (let index = 0; index < LIMITS.IEP_ATTACHMENTS_MAX; index += 1) expect((await upload(planId, cookie, { bytes: JPEG, name: `${index}.jpg` })).status).toBe(201);

    const fourth = await upload(planId, cookie, { bytes: JPEG, name: "4.jpg" });

    expect(fourth.status).toBe(409);
    expect(fourth.body.errors).toBe(IepErrorMessage.ATTACHMENT_TOO_MANY);
    expect(await prismaClient.iepAttachment.count()).toBe(LIMITS.IEP_ATTACHMENTS_MAX);
  });

  it("is for the SE teacher of the student, a ready plan, and a week that was not submitted", async () => {
    const { planId, design } = await ready();
    expect((await upload(planId, await signIn(world.teacherTwo, WRITER), { bytes: PNG, name: "x.png" })).status).toBe(403);
    expect((await upload(planId, await signIn(world.coordinator, MANAGER), { bytes: PNG, name: "x.png" })).status).toBe(403);
    expect((await upload(planId, await signIn(world.teacherOne, READER), { bytes: PNG, name: "x.png" })).status).toBe(403);

    const cookie = await signIn(world.teacherOne, WRITER);
    const body = { week_starting: THIS_MONDAY, expected_version: 0, entries: [entry(design.goals[0]!.id)] };
    await call("PUT", `/api/iep/plans/${planId}/evidence`, cookie, body);
    await call("POST", `/api/iep/plans/${planId}/evidence/submit`, cookie, { ...body, expected_version: 1 });
    const locked = await upload(planId, cookie, { bytes: PNG, name: "late.png" });
    expect(locked.status).toBe(409);
    expect(locked.body.errors).toBe(IepErrorMessage.EVIDENCE_LOCKED);

    await world.reset();
    const draft = await api.draftPlan("ana", world.teacherOne, { period_start: THIS_MONDAY });
    expect((await upload(draft.planId, await signIn(world.teacherOne, WRITER), { bytes: PNG, name: "x.png" })).status).toBe(409);
  });

  it("refuses a week that is not one of the plan, and one that has not started", async () => {
    const { planId } = await ready();
    const cookie = await signIn(world.teacherOne, WRITER);

    expect((await upload(planId, cookie, { bytes: PNG, name: "x.png" }, { week_starting: "2099-01-05", consent: "true" })).status).toBe(400);
  });
});

describe("reading a file", () => {
  async function withFile() {
    const { planId } = await ready();
    const cookie = await signIn(world.teacherOne, WRITER);
    const id = (await upload(planId, cookie, { bytes: PNG, name: "work.png" })).body.data!.attachments[0]!.id;
    return { planId, id };
  }

  it("hands the file to the staff who may read the student, as a download that no page shows and no cache keeps", async () => {
    const { id } = await withFile();

    for (const [who, permissions] of [[world.teacherOne, WRITER], [world.coordinator, MANAGER]] as const) {
      const res = await download(id, await signIn(who, permissions));
      expect(res.status).toBe(200);
      expect(new Uint8Array(await res.arrayBuffer())).toEqual(PNG);
      expect(res.headers.get("content-type")).toBe("image/png");
      expect(res.headers.get("content-disposition")).toBe("attachment; filename*=UTF-8''work.png");
      expect(res.headers.get("x-content-type-options")).toBe("nosniff");
      expect(res.headers.get("cache-control")).toContain("no-store");
    }
  });

  it("is refused to a teacher of another student, to a coordinator of another unit, and to a reader with no student in reach", async () => {
    const { id } = await withFile();

    expect((await download(id, await signIn(world.teacherTwo, WRITER))).status).toBe(403);
    expect((await download(id, await signIn(world.coordinatorSecondary, MANAGER, SECONDARY))).status).toBe(403);
    expect((await download(id, await signIn(world.noIep, DIRECTOR, SECONDARY))).status).toBe(403);
    expect((await download(id, "")).status).toBe(401);
    expect((await download(crypto.randomUUID(), await signIn(world.teacherOne, WRITER))).status).toBe(404);
  });

  it("reaches no report: the snapshot of a report carries no file and no family can ask for one", async () => {
    const { planId, design } = await ready();
    const cookie = await signIn(world.teacherOne, WRITER);
    await upload(planId, cookie, { bytes: PNG, name: "work.png" });
    const body = { week_starting: THIS_MONDAY, expected_version: 1, entries: [entry(design.goals[0]!.id)] };
    await call("PUT", `/api/iep/plans/${planId}/evidence`, cookie, body);
    await signIn(world.teacherOne, WRITER);
    await call("POST", `/api/iep/plans/${planId}/evidence/submit`, cookie, { ...body, expected_version: 2 });
    await IepReportAutomationService.syncWeekly(planId, (await prismaClient.user.findFirstOrThrow({ where: { central_person_id: world.teacherOne.sub } })).id);

    const report = await prismaClient.iepReportVersion.findFirstOrThrow({ where: { report: { plan_id: planId } } });
    expect(JSON.stringify(report.snapshot)).not.toMatch(/work\.png|attachment|storage/);
  });
});

describe("taking a file away", () => {
  it("removes the file and its row while the week is a draft, and keeps a note in the trail", async () => {
    const { planId } = await ready();
    const cookie = await signIn(world.teacherOne, WRITER);
    const id = (await upload(planId, cookie, { bytes: PNG, name: "work.png" })).body.data!.attachments[0]!.id;
    const key = await pathOf(id);

    const res = await call<IepEvidenceResponse>("DELETE", `/api/iep/attachments/${id}`, cookie);

    expect(res.status).toBe(200);
    expect(res.body.data!.attachments).toEqual([]);
    expect(await prismaClient.iepAttachment.count()).toBe(0);
    expect(existsSync(join(tmpdir(), "learnspace-test-media", key))).toBe(false);
    expect(await prismaClient.iepChange.count({ where: { action: "ATTACHMENT_REMOVED", reason: "work.png" } })).toBe(1);
  });

  it("is refused once the week was submitted, and for anyone but the SE teacher", async () => {
    const { planId, design } = await ready();
    const cookie = await signIn(world.teacherOne, WRITER);
    const id = (await upload(planId, cookie, { bytes: PNG, name: "work.png" })).body.data!.attachments[0]!.id;
    expect((await call("DELETE", `/api/iep/attachments/${id}`, await signIn(world.teacherTwo, WRITER))).status).toBe(403);
    expect((await call("DELETE", `/api/iep/attachments/${id}`, await signIn(world.coordinator, MANAGER))).status).toBe(403);

    const writer = await signIn(world.teacherOne, WRITER);
    const body = { week_starting: THIS_MONDAY, expected_version: 1, entries: [entry(design.goals[0]!.id)] };
    await call("PUT", `/api/iep/plans/${planId}/evidence`, writer, body);
    await call("POST", `/api/iep/plans/${planId}/evidence/submit`, writer, { ...body, expected_version: 2 });
    const res = await call("DELETE", `/api/iep/attachments/${id}`, writer);

    expect(res.status).toBe(409);
    expect(await prismaClient.iepAttachment.count()).toBe(1);
  });

  it("goes with a draft that is thrown away", async () => {
    const { planId } = await ready();
    const cookie = await signIn(world.teacherOne, WRITER);
    const id = (await upload(planId, cookie, { bytes: PNG, name: "work.png" })).body.data!.attachments[0]!.id;
    const key = await pathOf(id);

    const res = await call("DELETE", `/api/iep/plans/${planId}/evidence?week_starting=${THIS_MONDAY}&expected_version=1`, cookie);

    expect(res.status).toBe(200);
    expect(await prismaClient.iepAttachment.count()).toBe(0);
    expect(existsSync(join(tmpdir(), "learnspace-test-media", key))).toBe(false);
  });
});
