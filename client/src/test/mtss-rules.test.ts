import { describe, expect, it } from "vitest";
import { NavLabel } from "#lib/constants/copy.ts";
import { MtssView } from "#lib/constants/mtss.ts";
import { NAV_SECTIONS } from "#lib/constants/navigation.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { canSeeDuration, mtssView } from "#lib/utils/mtss.ts";
import { visibleNavSections } from "#lib/utils/navigation.ts";

const READER = [Permission.USE, Permission.MTSS_READ];
const WRITER = [...READER, Permission.MTSS_WRITE];
const MANAGER = [...READER, Permission.MTSS_MANAGE];

describe("what MTSS opens on", () => {
  it.each([
    [[Permission.USE], null],
    [[Permission.USE, Permission.MTSS_WRITE], null],
    [READER, MtssView.STUDENTS],
    [WRITER, MtssView.STUDENTS],
    [MANAGER, MtssView.CLASSES],
    [[...MANAGER, Permission.MTSS_WRITE], MtssView.CLASSES],
  ])("for %j", (permissions, view) => {
    expect(mtssView(permissions)).toBe(view);
  });

  it("puts MTSS in the menu for whoever may read it", () => {
    const labels = (permissions: string[]) => visibleNavSections(permissions, NAV_SECTIONS).flatMap((section) => section.items.map((item) => item.label));

    expect(labels([Permission.USE])).not.toContain(NavLabel.MTSS);
    expect(labels(READER)).toContain(NavLabel.MTSS);
    expect(labels(MANAGER)).toContain(NavLabel.MTSS);
  });
});

describe("who sees how long a student has been in MTSS", () => {
  it.each([
    [[Permission.USE], false],
    [[Permission.USE, Permission.STUDENTS_READ_ALL], false],
    [READER, true],
    [MANAGER, true],
  ])("for %j", (permissions, seen) => {
    expect(canSeeDuration(permissions)).toBe(seen);
  });
});
