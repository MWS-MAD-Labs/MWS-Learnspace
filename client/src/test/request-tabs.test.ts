import { describe, expect, it } from "vitest";
import { AttendanceRequestText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { Route } from "#lib/constants/routes.ts";
import { canRequestCorrection, canReviewCorrection, requestsHome, visibleRequestTabs } from "#lib/utils/request-tabs.ts";

const labels = (permissions: Permission[]) => visibleRequestTabs(permissions).map((tab) => tab.label);

describe("who has a part in attendance requests", () => {
  it.each([
    ["a subject teacher without record rights", [Permission.USE]],
    ["a reader", [Permission.USE, Permission.ATTENDANCE_READ, Permission.STUDENTS_READ_ALL]],
    ["an auditor", [Permission.USE, Permission.AUDIT_READ]],
    ["a special education coordinator", [Permission.USE, Permission.OBSERVATION_READ, Permission.OBSERVATION_MANAGE]],
  ])("shows nothing to %s", (_who, permissions) => {
    expect(visibleRequestTabs(permissions)).toEqual([]);
    expect(requestsHome(permissions)).toBeNull();
  });

  it.each([
    ["a homeroom teacher", [Permission.USE, Permission.ATTENDANCE_RECORD]],
    ["an attendance admin", [Permission.USE, Permission.ATTENDANCE_READ, Permission.ATTENDANCE_MANAGE]],
  ])("shows only My Requests to %s, who asks and does not decide", (_who, permissions) => {
    expect(labels(permissions)).toEqual([AttendanceRequestText.MY_REQUESTS]);
    expect(requestsHome(permissions)).toBe(Route.ATTENDANCE_REQUESTS);
    expect(canRequestCorrection(permissions)).toBe(true);
    expect(canReviewCorrection(permissions)).toBe(false);
  });

  it("shows only To Review to a principal who decides and never asks", () => {
    const principal = [Permission.USE, Permission.ATTENDANCE_READ, Permission.ATTENDANCE_APPROVE];

    expect(labels(principal)).toEqual([AttendanceRequestText.TO_REVIEW]);
    expect(requestsHome(principal)).toBe(Route.ATTENDANCE_REQUESTS_REVIEW);
  });

  it("shows both to someone who asks and decides, asking first", () => {
    const both = [Permission.USE, Permission.ATTENDANCE_READ, Permission.ATTENDANCE_MANAGE, Permission.ATTENDANCE_APPROVE];

    expect(labels(both)).toEqual([AttendanceRequestText.MY_REQUESTS, AttendanceRequestText.TO_REVIEW]);
    expect(requestsHome(both)).toBe(Route.ATTENDANCE_REQUESTS);
  });
});
