import { describe, expect, it } from "vitest";
import { BadgeTone } from "#lib/constants/ui.ts";
import { displayName, displayRole, roleTone } from "#lib/utils/user.ts";

describe("user display", () => {
  it("normalizes machine role names", () => {
    expect(displayRole("SUPER_ADMIN")).toBe("Super Admin");
    expect(displayRole("support-teacher")).toBe("Support Teacher");
  });

  it("assigns stable role tones", () => {
    expect(roleTone("SUPER_ADMIN")).toBe(BadgeTone.PRIMARY);
    expect(roleTone("TEACHER")).toBe(BadgeTone.SUCCESS);
  });

  it("uses the Central name and falls back to the email local part", () => {
    expect(displayName({ full_name: "Ana Putri", email: "ana@school.id" })).toBe("Ana Putri");
    expect(displayName({ full_name: null, email: "ana@school.id" })).toBe("ana");
  });
});
