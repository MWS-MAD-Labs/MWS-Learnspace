import { describe, expect, it } from "vitest";
import { Permission } from "#lib/constants/permissions.ts";
import { BadgeTone } from "#lib/constants/ui.ts";
import { ROLE_TIERS, RoleTier, displayName, displayRole, roleTier, roleTone } from "#lib/utils/user.ts";

const USE = Permission.USE;

describe("user display", () => {
  it("normalizes machine role names", () => {
    expect(displayRole("SUPER_ADMIN")).toBe("Super Admin");
    expect(displayRole("support-teacher")).toBe("Support Teacher");
  });

  it("uses the Central name and falls back to the email local part", () => {
    expect(displayName({ full_name: "Ana Putri", email: "ana@school.id" })).toBe("Ana Putri");
    expect(displayName({ full_name: null, email: "ana@school.id" })).toBe("ana");
  });
});

describe("roleTier and roleTone", () => {
  it.each([
    [[USE, Permission.SCOPE_ORGANIZATION], RoleTier.ORGANIZATION, BadgeTone.PRIMARY],
    [[USE, Permission.ATTENDANCE_MANAGE], RoleTier.MANAGER, BadgeTone.WARNING],
    [[USE, Permission.OBSERVATION_MANAGE], RoleTier.MANAGER, BadgeTone.WARNING],
    [[USE, Permission.AUDIT_READ], RoleTier.MANAGER, BadgeTone.WARNING],
    [[USE, Permission.ATTENDANCE_RECORD], RoleTier.RECORDER, BadgeTone.SUCCESS],
    [[USE, Permission.OBSERVATION_RECORD], RoleTier.RECORDER, BadgeTone.SUCCESS],
    [[USE, Permission.ATTENDANCE_READ], RoleTier.READER, BadgeTone.INFO],
    [[USE, Permission.STUDENTS_READ_ALL], RoleTier.READER, BadgeTone.INFO],
    [[USE, Permission.OBSERVATION_READ], RoleTier.READER, BadgeTone.INFO],
    [[USE], RoleTier.NONE, BadgeTone.NEUTRAL],
    [[], RoleTier.NONE, BadgeTone.NEUTRAL],
  ])("gives %j the tier %s and the tone %s", (permissions, tier, tone) => {
    expect(roleTier(permissions)).toBe(tier);
    expect(roleTone(permissions)).toBe(tone);
  });

  it("takes the highest tier when several apply", () => {
    expect(roleTier([USE, Permission.ATTENDANCE_READ, Permission.ATTENDANCE_RECORD, Permission.ATTENDANCE_MANAGE])).toBe(RoleTier.MANAGER);
    expect(roleTier([USE, Permission.ATTENDANCE_RECORD, Permission.SCOPE_ORGANIZATION])).toBe(RoleTier.ORGANIZATION);
    expect(roleTier([USE, Permission.ATTENDANCE_READ, Permission.OBSERVATION_RECORD])).toBe(RoleTier.RECORDER);
  });

  it("ignores permissions it does not know", () => {
    expect(roleTone(["learnspace.other", "something.else"])).toBe(BadgeTone.NEUTRAL);
  });

  it("lists the tiers from the highest down, each with its own tone", () => {
    expect(ROLE_TIERS.map((rule) => rule.tier)).toEqual([RoleTier.ORGANIZATION, RoleTier.MANAGER, RoleTier.RECORDER, RoleTier.READER]);
    expect(new Set(ROLE_TIERS.map((rule) => rule.tone)).size).toBe(ROLE_TIERS.length);
  });
});
