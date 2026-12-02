import type { PcPlacement, PcRoom, PcRoomMentor } from "../generated/prisma/client";
import type { PcSyncSummary } from "../model/academic-sync-model";
import type { CentralPcMentor, CentralPcPlacement, CentralPcRoom } from "../validation/central-pc-validation";

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const dayOrNull = (iso: string | null) => (iso === null ? null : day(iso));
const asText = (value: unknown) => (value instanceof Date ? value.toISOString().slice(0, 10) : String(value ?? ""));

// What a synced row should hold, with the Learnspace ids already resolved.
export type RoomRow = Omit<PcRoom, "id" | "synced_at" | "created_at" | "updated_at">;
export type MentorRow = Omit<PcRoomMentor, "id" | "room_id" | "synced_at" | "created_at" | "updated_at"> & { room_central_id: string };
export type PlacementRow = Omit<PcPlacement, "id" | "room_id" | "synced_at" | "created_at" | "updated_at"> & { room_central_id: string };

export const toRoomRow = (room: CentralPcRoom, academicYearId: string): RoomRow => ({
  central_id: room.id,
  name: room.name,
  activity_id: room.activity_id,
  activity_name: room.activity_name,
  academic_year_id: academicYearId,
  day: room.day,
  period_semester_id: room.period_semester_id,
  period_half: room.period_half,
  start_date: day(room.start_date),
  end_date: day(room.end_date),
  is_active: true,
});

export const toMentorRow = (roomCentralId: string, mentor: CentralPcMentor): MentorRow => ({
  central_id: mentor.id,
  room_central_id: roomCentralId,
  status: mentor.status,
  start_date: day(mentor.start_date),
  end_date: dayOrNull(mentor.end_date),
  member_type: mentor.workforce_member.type,
  member_central_id: mentor.workforce_member.id,
  member_person_id: mentor.workforce_member.person_id,
  member_email: mentor.workforce_member.email,
  member_name: mentor.workforce_member.full_name,
});

export const toPlacementRow = (placement: CentralPcPlacement, studentId: string): PlacementRow => ({
  central_id: placement.id,
  room_central_id: placement.room_id,
  student_id: studentId,
  status: placement.status,
  start_date: day(placement.start_date),
  end_date: dayOrNull(placement.end_date),
  expires_at: dayOrNull(placement.expires_at),
});

const same = <T extends object>(local: T, row: T, keys: (keyof T)[]) => keys.every((key) => asText(local[key]) === asText(row[key]));

export const roomChanged = (local: PcRoom, row: RoomRow) =>
  !same(local, row as unknown as PcRoom, ["name", "activity_id", "activity_name", "academic_year_id", "day", "period_semester_id", "period_half", "start_date", "end_date", "is_active"]);
export const mentorChanged = (local: PcRoomMentor & { room: { central_id: string } }, row: MentorRow) =>
  local.room.central_id !== row.room_central_id ||
  !same(local, row as unknown as PcRoomMentor, ["status", "start_date", "end_date", "member_type", "member_central_id", "member_person_id", "member_email", "member_name"]);
export const placementChanged = (local: PcPlacement & { room: { central_id: string } }, row: PlacementRow) =>
  local.room.central_id !== row.room_central_id || !same(local, row as unknown as PcPlacement, ["student_id", "status", "start_date", "end_date", "expires_at"]);

type Existing = {
  rooms: PcRoom[];
  mentors: (PcRoomMentor & { room: { central_id: string } })[];
  placements: (PcPlacement & { room: { central_id: string } })[];
};
type Incoming = { rooms: Map<string, RoomRow>; mentors: Map<string, MentorRow>; placements: Map<string, PlacementRow> };

// Rows of a room Central still lists that Central dropped are deleted; rows of a room it no longer lists stay with the room, as history.
export function planPcSync(existing: Existing, incoming: Incoming, withoutStudent: number): PcSyncSummary {
  const summary: PcSyncSummary = {
    rooms_created: 0, rooms_updated: 0, rooms_deactivated: 0,
    mentors_created: 0, mentors_updated: 0, mentors_deleted: 0,
    placements_created: 0, placements_updated: 0, placements_deleted: 0,
    placements_without_student: withoutStudent,
  };
  const known = new Set(existing.rooms.map((room) => room.central_id));
  for (const local of existing.rooms) {
    const row = incoming.rooms.get(local.central_id);
    if (!row) summary.rooms_deactivated += local.is_active ? 1 : 0;
    else if (roomChanged(local, row)) summary.rooms_updated += 1;
  }
  summary.rooms_created = [...incoming.rooms.keys()].filter((key) => !known.has(key)).length;

  const localMentors = new Set(existing.mentors.map((mentor) => mentor.central_id));
  for (const local of existing.mentors) {
    const row = incoming.mentors.get(local.central_id);
    if (!row) summary.mentors_deleted += incoming.rooms.has(local.room.central_id) ? 1 : 0;
    else if (mentorChanged(local, row)) summary.mentors_updated += 1;
  }
  summary.mentors_created = [...incoming.mentors.keys()].filter((key) => !localMentors.has(key)).length;

  const localPlacements = new Set(existing.placements.map((placement) => placement.central_id));
  for (const local of existing.placements) {
    const row = incoming.placements.get(local.central_id);
    if (!row) summary.placements_deleted += incoming.rooms.has(local.room.central_id) ? 1 : 0;
    else if (placementChanged(local, row)) summary.placements_updated += 1;
  }
  summary.placements_created = [...incoming.placements.keys()].filter((key) => !localPlacements.has(key)).length;
  return summary;
}

export const hasPcChanges = (summary: PcSyncSummary) =>
  Object.entries(summary).some(([key, count]) => key !== "placements_without_student" && count > 0);
