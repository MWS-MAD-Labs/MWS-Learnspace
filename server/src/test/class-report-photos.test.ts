import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import sharp from "sharp";
import { web } from "../application/web";
import { CacheKey, cacheKey } from "../constants/cache";
import { ClassReportStatus } from "../constants/class-report";
import { GUARDIAN_SESSION_COOKIE } from "../constants/guardian-auth";
import { LIMITS } from "../constants/limits";
import { TeacherRole } from "../generated/prisma/client";
import { env } from "../lib/env";
import { testOutbox } from "../lib/mailer";
import { prismaClient } from "../lib/prisma";
import { redis } from "../lib/redis";
import type { ClassReportSheetResponse, StudentReportResponse } from "../model/class-report-model";
import { Permission } from "../permissions";
import { ClassReportPublicationService } from "../service/class-report-publication-service";
import { ClassSyncService } from "../service/class-sync-service";
import { GuardianSyncService } from "../service/guardian-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { classReportDocument } from "../utils/class-report-pdf";
import { centralId } from "./academic-fixtures";
import { centralAssignment, centralClass, deleteAllTestData, findTestClasses, memberFor, syncTestYear, testSubject } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { closePortalFixture, openPortalToday } from "./portal-fixtures";
import { centralGuardian, centralStudent, findTestStudents } from "./student-fixtures";
import { clearRedisKeys, createPersonTracker, TEST_RUN_ID, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const homeroom = people.create("pho-homeroom");
const supporting = people.create("pho-supporting");
const mathTeacher = people.create("pho-math");
const coordinator = people.create("pho-coordinator");
const MOM = `${TEST_RUN_ID}-pho-mom@parents.example.com`;
const OTHER = `${TEST_RUN_ID}-pho-other@parents.example.com`;
const MONTH = "2026-11";
const WRITER = [Permission.REPORT_READ, Permission.REPORT_WRITE];
const COORDINATOR = [Permission.STUDENTS_READ_ALL, Permission.REPORT_READ, Permission.REPORT_MANAGE, Permission.SCOPE_ORGANIZATION];
const sessionKeys: string[] = [];

const signIn = (person: TestPerson, permissions: Permission[] = WRITER) => {
  FakeCentral.grant(person.sub, { permissions: [Permission.USE, ...permissions] });
  return hubCookie(person);
};

// A real picture of the size and kind given, as a camera would give one.
const picture = (width: number, height: number, format: "jpeg" | "png" | "webp" = "jpeg") => sharp({ create: { width, height, channels: 3, background: { r: 200, g: 120, b: 60 } } })[format]().toBuffer();

let classId = "";
let ana = "";
let budi = "";
const base = (student: string) => `/api/classes/${classId}/monthly-reports/${MONTH}/students/${student}`;
const upload = async (student: string, cookie: string, bytes: Uint8Array | Buffer, name = "highlight.jpg", extra: Record<string, string> = {}) => {
  const form = new FormData();
  form.set("file", new File([bytes as BlobPart], name, { type: "image/jpeg" }));
  for (const [key, value] of Object.entries(extra)) form.set(key, value);
  const res = await web.request(`${base(student)}/photos`, { method: "POST", headers: { cookie, origin: env.APP_BASE_URL }, body: form });
  return { status: res.status, body: (await res.json()) as { data?: StudentReportResponse; errors?: string } };
};
const send = async (method: "GET" | "PUT" | "DELETE", url: string, cookie: string) => web.request(url, { method, headers: { cookie, ...(method === "GET" ? {} : { origin: env.APP_BASE_URL }) } });
const studentReport = async (student: string, cookie: string) => ((await (await send("GET", base(student), cookie)).json()) as { data: StudentReportResponse }).data;
const setStatus = (status: ClassReportStatus) => prismaClient.classReport.update({ where: { class_id_kind_month: { kind: "MONTHLY", class_id: classId, month: new Date(`${MONTH}-01T00:00:00Z`) } }, data: { status, delivery_state: null } });

async function guardianSignIn(email: string) {
  testOutbox.length = 0;
  await redis.del(cacheKey(CacheKey.GUARDIAN_COOLDOWN, email));
  await web.request("/api/guardian-auth/code", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email }) });
  const code = testOutbox.find((mail) => mail.to === email)!.text.match(/\b(\d{6})\b/)![1];
  const res = await web.request("/api/guardian-auth/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, code }) });
  const token = /learnspace_guardian=([^;]+)/.exec(res.headers.get("set-cookie") ?? "")![1]!;
  const { createHash } = await import("node:crypto");
  sessionKeys.push(cacheKey(CacheKey.GUARDIAN_SESSION, createHash("sha256").update(token).digest("hex")));
  return `${GUARDIAN_SESSION_COOKIE}=${token}`;
}

describe("the photos of the highlights of the month in the report of a student", () => {
  beforeAll(async () => {
    await openPortalToday();
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([centralClass("1a")]);
    FakeCentral.assignments([
      centralAssignment("1a", { role: TeacherRole.HOMEROOM, subject: null, workforce_member: memberFor(homeroom.email, "pho-homeroom", homeroom.sub) }),
      centralAssignment("1a", { role: TeacherRole.SUPPORTING_HOMEROOM, subject: null, workforce_member: memberFor(supporting.email, "pho-supporting", supporting.sub) }),
      centralAssignment("1a", { subject: testSubject("Math"), workforce_member: memberFor(mathTeacher.email, "pho-math", mathTeacher.sub) }),
    ]);
    await ClassSyncService.syncClasses();
    classId = (await findTestClasses()).find((row) => row.name === "Class 1a")!.id;
    FakeCentral.students([centralStudent("ana", { current_class_id: centralId("1a"), full_name: "Ana Lestari" }), centralStudent("budi", { current_class_id: centralId("1a"), full_name: "Budi Santoso" })]);
    await StudentSyncService.syncStudents();
    const students = await findTestStudents();
    ana = students.find((row) => row.full_name === "Ana Lestari")!.id;
    budi = students.find((row) => row.full_name === "Budi Santoso")!.id;
    FakeCentral.guardians([centralGuardian("ana", "pho-mom", { email: MOM, is_primary: true }), centralGuardian("budi", "pho-other", { email: OTHER, is_primary: true })]);
    await GuardianSyncService.syncGuardians({ dryRun: false });
    await web.request(`/api/classes/${classId}/monthly-reports/${MONTH}`, { headers: { cookie: await signIn(homeroom) } });
  });

  afterAll(async () => {
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await closePortalFixture();
    await clearRedisKeys(cacheKey(CacheKey.GUARDIAN_CODE, TEST_RUN_ID));
    await clearRedisKeys(cacheKey(CacheKey.GUARDIAN_COOLDOWN, TEST_RUN_ID));
    if (sessionKeys.length > 0) await redis.del(...sessionKeys);
    FakeCentral.resetGuardians();
    await people.cleanup();
  });

  it("is added by the homeroom teacher, the first photo being the main one, kept as every photo of the school is: 4:3, WebP, nothing of the camera", async () => {
    const first = await upload(ana, await signIn(homeroom), await picture(2000, 1500));
    expect(first.status).toBe(201);
    expect(first.body.data!.photos.map((photo) => [photo.name, photo.is_main])).toEqual([["highlight.jpg", true]]);

    const second = await upload(ana, await signIn(homeroom), await picture(1000, 1000, "png"), "second.png");
    expect(second.body.data!.photos.map((photo) => photo.is_main)).toEqual([true, false]);
    const shown = await send("GET", `${base(ana)}/photos/${first.body.data!.photos[0]!.id}`, await signIn(homeroom));
    expect(shown.status).toBe(200);
    expect(shown.headers.get("content-type")).toBe("image/webp");
    expect(shown.headers.get("content-disposition")).toBe("inline");
    expect(shown.headers.get("cache-control")).toContain("no-store");
    const meta = await sharp(Buffer.from(await shown.arrayBuffer())).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(["webp", LIMITS.IEP_PHOTO_WIDTH, LIMITS.IEP_PHOTO_HEIGHT]);
    expect(meta.exif).toBeUndefined();
    // The report of the student was made empty by the first photo, and still has nothing written.
    expect((await prismaClient.studentReport.findFirstOrThrow({ where: { student_id: ana } })).version).toBe(0);
  });

  it("is not added by anyone but the homeroom teacher: not the supporting one, a subject teacher or the coordinator", async () => {
    const bytes = await picture(1000, 800);
    expect((await upload(ana, await signIn(supporting), bytes)).status).toBe(403);
    expect((await upload(ana, await signIn(mathTeacher), bytes)).status).toBe(403);
    expect((await upload(ana, await signIn(coordinator, COORDINATOR), bytes)).status).toBe(403);
    expect((await upload(ana, await signIn(people.create("pho-outsider")), bytes)).status).toBe(403);
  });

  it("refuses what is not a picture, a picture too small, an empty file, one too big, a student not in the class, and a field that is not allowed", async () => {
    const cookie = await signIn(homeroom);
    expect((await upload(ana, cookie, new TextEncoder().encode("not a picture at all"), "photo.jpg")).status).toBe(400);
    expect((await upload(ana, cookie, await picture(300, 200))).status).toBe(400);
    expect((await upload(ana, cookie, new Uint8Array(0))).status).toBe(400);
    const big = new Uint8Array(LIMITS.IEP_ATTACHMENT_BYTES_MAX + 1);
    big.set([0xff, 0xd8, 0xff]);
    expect((await upload(ana, cookie, big)).status).toBe(413);
    expect((await upload(crypto.randomUUID(), cookie, await picture(1000, 800))).status).toBe(404);
    expect((await upload(ana, cookie, await picture(1000, 800), "a.jpg", { extra: "1" })).status).toBe(400);
  });

  it("makes another photo the main one, and gives the main place to the oldest when the main one is taken away", async () => {
    const cookie = await signIn(homeroom);
    const [main, other] = (await studentReport(ana, cookie)).photos;
    expect(main!.is_main).toBe(true);

    const swapped = await send("PUT", `${base(ana)}/photos/${other!.id}/main`, cookie);
    expect(swapped.status).toBe(200);
    expect(((await swapped.json()) as { data: StudentReportResponse }).data.photos.map((photo) => [photo.id, photo.is_main])).toEqual([[other!.id, true], [main!.id, false]]);

    const removed = await send("DELETE", `${base(ana)}/photos/${other!.id}`, cookie);
    expect(((await removed.json()) as { data: StudentReportResponse }).data.photos.map((photo) => [photo.id, photo.is_main])).toEqual([[main!.id, true]]);
    expect(await prismaClient.classReportPhoto.count({ where: { student_report: { student_id: ana } } })).toBe(1);
    expect((await send("DELETE", `${base(ana)}/photos/${other!.id}`, cookie)).status).toBe(404);
    // A photo of one student is not reached through another.
    expect((await send("DELETE", `${base(budi)}/photos/${main!.id}`, cookie)).status).toBe(404);
    expect((await send("PUT", `${base(budi)}/photos/${main!.id}/main`, cookie)).status).toBe(404);
  });

  it("is at most seven for a student, and the eighth is refused without leaving a row", async () => {
    const cookie = await signIn(homeroom);
    const small = await picture(800, 600);
    for (let index = (await studentReport(ana, cookie)).photos.length; index < LIMITS.REPORT_PHOTOS_MAX; index += 1) expect((await upload(ana, cookie, small)).status).toBe(201);

    expect((await upload(ana, cookie, small)).status).toBe(409);

    expect(await prismaClient.classReportPhoto.count({ where: { student_report: { student_id: ana } } })).toBe(LIMITS.REPORT_PHOTOS_MAX);
  });

  it("is locked while the report is with the reviewers and opens again when it is sent back", async () => {
    const cookie = await signIn(homeroom);
    const photo = (await studentReport(ana, cookie)).photos[1]!;
    await setStatus(ClassReportStatus.COORDINATOR_REVIEW);

    expect((await upload(budi, cookie, await picture(1000, 800))).status).toBe(409);
    expect((await send("DELETE", `${base(ana)}/photos/${photo.id}`, cookie)).status).toBe(409);
    expect((await send("PUT", `${base(ana)}/photos/${photo.id}/main`, cookie)).status).toBe(409);
    await setStatus(ClassReportStatus.REVISION_REQUESTED);
    expect((await upload(budi, cookie, await picture(1000, 800))).status).toBe(201);
    await setStatus(ClassReportStatus.DRAFT);
  });

  it("is shown to the staff who read the report, and to no one else", async () => {
    const photo = (await studentReport(ana, await signIn(homeroom))).photos[0]!;
    expect((await send("GET", `${base(ana)}/photos/${photo.id}`, await signIn(coordinator, COORDINATOR))).status).toBe(200);
    expect((await send("GET", `${base(ana)}/photos/${photo.id}`, await signIn(mathTeacher))).status).toBe(200);
    expect((await send("GET", `${base(ana)}/photos/${photo.id}`, await signIn(people.create("pho-reader-outside")))).status).toBe(403);
    expect((await send("GET", `${base(budi)}/photos/${photo.id}`, await signIn(homeroom))).status).toBe(404);
  });

  it("is on the sheet of the student with the main one first, and in the PDF only when there are photos", async () => {
    const cookie = await signIn(homeroom);
    const sheet = ((await (await send("GET", `${base(ana)}/sheet`, cookie)).json()) as { data: ClassReportSheetResponse }).data;
    expect(sheet.photos[0]!.is_main).toBe(true);
    expect(sheet.photos).toHaveLength(LIMITS.REPORT_PHOTOS_MAX);

    const withPhotos = new Map(sheet.photos.map((photo) => [photo.id, new Uint8Array(0)]));
    expect(JSON.stringify(classReportDocument(sheet, withPhotos).content)).toContain("Highlights of This Month");
    expect(JSON.stringify(classReportDocument(sheet).content)).not.toContain("Highlights of This Month");
    expect(JSON.stringify(classReportDocument({ ...sheet, photos: [] }, withPhotos).content)).not.toContain("Highlights of This Month");

    const pdf = await send("GET", `${base(ana)}/sheet/pdf`, cookie);
    expect(pdf.status).toBe(200);
    expect(new TextDecoder().decode((await pdf.arrayBuffer()).slice(0, 5))).toBe("%PDF-");
  });

  it("reaches the guardian in the copy they have: the photos of their own child, and no other photo", async () => {
    await setStatus(ClassReportStatus.APPROVED);
    const approver = await prismaClient.user.findFirstOrThrow({ where: { central_person_id: homeroom.sub } });
    await ClassReportPublicationService.issue(classId, MONTH, approver.id, null);
    const mom = await guardianSignIn(MOM);
    const other = await guardianSignIn(OTHER);
    const item = ((await (await web.request("/api/guardian/monthly-reports", { headers: { cookie: mom } })).json()) as { data: { items: { id: string }[] } }).data.items[0]!;
    const copy = ((await (await web.request(`/api/guardian/monthly-reports/${item.id}`, { headers: { cookie: mom } })).json()) as { data: { report: ClassReportSheetResponse } }).data.report;
    expect(copy.photos).toHaveLength(LIMITS.REPORT_PHOTOS_MAX);
    const get = (id: string, photo: string, cookie: string) => web.request(`/api/guardian/monthly-reports/${id}/photos/${photo}`, { headers: cookie ? { cookie } : {} });

    const shown = await get(item.id, copy.photos[0]!.id, mom);
    expect(shown.status).toBe(200);
    expect(shown.headers.get("content-type")).toBe("image/webp");
    expect(shown.headers.get("content-disposition")).toBe("inline");
    expect((await get(item.id, copy.photos[0]!.id, other)).status).toBe(404);
    expect((await get(item.id, crypto.randomUUID(), mom)).status).toBe(404);
    // A photo that exists but is not in the copy of this guardian's child: Budi's own photo, asked through Ana's copy.
    const budiPhoto = await prismaClient.classReportPhoto.findFirstOrThrow({ where: { student_report: { student_id: budi } } });
    expect((await get(item.id, budiPhoto.id, mom)).status).toBe(404);
    expect((await get(item.id, copy.photos[0]!.id, "")).status).toBe(401);
    const pdf = await web.request(`/api/guardian/monthly-reports/${item.id}/pdf`, { headers: { cookie: mom } });
    expect(new TextDecoder().decode((await pdf.arrayBuffer()).slice(0, 5))).toBe("%PDF-");
  });

  it("tells the overview how many photos each student has, so the homeroom teacher sees who has none", async () => {
    const rows = async () => ((await (await send("GET", `/api/classes/${classId}/monthly-reports/${MONTH}/overview`, await signIn(homeroom))).json()) as { data: { students: { id: string; photos: number }[] } }).data.students;
    const cookie = await signIn(homeroom);
    const flag = async (who: TestPerson) => ((await (await send("GET", `/api/classes/${classId}/monthly-reports/${MONTH}/overview`, await signIn(who))).json()) as { data: { can_add_photos: boolean } }).data.can_add_photos;
    await setStatus(ClassReportStatus.DRAFT);
    expect(await flag(homeroom)).toBe(true);
    expect(await flag(mathTeacher)).toBe(false);
    for (const student of [ana, budi]) expect((await rows()).find((row) => row.id === student)!.photos).toBe((await studentReport(student, cookie)).photos.length);
  });
});
