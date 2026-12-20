import { afterAll, afterEach, beforeEach, describe, expect, it } from "bun:test";
import { PcMentorStatus, PcPlacementStatus } from "../generated/prisma/client";
import { SyncStatus } from "../constants/sync";
import { AcademicSyncValidationError } from "../service/central-sync-fetch";
import { ClassSyncService } from "../service/class-sync-service";
import { PcSyncService } from "../service/pc-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { centralClass, deleteAllTestData, deleteTestClassData, syncTestYear } from "./class-fixtures";
import { FakeCentral } from "./fake-hub";
import { centralPcMentor, centralPcPlacement, centralPcRoom, findTestPcRooms } from "./pc-fixtures";
import { centralStudent } from "./student-fixtures";

const sync = (dryRun = false) => PcSyncService.syncPc({ dryRun });

async function syncWith(rooms: unknown[], placements: unknown[]) {
  FakeCentral.pc(rooms, placements);
  return sync();
}

describe("PcSyncService.syncPc", () => {
  beforeEach(async () => {
    await deleteTestClassData();
    await syncTestYear();
    FakeCentral.classes([centralClass("a")]);
    await ClassSyncService.syncClasses();
    FakeCentral.students([centralStudent("ana"), centralStudent("budi")]);
    await StudentSyncService.syncStudents();
  });

  afterEach(() => {
    FakeCentral.resetPc();
    FakeCentral.resetStudents();
    FakeCentral.resetClasses();
  });

  afterAll(async () => {
    await deleteAllTestData();
  });

  it("copies a room with its mentor and the students placed in it", async () => {
    const result = await syncWith([centralPcRoom("one")], [centralPcPlacement("ana", "one"), centralPcPlacement("budi", "one")]);

    expect(result).toMatchObject({ status: SyncStatus.COMPLETED, summary: { rooms_created: 1, mentors_created: 1, placements_created: 2, placements_without_student: 0 } });
    const [room] = await findTestPcRooms();
    expect(room).toMatchObject({ name: "Basketball one", day: "MONDAY", is_active: true });
    expect(room!.start_date.toISOString().slice(0, 10)).toBe("2026-07-13");
    expect(room!.mentors.map((mentor) => [mentor.member_name, mentor.status])).toEqual([["Mentor pc-mentor-a", PcMentorStatus.ACTIVE]]);
    expect(room!.placements.map((placement) => placement.student.nick_name)).toEqual(["ana", "budi"]);
  });

  it("reports nothing when Central has not changed", async () => {
    await syncWith([centralPcRoom("one")], [centralPcPlacement("ana", "one")]);

    expect(await syncWith([centralPcRoom("one")], [centralPcPlacement("ana", "one")])).toMatchObject({
      summary: { rooms_created: 0, rooms_updated: 0, rooms_deactivated: 0, mentors_created: 0, mentors_updated: 0, mentors_deleted: 0, placements_created: 0, placements_updated: 0, placements_deleted: 0 },
    });
  });

  it("follows a mentor who ended, a mentor who left, and a student who moved on", async () => {
    await syncWith([centralPcRoom("one", { mentors: [centralPcMentor("pc-mentor-a"), centralPcMentor("pc-mentor-b")] })], [centralPcPlacement("ana", "one"), centralPcPlacement("budi", "one")]);

    const ended = centralPcMentor("pc-mentor-a", { status: PcMentorStatus.ENDED, end_date: "2026-10-01" });
    const result = await syncWith([centralPcRoom("one", { mentors: [ended] })], [centralPcPlacement("ana", "one", { status: PcPlacementStatus.EXPIRED, end_date: "2026-11-01" })]);

    expect(result).toMatchObject({ summary: { mentors_updated: 1, mentors_deleted: 1, placements_updated: 1, placements_deleted: 1 } });
    const [room] = await findTestPcRooms();
    expect(room!.mentors.map((mentor) => [mentor.status, mentor.end_date?.toISOString().slice(0, 10)])).toEqual([[PcMentorStatus.ENDED, "2026-10-01"]]);
    expect(room!.placements.map((placement) => [placement.student.nick_name, placement.status])).toEqual([["ana", PcPlacementStatus.EXPIRED]]);
  });

  it("keeps a room that Central no longer lists, marked inactive, with its mentors and students", async () => {
    await syncWith([centralPcRoom("one")], [centralPcPlacement("ana", "one")]);

    const result = await syncWith([], []);

    expect(result).toMatchObject({ summary: { rooms_deactivated: 1, mentors_deleted: 0, placements_deleted: 0 } });
    const [room] = await findTestPcRooms();
    expect(room).toMatchObject({ is_active: false });
    expect(room!.mentors).toHaveLength(1);
    expect(room!.placements).toHaveLength(1);
  });

  it("counts a placement of a student Learnspace does not hold, and writes nothing for it", async () => {
    const result = await syncWith([centralPcRoom("one")], [centralPcPlacement("ana", "one"), centralPcPlacement("ghost", "one")]);

    expect(result).toMatchObject({ summary: { placements_created: 1, placements_without_student: 1 } });
  });

  it("writes nothing on a dry run", async () => {
    FakeCentral.pc([centralPcRoom("one")], []);

    expect(await sync(true)).toMatchObject({ dry_run: true, summary: { rooms_created: 1 } });
    expect(await findTestPcRooms()).toHaveLength(0);
  });

  it("skips when the Central version does not expose PC endpoints", async () => {
    FakeCentral.pcRaw({ status: 404, body: { errors: "Not found" } });

    expect(await sync()).toEqual({ status: SyncStatus.SKIPPED });
    expect(await findTestPcRooms()).toHaveLength(0);
  });

  it("fails, and changes nothing, for a placement in a room Central did not list or a year Learnspace does not hold", async () => {
    await expect(syncWith([centralPcRoom("one")], [centralPcPlacement("ana", "other")])).rejects.toBeInstanceOf(AcademicSyncValidationError);
    await expect(syncWith([centralPcRoom("one", { academic_year_id: "unknown-year" })], [])).rejects.toBeInstanceOf(AcademicSyncValidationError);
    expect(await findTestPcRooms()).toHaveLength(0);
  });
});
