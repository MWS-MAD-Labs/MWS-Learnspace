import { describe, expect, it } from "vitest";
import { NavLabel } from "#lib/constants/copy.ts";
import { NAV_SECTIONS } from "#lib/constants/navigation.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { visibleNavSections } from "#lib/utils/navigation.ts";

// The rule in docs/rules.md: a menu item is only for people it concerns. Dashboard is for everyone, and Classes
// for every teacher (their own classes), so only those two may rest on plain access.
const OPEN_TO_ALL: readonly NavLabel[] = [NavLabel.DASHBOARD, NavLabel.CLASSES];
const labelsFor = (permissions: Permission[]) => visibleNavSections(permissions).flatMap((section) => section.items.map((item) => item.label));

describe("menu items are only for the people they concern", () => {
  it("lets no item beyond Dashboard and Classes rest on plain access", () => {
    const loose = NAV_SECTIONS.flatMap((section) => section.items).filter((item) => !OPEN_TO_ALL.includes(item.label) && (item.permission === Permission.USE || (Array.isArray(item.permission) && item.permission.includes(Permission.USE))));

    expect(loose.map((item) => item.label)).toEqual([]);
  });

  it("shows someone with plain access only Dashboard and Classes", () => {
    expect(labelsFor([Permission.USE])).toEqual([NavLabel.DASHBOARD, NavLabel.CLASSES]);
  });

  it("shows PC Students only to the mentor of a PC room", () => {
    expect(labelsFor([Permission.USE, Permission.REPORT_WRITE])).not.toContain(NavLabel.PC_STUDENTS);
    expect(labelsFor([Permission.USE, Permission.PC_MENTOR])).toContain(NavLabel.PC_STUDENTS);
  });

  it("shows IEP Narrative Texts only to who writes the IEP", () => {
    expect(labelsFor([Permission.USE])).not.toContain(NavLabel.NARRATIVE_TEXTS);
    expect(labelsFor([Permission.USE, Permission.REPORT_WRITE])).not.toContain(NavLabel.NARRATIVE_TEXTS);
    expect(labelsFor([Permission.USE, Permission.IEP_WRITE])).toContain(NavLabel.NARRATIVE_TEXTS);
  });
});
