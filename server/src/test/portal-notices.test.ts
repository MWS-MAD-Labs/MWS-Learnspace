import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { GUARDIAN_PERIOD_CLOSING_SUBJECT, GUARDIAN_PERIOD_OPEN_SUBJECT, STAFF_DEADLINE_SUBJECT } from "../constants/guardian-auth";
import { GuardianAccessMode, IepPublicationStatus, IepReadiness, IepReportStatus, IepReportType, SupportRole, WorkforceMemberType } from "../generated/prisma/client";
import { testOutbox } from "../lib/mailer";
import { prismaClient } from "../lib/prisma";
import { ClassSyncService } from "../service/class-sync-service";
import { GuardianSyncService } from "../service/guardian-sync-service";
import { PortalNoticeService } from "../service/portal-notice-service";
import { StudentSyncService } from "../service/student-sync-service";
import { addDays, mondayOf, parseIsoDate, todayIn } from "../utils/date";
import { centralClass, deleteAllTestData, deleteTestClassData, syncTestYear } from "./class-fixtures";
import { FakeCentral } from "./fake-hub";
import { centralGuardian, centralStudent } from "./student-fixtures";
import { TEST_RUN_ID } from "./test-utils";

const MOM = `${TEST_RUN_ID}-pn-mom@parents.example.com`;
const DAD = `${TEST_RUN_ID}-pn-dad@parents.example.com`;
const TEACHER = `${TEST_RUN_ID}-pn-teacher@school.test`;
const TODAY = todayIn(SCHOOL_TIME_ZONE);
// Noon of a day at school, so the school day is that day whatever the clock of the server says.
const noon = (day: string) => new Date(`${day}T05:00:00Z`);

let studentIds: Record<string, string> = {};
let userId = "";
let counter = 0;

async function publication(student: string, acknowledgedBy?: string) {
  counter += 1;
  const start = addDays("2026-03-02", 7 * counter);
  const report = await prismaClient.iepReport.create({ data: { student_id: studentIds[student]!, report_type: IepReportType.WEEKLY, period_start: parseIsoDate(start), period_end: parseIsoDate(start), status: IepReportStatus.APPROVED } });
  const version = await prismaClient.iepReportVersion.create({ data: { report_id: report.id, version_number: 1, snapshot: {}, coverage_hash: "x", generated_by_id: userId } });
  const row = await prismaClient.iepReportPublication.create({
    data: { report_id: report.id, report_version_id: version.id, number: 1, status: IepPublicationStatus.PUBLISHED, snapshot: {}, published_by_id: userId },
  });
  if (acknowledgedBy) {
    const guardian = await prismaClient.guardian.findFirstOrThrow({ where: { email: acknowledgedBy, student_id: studentIds[student]! } });
    await prismaClient.iepReportAcknowledgment.create({ data: { publication_id: row.id, guardian_id: guardian.id } });
  }
  return row;
}

const period = (name: string, opensOn: string, closesOn: string, deadline: string, over: Record<string, unknown> = {}) =>
  prismaClient.guardianAccessPeriod.create({ data: { name: `${TEST_RUN_ID} ${name}`, opens_on: parseIsoDate(opensOn), closes_on: parseIsoDate(closesOn), fill_deadline: parseIsoDate(deadline), created_by_id: userId, ...over } });
const mailsTo = (to: string) => testOutbox.filter((mail) => mail.to === to);

// A student with a ready plan, a goal that has run for months, a teacher, and no evidence at all.
async function readyStudent(student: string, readiness: IepReadiness = IepReadiness.READY) {
  const plan = await prismaClient.iepPlan.create({ data: { student_id: studentIds[student]!, readiness, period_start: parseIsoDate("2026-01-05"), weeks: 100, period_end: parseIsoDate("2027-11-28") } });
  const goal = await prismaClient.iepGoal.create({ data: { plan_id: plan.id } });
  await prismaClient.iepGoalVersion.create({
    data: { goal_id: goal.id, version: 1, goal_text: "Greets a classmate", strategy_support: "Cards", created_by_id: userId },
  });
  await prismaClient.studentSupport.create({
    data: { student_id: studentIds[student]!, role: SupportRole.SPECIAL_ED, member_type: WorkforceMemberType.EMPLOYEE, member_central_id: `${TEST_RUN_ID}-t`, member_person_id: `${TEST_RUN_ID}-t`, member_email: TEACHER, member_name: "Teacher", synced_at: new Date() },
  });
}

const cleanData = async () => {
  await prismaClient.guardianAccessPeriod.deleteMany({ where: { name: { startsWith: TEST_RUN_ID } } });
  await prismaClient.guardianPortalSetting.update({ where: { id: "default" }, data: { is_open: true, access_mode: GuardianAccessMode.ALWAYS, report_days: null } });
  const ids = Object.values(studentIds);
  await prismaClient.iepReportAcknowledgment.deleteMany({ where: { guardian: { student_id: { in: ids } } } });
  await prismaClient.iepReportPublication.deleteMany({ where: { report: { student_id: { in: ids } } } });
  await prismaClient.iepReport.deleteMany({ where: { student_id: { in: ids } } });
  await prismaClient.studentSupport.deleteMany({ where: { student_id: { in: ids } } });
  await prismaClient.iepPlan.deleteMany({ where: { student_id: { in: ids } } });
  await prismaClient.iepChange.deleteMany({ where: { plan_id: null } });
};

describe("what the portal tells people on its own", () => {
  beforeAll(async () => {
    await deleteTestClassData();
    await syncTestYear();
    FakeCentral.classes([centralClass("a")]);
    await ClassSyncService.syncClasses();
    FakeCentral.students([centralStudent("ana"), centralStudent("budi")]);
    await StudentSyncService.syncStudents();
    studentIds = Object.fromEntries((await prismaClient.student.findMany({ where: { central_id: { startsWith: TEST_RUN_ID } } })).map((student) => [student.nick_name, student.id]));
    userId = (await prismaClient.user.create({ data: { central_person_id: `${TEST_RUN_ID}-pn-owner`, email: `${TEST_RUN_ID}-pn-owner@school.test`, role: "t", permissions: [], entitlement_version: 1, last_login_at: new Date() } })).id;
  });

  // The mails of the opening and the closing are for a school that chose periods.
  beforeEach(async () => {
    FakeCentral.guardians([centralGuardian("ana", "mom", { email: MOM }), centralGuardian("budi", "dad", { email: DAD, type: "FATHER" })]);
    await GuardianSyncService.syncGuardians({ dryRun: false });
    await prismaClient.guardianPortalSetting.update({ where: { id: "default" }, data: { access_mode: GuardianAccessMode.PERIODS } });
    testOutbox.length = 0;
  });

  afterEach(async () => {
    await cleanData();
    FakeCentral.resetGuardians();
  });

  afterAll(async () => {
    await prismaClient.guardian.deleteMany({ where: { student_id: { in: Object.values(studentIds) } } });
    await prismaClient.user.deleteMany({ where: { id: userId } });
    await deleteAllTestData();
  });

  describe("the families, on the day the portal opens", () => {
    it("tells no family of an opening while the portal is always open", async () => {
      await prismaClient.guardianPortalSetting.update({ where: { id: "default" }, data: { access_mode: GuardianAccessMode.ALWAYS } });
      await publication("ana");
      await period("october", TODAY, addDays(TODAY, 4), addDays(TODAY, -2));

      expect((await PortalNoticeService.run(noon(TODAY))).opened).toBe(0);
      expect(mailsTo(MOM)).toHaveLength(0);
    });

    it("tells each family with a report that it can be read, and when, once", async () => {
      await publication("ana");
      await publication("budi");
      const opened = await period("october", TODAY, addDays(TODAY, 4), addDays(TODAY, -2));

      const first = await PortalNoticeService.run(noon(TODAY));
      const second = await PortalNoticeService.run(noon(TODAY));

      expect(first.opened).toBe(2);
      expect(second.opened).toBe(0);
      expect(mailsTo(MOM)).toHaveLength(1);
      const mail = mailsTo(MOM)[0]!;
      expect(mail.subject).toBe(GUARDIAN_PERIOD_OPEN_SUBJECT);
      expect(mail.text).toContain("Student ana");
      expect(mail.text).not.toContain("Student budi");
      expect(mail.html).toContain("ana&#39;s report is ready");
      expect(mail.html).toContain("Family Portal · Open");
      expect(mail.text).toMatch(/\/guardian\/sign-in\?link=[\w-]{43}/);
      expect(mailsTo(DAD)).toHaveLength(1);
      expect((await prismaClient.guardianAccessPeriod.findUniqueOrThrow({ where: { id: opened.id } })).opened_notice_sent_at).not.toBeNull();
    });

    it("tells a family with two children in one mail, and one without a report nothing", async () => {
      FakeCentral.guardians([centralGuardian("ana", "mom-a", { email: MOM }), centralGuardian("budi", "mom-b", { email: MOM }), centralGuardian("budi", "dad", { email: DAD, type: "FATHER" })]);
      await GuardianSyncService.syncGuardians({ dryRun: false });
      await publication("ana");
      await period("october", TODAY, addDays(TODAY, 4), addDays(TODAY, -2));

      await PortalNoticeService.run(noon(TODAY));

      expect(mailsTo(MOM)).toHaveLength(1);
      expect(mailsTo(DAD)).toHaveLength(0);
    });

    it("says nothing before the period opens or after it closed", async () => {
      await publication("ana");
      await period("later", addDays(TODAY, 5), addDays(TODAY, 9), addDays(TODAY, 3));
      await period("earlier", addDays(TODAY, -9), addDays(TODAY, -5), addDays(TODAY, -11));

      expect(await PortalNoticeService.run(noon(TODAY))).toEqual({ opened: 0, closing: 0, deadline: 0 });
      expect(testOutbox).toHaveLength(0);
    });

    it("says nothing while the portal is switched off, and tells the families once it is on again", async () => {
      await publication("ana");
      await period("october", TODAY, addDays(TODAY, 4), addDays(TODAY, -2));
      await prismaClient.guardianPortalSetting.update({ where: { id: "default" }, data: { is_open: false } });

      expect((await PortalNoticeService.run(noon(TODAY))).opened).toBe(0);
      await prismaClient.guardianPortalSetting.update({ where: { id: "default" }, data: { is_open: true } });

      expect((await PortalNoticeService.run(noon(TODAY))).opened).toBe(1);
    });

    it("leaves out a report older than the reading period", async () => {
      const old = await publication("ana");
      await prismaClient.iepReportPublication.update({ where: { id: old.id }, data: { published_at: new Date(Date.now() - 40 * 86_400_000) } });
      await prismaClient.guardianPortalSetting.update({ where: { id: "default" }, data: { report_days: 30 } });
      await period("october", TODAY, addDays(TODAY, 4), addDays(TODAY, -2));

      await PortalNoticeService.run(noon(TODAY));

      expect(testOutbox).toHaveLength(0);
    });
  });

  describe("the families, before the portal closes", () => {
    it("reminds only a family that has not opened the report, once, two days before the end", async () => {
      await publication("ana");
      await publication("budi", DAD);
      await period("october", addDays(TODAY, -5), addDays(TODAY, 2), addDays(TODAY, -7), { opened_notice_sent_at: new Date() });

      const first = await PortalNoticeService.run(noon(TODAY));
      const second = await PortalNoticeService.run(noon(TODAY));

      expect(first.closing).toBe(1);
      expect(second.closing).toBe(0);
      expect(mailsTo(MOM)).toHaveLength(1);
      expect(mailsTo(MOM)[0]!.subject).toBe(GUARDIAN_PERIOD_CLOSING_SUBJECT);
      expect(mailsTo(DAD)).toHaveLength(0);
    });

    it("does not remind sooner than two days before the end, nor on the day it opened", async () => {
      await publication("ana");
      await period("long", addDays(TODAY, -3), addDays(TODAY, 5), addDays(TODAY, -5), { opened_notice_sent_at: new Date() });
      expect((await PortalNoticeService.run(noon(TODAY))).closing).toBe(0);
      await prismaClient.guardianAccessPeriod.deleteMany({ where: { name: { startsWith: TEST_RUN_ID } } });

      await period("short", TODAY, addDays(TODAY, 1), addDays(TODAY, -2), { opened_notice_sent_at: new Date() });
      expect((await PortalNoticeService.run(noon(TODAY))).closing).toBe(0);
    });
  });

  describe("the teachers, before the notes are due", () => {
    const covers = () => ({ covers_from: parseIsoDate(addDays(mondayOf(addDays(TODAY, -21)), 0)), covers_to: parseIsoDate(addDays(TODAY, -8)) });

    it("lists the weeks still empty for each student, three days before and on the day, once each", async () => {
      await readyStudent("ana");
      await readyStudent("budi", IepReadiness.DRAFT).catch(() => undefined);
      const deadline = addDays(TODAY, 3);
      await period("october", addDays(TODAY, 10), addDays(TODAY, 14), deadline, covers());

      const soon = await PortalNoticeService.run(noon(TODAY));
      const again = await PortalNoticeService.run(noon(TODAY));
      const onTheDay = await PortalNoticeService.run(noon(deadline));

      expect(soon.deadline).toBe(1);
      expect(again.deadline).toBe(0);
      expect(onTheDay.deadline).toBe(1);
      const mails = mailsTo(TEACHER);
      expect(mails).toHaveLength(2);
      expect(mails[0]!.subject).toBe(STAFF_DEADLINE_SUBJECT);
      expect(mails[0]!.text).toContain("Student ana");
      expect(mails[0]!.text).toContain("week of");
      expect(mails[0]!.html).toContain("Student ana");
    });

    it("sends nothing for a period that covers no days, or when nothing is owed", async () => {
      await readyStudent("ana");
      await period("no-days", addDays(TODAY, 10), addDays(TODAY, 14), addDays(TODAY, 3));
      expect((await PortalNoticeService.run(noon(TODAY))).deadline).toBe(0);

      await prismaClient.guardianAccessPeriod.deleteMany({ where: { name: { startsWith: TEST_RUN_ID } } });
      await prismaClient.iepPlan.updateMany({ where: { student_id: studentIds.ana! }, data: { readiness: IepReadiness.DRAFT } });
      await period("draft-plan", addDays(TODAY, 10), addDays(TODAY, 14), addDays(TODAY, 3), covers());
      expect((await PortalNoticeService.run(noon(TODAY))).deadline).toBe(0);
      expect(testOutbox).toHaveLength(0);
    });
  });
});
