import { z } from "zod";
import { LIMITS } from "../constants/limits";
import { PcDay, PcMentorStatus, PcPlacementStatus, WorkforceMemberType } from "../generated/prisma/client";
import { centralId } from "./central-academic-validation";
import { isoDate } from "./date-validation";

const mentor = z.object({
  id: centralId(),
  status: z.enum(PcMentorStatus),
  start_date: isoDate(),
  end_date: isoDate().nullable(),
  workforce_member: z.object({
    type: z.enum(WorkforceMemberType),
    id: centralId(),
    person_id: centralId(),
    email: z
      .email()
      .max(LIMITS.EMAIL_MAX)
      .transform((email) => email.toLowerCase()),
    full_name: z.string().trim().min(1).max(LIMITS.MEMBER_NAME_MAX),
  }),
});

// One item of Central's /pc-activity-rooms list.
export const centralPcRoomSchema = z.object({
  id: centralId(),
  name: z.string().trim().min(1).max(LIMITS.PC_ROOM_NAME_MAX),
  activity_id: centralId(),
  activity_name: z.string().trim().min(1).max(LIMITS.PC_ACTIVITY_NAME_MAX),
  academic_year_id: centralId(),
  day: z.enum(PcDay),
  period_semester_id: centralId().nullable(),
  period_half: z.number().int().min(1).max(LIMITS.PC_PERIOD_HALF_MAX).nullable(),
  start_date: isoDate(),
  end_date: isoDate(),
  mentors: z.array(mentor).max(LIMITS.CENTRAL_PAGE_SIZE),
});

// One item of Central's /pc-assignments list.
export const centralPcPlacementSchema = z.object({
  id: centralId(),
  student_id: centralId(),
  room_id: centralId(),
  status: z.enum(PcPlacementStatus),
  start_date: isoDate(),
  end_date: isoDate().nullable(),
  expires_at: isoDate().nullable(),
});

export type CentralPcRoom = z.infer<typeof centralPcRoomSchema>;
export type CentralPcMentor = CentralPcRoom["mentors"][number];
export type CentralPcPlacement = z.infer<typeof centralPcPlacementSchema>;
