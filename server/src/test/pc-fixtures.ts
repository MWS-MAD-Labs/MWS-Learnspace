import { PcDay, PcMentorStatus, PcPlacementStatus, WorkforceMemberType } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { centralId } from "./academic-fixtures";
import { TEST_YEAR } from "./class-fixtures";
import { TEST_RUN_ID } from "./test-utils";

// A mentor of a room. label names the mentor.
export const centralPcMentor = (label: string, overrides: Record<string, unknown> = {}) => ({
  id: centralId(`pc-mentor-${label}`),
  status: PcMentorStatus.ACTIVE,
  start_date: "2026-07-13",
  end_date: null,
  workforce_member: {
    type: WorkforceMemberType.EMPLOYEE,
    id: centralId(label),
    member_id: centralId(label),
    person_id: centralId(`${label}-person`),
    full_name: `Mentor ${label}`,
    email: `${label}@millennia21.id`,
    employee_id: "01.02.003",
    unit_name: "Unit",
    job_position: "Teacher",
  },
  ...overrides,
});

export const centralPcRoom = (label: string, overrides: Record<string, unknown> = {}) => ({
  id: centralId(`pc-room-${label}`),
  name: `Basketball ${label}`,
  activity_id: centralId("pc-activity"),
  activity_name: "Basketball",
  academic_year_id: centralId(TEST_YEAR),
  day: PcDay.MONDAY,
  period_semester_id: null,
  period_half: null,
  start_date: "2026-07-13",
  end_date: "2026-12-18",
  mentors: [centralPcMentor("pc-mentor-a")],
  ...overrides,
});

export const centralPcPlacement = (studentLabel: string, roomLabel: string, overrides: Record<string, unknown> = {}) => ({
  id: centralId(`pc-placement-${studentLabel}-${roomLabel}`),
  student_id: centralId(studentLabel),
  room_id: centralId(`pc-room-${roomLabel}`),
  status: PcPlacementStatus.ACTIVE,
  start_date: "2026-07-13",
  end_date: null,
  expires_at: null,
  ...overrides,
});

export const findTestPcRooms = () =>
  prismaClient.pcRoom.findMany({
    where: { central_id: { startsWith: TEST_RUN_ID } },
    include: { mentors: { orderBy: { central_id: "asc" } }, placements: { include: { student: true }, orderBy: { central_id: "asc" } } },
    orderBy: { central_id: "asc" },
  });
