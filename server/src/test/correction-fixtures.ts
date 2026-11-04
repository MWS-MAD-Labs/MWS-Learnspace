import { expect } from "bun:test";
import { web } from "../application/web";
import type { AttendanceStatus } from "../generated/prisma/client";
import type { CorrectionRequestResponse } from "../model/attendance-correction-model";
import { Permission } from "../permissions";

// Who decides in the tests: attendance.approve, with every unit in reach.
export const APPROVER = [Permission.USE, Permission.SCOPE_ORGANIZATION, Permission.ATTENDANCE_READ, Permission.ATTENDANCE_APPROVE];

export type CorrectionBody = {
  date: string;
  student_id: string;
  status: AttendanceStatus;
  minutes_late?: number | null;
  notes?: string | null;
  reason: string;
};

type Json<T> = { status: number; body: { data?: T; errors?: string } };

// A POST always carries JSON, an empty object when there is nothing to say: without a content type the CSRF check treats it as a form.
async function call<T>(method: string, path: string, cookie: string, body: unknown = {}): Promise<Json<T>> {
  const res = await web.request(path, {
    method,
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json()) as { data?: T; errors?: string } };
}

export const requestCorrection = (classId: string, body: unknown, cookie: string) =>
  call<CorrectionRequestResponse>("POST", `/api/classes/${classId}/attendance/corrections`, cookie, body);

export const decideCorrection = (id: string, action: "approve" | "reject" | "cancel", cookie: string, body?: unknown) =>
  call<CorrectionRequestResponse>("POST", `/api/attendance/corrections/${id}/${action}`, cookie, body);

// A record only changes through a request and an approval, so tests that need a corrected record do both.
export async function correct(classId: string, body: CorrectionBody, requester: string, approver: string) {
  const asked = await requestCorrection(classId, body, requester);
  expect(asked.status).toBe(201);
  const decided = await decideCorrection(asked.body.data!.id, "approve", approver, {});
  expect(decided.status).toBe(200);
  return decided.body.data!;
}
