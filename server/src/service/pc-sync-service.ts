import { CentralPath } from "../constants/central";
import { CacheKey, cacheKey } from "../constants/cache";
import { SyncJob, SYNC_LOCK_TTL_SECONDS, SYNC_TRANSACTION_TIMEOUT_MS, SyncStatus } from "../constants/sync";
import { withLock } from "../lib/lock";
import { CentralUnavailableError } from "../lib/central-http";
import { logger } from "../lib/logger";
import { prismaClient } from "../lib/prisma";
import type { PcSyncResult, PcSyncSummary } from "../model/academic-sync-model";
import { centralPcPlacementSchema, centralPcRoomSchema } from "../validation/central-pc-validation";
import { AcademicSyncValidationError, fetchAllPages } from "./central-sync-fetch";
import {
  hasPcChanges,
  mentorChanged,
  placementChanged,
  planPcSync,
  roomChanged,
  toMentorRow,
  toPlacementRow,
  toRoomRow,
  type MentorRow,
  type PlacementRow,
  type RoomRow,
} from "./pc-sync-plan";

type Incoming = { rooms: Map<string, RoomRow>; mentors: Map<string, MentorRow>; placements: Map<string, PlacementRow>; withoutStudent: number };

const unique = <T>(map: Map<string, T>, key: string, row: T, source: string) => {
  if (map.has(key)) throw new AcademicSyncValidationError(`Central ${source} changed during sync`);
  map.set(key, row);
};

// Years and students must already be in Learnspace. A placement for a student Learnspace does not hold is skipped.
async function buildIncoming(): Promise<Incoming> {
  const [rooms, placements] = await Promise.all([
    fetchAllPages(CentralPath.PC_ACTIVITY_ROOMS, centralPcRoomSchema),
    fetchAllPages(CentralPath.PC_ASSIGNMENTS, centralPcPlacementSchema),
  ]);
  const years = new Map(
    (await prismaClient.academicYear.findMany({ where: { central_id: { in: [...new Set(rooms.map((room) => room.academic_year_id))] } }, select: { id: true, central_id: true } })).map((year) => [year.central_id, year.id]),
  );
  const students = new Map(
    (await prismaClient.student.findMany({ where: { central_id: { in: [...new Set(placements.map((placement) => placement.student_id))] } }, select: { id: true, central_id: true } })).map((student) => [student.central_id, student.id]),
  );

  const incoming: Incoming = { rooms: new Map(), mentors: new Map(), placements: new Map(), withoutStudent: 0 };
  for (const room of rooms) {
    const yearId = years.get(room.academic_year_id);
    if (!yearId) throw new AcademicSyncValidationError(`Central pc-activity-rooms names academic year ${room.academic_year_id} that Learnspace does not hold`);
    unique(incoming.rooms, room.id, toRoomRow(room, yearId), "pc-activity-rooms");
    for (const mentor of room.mentors) unique(incoming.mentors, mentor.id, toMentorRow(room.id, mentor), "pc-activity-rooms");
  }
  for (const placement of placements) {
    if (!incoming.rooms.has(placement.room_id)) throw new AcademicSyncValidationError(`Central pc-assignments names room ${placement.room_id} that pc-activity-rooms does not list`);
    const studentId = students.get(placement.student_id);
    if (!studentId) {
      incoming.withoutStudent += 1;
      continue;
    }
    unique(incoming.placements, placement.id, toPlacementRow(placement, studentId), "pc-assignments");
  }
  return incoming;
}

const loadExisting = async () => ({
  rooms: await prismaClient.pcRoom.findMany(),
  mentors: await prismaClient.pcRoomMentor.findMany({ include: { room: { select: { central_id: true } } } }),
  placements: await prismaClient.pcPlacement.findMany({ include: { room: { select: { central_id: true } } } }),
});
type Existing = Awaited<ReturnType<typeof loadExisting>>;

async function write(existing: Existing, incoming: Incoming, syncedAt: Date) {
  await prismaClient.$transaction(
    async (tx) => {
      const localRooms = new Map(existing.rooms.map((room) => [room.central_id, room]));
      for (const local of existing.rooms) {
        const row = incoming.rooms.get(local.central_id);
        if (!row && local.is_active) await tx.pcRoom.update({ where: { id: local.id }, data: { is_active: false, synced_at: syncedAt } });
        else if (row && (roomChanged(local, row) || !local.is_active)) await tx.pcRoom.update({ where: { id: local.id }, data: { ...row, synced_at: syncedAt } });
      }
      await tx.pcRoom.createMany({ data: [...incoming.rooms.values()].filter((row) => !localRooms.has(row.central_id)).map((row) => ({ ...row, synced_at: syncedAt })) });
      const roomIds = new Map((await tx.pcRoom.findMany({ select: { id: true, central_id: true } })).map((room) => [room.central_id, room.id]));

      const localMentors = new Map(existing.mentors.map((mentor) => [mentor.central_id, mentor]));
      for (const local of existing.mentors) {
        const row = incoming.mentors.get(local.central_id);
        if (!row) {
          if (incoming.rooms.has(local.room.central_id)) await tx.pcRoomMentor.delete({ where: { id: local.id } });
        } else if (mentorChanged(local, row)) {
          const { room_central_id, ...data } = row;
          await tx.pcRoomMentor.update({ where: { id: local.id }, data: { ...data, room_id: roomIds.get(room_central_id)!, synced_at: syncedAt } });
        }
      }
      await tx.pcRoomMentor.createMany({
        data: [...incoming.mentors.values()].filter((row) => !localMentors.has(row.central_id)).map(({ room_central_id, ...row }) => ({ ...row, room_id: roomIds.get(room_central_id)!, synced_at: syncedAt })),
      });

      const localPlacements = new Map(existing.placements.map((placement) => [placement.central_id, placement]));
      for (const local of existing.placements) {
        const row = incoming.placements.get(local.central_id);
        if (!row) {
          if (incoming.rooms.has(local.room.central_id)) await tx.pcPlacement.delete({ where: { id: local.id } });
        } else if (placementChanged(local, row)) {
          const { room_central_id, ...data } = row;
          await tx.pcPlacement.update({ where: { id: local.id }, data: { ...data, room_id: roomIds.get(room_central_id)!, synced_at: syncedAt } });
        }
      }
      await tx.pcPlacement.createMany({
        data: [...incoming.placements.values()].filter((row) => !localPlacements.has(row.central_id)).map(({ room_central_id, ...row }) => ({ ...row, room_id: roomIds.get(room_central_id)!, synced_at: syncedAt })),
      });
    },
    { timeout: SYNC_TRANSACTION_TIMEOUT_MS },
  );
}

async function run(dryRun: boolean): Promise<PcSyncSummary> {
  const incoming = await buildIncoming();
  const existing = await loadExisting();
  const summary = planPcSync(existing, incoming, incoming.withoutStudent);
  if (dryRun || !hasPcChanges(summary)) return summary;

  await write(existing, incoming, new Date());
  return summary;
}

export class PcSyncService {
  static async syncPc({ dryRun = false }: { dryRun?: boolean } = {}): Promise<PcSyncResult> {
    let lock: Awaited<ReturnType<typeof withLock<PcSyncSummary>>>;
    try {
      lock = await withLock(cacheKey(CacheKey.SYNC_LOCK, SyncJob.PC), SYNC_LOCK_TTL_SECONDS, () => run(dryRun));
    } catch (error) {
      if (error instanceof CentralUnavailableError && error.status === 404) {
        logger.warn("PC sync skipped because Central does not expose the PC endpoints");
        return { status: SyncStatus.SKIPPED };
      }
      throw error;
    }
    if (!lock.acquired) {
      logger.info("PC sync skipped, another run holds the lock");
      return { status: SyncStatus.SKIPPED };
    }

    if (lock.value.placements_without_student > 0) {
      logger.warn("PC placements point at students Learnspace does not hold", { count: lock.value.placements_without_student });
    }
    logger.info("PC sync finished", { dryRun, ...lock.value });
    return { status: SyncStatus.COMPLETED, dry_run: dryRun, summary: lock.value };
  }
}
