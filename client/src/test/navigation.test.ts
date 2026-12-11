import { describe, expect, it } from "vitest";
import { NavLabel, NavSectionLabel } from "#lib/constants/copy.ts";
import { NavSectionId } from "#lib/constants/navigation.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { breadcrumbFor, initials, isActivePath, roleLabel, visibleNavSections } from "#lib/utils/navigation.ts";
import { OTHER_PERMISSION, testSections } from "./nav-fixtures.ts";

describe("visibleNavSections", () => {
  it("shows Dashboard and Classes to anyone with access, and nothing that is not theirs", () => {
    const sections = visibleNavSections([Permission.USE]);
    expect(sections.flatMap((section) => section.items.map((item) => item.label))).toEqual([NavLabel.DASHBOARD, NavLabel.CLASSES]);
  });

  it("shows IEP only with IEP read", () => {
    const labels = (permissions: string[]) => visibleNavSections(permissions).flatMap((section) => section.items.map((item) => item.label));
    expect(labels([Permission.USE])).not.toContain(NavLabel.IEP);
    expect(labels([Permission.USE, Permission.IEP_READ])).toContain(NavLabel.IEP);
  });

  it("shows Directory under Administration only with directory.read", () => {
    const sectionOf = (permissions: Permission[]) =>
      visibleNavSections(permissions).find((section) => section.items.some((item) => item.label === NavLabel.DIRECTORY))?.id;
    expect(sectionOf([Permission.USE])).toBeUndefined();
    expect(sectionOf([Permission.USE, Permission.STUDENTS_READ_ALL])).toBeUndefined();
    expect(sectionOf([Permission.USE, Permission.DIRECTORY_READ])).toBe(NavSectionId.ADMIN);
  });

  it("shows the MTSS Catalog under Administration only to an MTSS manager", () => {
    const sectionOf = (permissions: Permission[]) => visibleNavSections(permissions).find((section) => section.items.some((item) => item.label === NavLabel.MTSS_CATALOG))?.id;

    expect(sectionOf([Permission.USE])).toBeUndefined();
    expect(sectionOf([Permission.USE, Permission.MTSS_READ, Permission.MTSS_WRITE])).toBeUndefined();
    expect(sectionOf([Permission.USE, Permission.MTSS_MANAGE])).toBe(NavSectionId.ADMIN);
  });

  it("groups Observations and IEP under Special Education, apart from Learning", () => {
    const sectionOf = (permissions: Permission[], label: NavLabel) =>
      visibleNavSections(permissions).find((section) => section.items.some((item) => item.label === label))?.id;
    const all = [Permission.USE, Permission.IEP_READ, Permission.OBSERVATION_READ, Permission.ATTENDANCE_RECORD];
    expect(sectionOf(all, NavLabel.OBSERVATIONS)).toBe(NavSectionId.SPECIAL_EDUCATION);
    expect(sectionOf(all, NavLabel.IEP)).toBe(NavSectionId.SPECIAL_EDUCATION);
    expect(sectionOf(all, NavLabel.CLASSES)).toBe(NavSectionId.LEARNING);
    expect(sectionOf(all, NavLabel.ATTENDANCE_REQUESTS)).toBe(NavSectionId.LEARNING);
  });

  it("hides the Special Education group from someone with neither IEP nor observation access", () => {
    const ids = visibleNavSections([Permission.USE, Permission.ATTENDANCE_RECORD]).map((section) => section.id);
    expect(ids).not.toContain(NavSectionId.SPECIAL_EDUCATION);
  });

  it("has no separate Attendance menu, since attendance is part of Classes", () => {
    const labels = visibleNavSections([Permission.USE, Permission.ATTENDANCE_READ, Permission.ATTENDANCE_MANAGE]).flatMap((section) =>
      section.items.map((item) => item.label),
    );

    expect(labels).toEqual([NavLabel.DASHBOARD, NavLabel.CLASSES, NavLabel.ATTENDANCE_REQUESTS, NavLabel.HOLIDAYS, NavLabel.SCHOOL_HOURS]);
  });

  it("shows Family Portal, under Administration, only to someone who may read the setting", () => {
    const sectionOf = (permissions: Permission[]) =>
      visibleNavSections(permissions).find((section) => section.items.some((item) => item.label === NavLabel.FAMILY_PORTAL))?.id;

    expect(sectionOf([Permission.USE])).toBeUndefined();
    expect(sectionOf([Permission.USE, Permission.ATTENDANCE_MANAGE, Permission.IEP_APPROVE])).toBeUndefined();
    expect(sectionOf([Permission.USE, Permission.GUARDIAN_READ])).toBe(NavSectionId.ADMIN);
    expect(sectionOf([Permission.USE, Permission.GUARDIAN_READ, Permission.GUARDIAN_MANAGE])).toBe(NavSectionId.ADMIN);
  });

  it("shows School Holidays, under Administration, only to someone who manages attendance", () => {
    const sectionOf = (permissions: Permission[]) =>
      visibleNavSections(permissions).find((section) => section.items.some((item) => item.label === NavLabel.HOLIDAYS))?.id;

    expect(sectionOf([Permission.USE])).toBeUndefined();
    expect(sectionOf([Permission.USE, Permission.ATTENDANCE_READ])).toBeUndefined();
    expect(sectionOf([Permission.USE, Permission.AUDIT_READ])).toBeUndefined();
    expect(sectionOf([Permission.USE, Permission.ATTENDANCE_READ, Permission.ATTENDANCE_MANAGE])).toBe(NavSectionId.ADMIN);
  });

  it("shows the Observation Log, under Administration, next to the Audit Log and for the same permission", () => {
    const sectionOf = (permissions: Permission[]) =>
      visibleNavSections(permissions).find((section) => section.items.some((item) => item.label === NavLabel.OBSERVATION_LOG))?.id;

    expect(sectionOf([Permission.USE])).toBeUndefined();
    expect(sectionOf([Permission.USE, Permission.OBSERVATION_READ, Permission.OBSERVATION_MANAGE])).toBeUndefined();
    expect(sectionOf([Permission.USE, Permission.AUDIT_READ])).toBe(NavSectionId.ADMIN);
  });

  it("shows School Hours, under Administration, next to School Holidays and for the same permission", () => {
    const sectionOf = (permissions: Permission[]) =>
      visibleNavSections(permissions).find((section) => section.items.some((item) => item.label === NavLabel.SCHOOL_HOURS))?.id;

    expect(sectionOf([Permission.USE])).toBeUndefined();
    expect(sectionOf([Permission.USE, Permission.ATTENDANCE_READ])).toBeUndefined();
    expect(sectionOf([Permission.USE, Permission.ATTENDANCE_READ, Permission.ATTENDANCE_MANAGE])).toBe(NavSectionId.ADMIN);
  });

  it("shows Report Subjects, under Administration, only to whoever manages the reports", () => {
    const sectionOf = (permissions: Permission[]) =>
      visibleNavSections(permissions).find((section) => section.items.some((item) => item.label === NavLabel.REPORT_SUBJECTS))?.id;

    expect(sectionOf([Permission.USE])).toBeUndefined();
    expect(sectionOf([Permission.USE, Permission.REPORT_READ, Permission.REPORT_WRITE])).toBeUndefined();
    expect(sectionOf([Permission.USE, Permission.REPORT_READ, Permission.REPORT_MANAGE])).toBe(NavSectionId.ADMIN);
  });

  it("shows Class Report Review to whoever reviews the class reports at either stage", () => {
    const has = (permissions: Permission[]) =>
      visibleNavSections(permissions).some((section) => section.items.some((item) => item.label === NavLabel.CLASS_REPORT_REVIEW));

    expect(has([Permission.USE])).toBe(false);
    expect(has([Permission.USE, Permission.REPORT_READ, Permission.REPORT_WRITE])).toBe(false);
    expect(has([Permission.USE, Permission.REPORT_MANAGE])).toBe(true);
    expect(has([Permission.USE, Permission.REPORT_APPROVE])).toBe(true);
  });


  it("shows Observations to anyone who may read or record them, and not to a manager alone", () => {
    const has = (permissions: Permission[]) =>
      visibleNavSections(permissions).some((section) => section.items.some((item) => item.label === NavLabel.OBSERVATIONS));

    expect(has([Permission.USE])).toBe(false);
    expect(has([Permission.USE, Permission.OBSERVATION_MANAGE])).toBe(false);
    expect(has([Permission.USE, Permission.OBSERVATION_READ])).toBe(true);
    expect(has([Permission.USE, Permission.OBSERVATION_RECORD])).toBe(true);
  });

  it("shows Audit Log, under Administration, only to someone holding the audit permission", () => {
    const sectionOf = (permissions: Permission[]) =>
      visibleNavSections(permissions).find((section) => section.items.some((item) => item.label === NavLabel.AUDIT_LOG))?.id;

    expect(sectionOf([Permission.USE])).toBeUndefined();
    // Correcting attendance everywhere does not open the log.
    expect(sectionOf([Permission.USE, Permission.ATTENDANCE_READ, Permission.ATTENDANCE_MANAGE])).toBeUndefined();
    expect(sectionOf([Permission.USE, Permission.AUDIT_READ])).toBe(NavSectionId.ADMIN);
  });

  it("drops items without permission and sections left empty", () => {
    expect(visibleNavSections([Permission.USE], testSections).map((section) => section.id)).toEqual([NavSectionId.MAIN]);
  });

  it("keeps every section the user may open", () => {
    expect(visibleNavSections([Permission.USE, OTHER_PERMISSION], testSections)).toHaveLength(2);
  });

  it("shows nothing without permissions", () => {
    expect(visibleNavSections([], testSections)).toEqual([]);
  });
});

describe("isActivePath", () => {
  it.each([
    ["/", "/", true],
    ["/journeys", "/", false],
    ["/journeys", "/journeys", true],
    ["/journeys/new", "/journeys", true],
    ["/journeys-old", "/journeys", false],
  ])("isActivePath(%s, %s) is %s", (current, href, expected) => {
    expect(isActivePath(current, href)).toBe(expected);
  });
});

describe("initials", () => {
  it.each([
    ["dummystaff@millennia21.id", "DU"],
    ["ana.putri@millennia21.id", "AP"],
    ["budi_santoso-wijaya@millennia21.id", "BS"],
    ["a@millennia21.id", "A"],
    ["Ana Putri", "AP"],
    ["Budi Santoso Wijaya", "BS"],
    ["  Ana   Putri ", "AP"],
  ])("initials(%s) is %s", (email, expected) => {
    expect(initials(email)).toBe(expected);
  });
});

describe("breadcrumbFor", () => {
  it("names the group and the item that cover the page, sub pages included", () => {
    expect(breadcrumbFor("/classes/abc/narrative")).toEqual({ section: NavSectionLabel.LEARNING, page: NavLabel.CLASSES });
    expect(breadcrumbFor("/directory")).toEqual({ section: NavSectionLabel.ADMIN, page: NavLabel.DIRECTORY });
  });

  it("gives Dashboard alone, since it has no group", () => {
    expect(breadcrumbFor("/")).toEqual({ section: null, page: NavLabel.DASHBOARD });
  });

  it("gives nothing for a page outside the menu", () => {
    expect(breadcrumbFor("/nowhere")).toBeNull();
  });
});

describe("roleLabel", () => {
  it("turns the role from the Hub into words", () => {
    expect(roleLabel("SUPER_ADMIN")).toBe("Super Admin");
    expect(roleLabel("TEACHER")).toBe("Teacher");
  });
});
