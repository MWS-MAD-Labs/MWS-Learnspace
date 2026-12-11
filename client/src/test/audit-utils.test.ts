import { describe, expect, it } from "vitest";
import { AttendanceChangeKind } from "#lib/constants/attendance.ts";
import { AuditText, ClassText, RecapText } from "#lib/constants/copy.ts";
import { ALL_CLASSES, AuditColumn, auditCell, auditFilterProblem, auditFiltersChanged, auditParams, auditSlice, defaultAuditFilters } from "#lib/utils/audit.ts";
import { auditItem } from "./attendance-fixtures.ts";

const TODAY = "2026-11-02";
const filters = (overrides = {}) => ({ ...defaultAuditFilters(TODAY), ...overrides });

describe("defaultAuditFilters", () => {
  it("covers the last seven days, ending today, for every class and type", () => {
    expect(defaultAuditFilters(TODAY)).toEqual({ from: "2026-10-27", to: TODAY, classId: ALL_CLASSES, search: "", kind: AttendanceChangeKind.ALL });
  });
});

describe("auditFiltersChanged", () => {
  it("is false for the defaults and true when any filter differs", () => {
    expect(auditFiltersChanged(filters(), TODAY)).toBe(false);
    for (const change of [{ from: "2026-10-01" }, { to: "2026-10-30" }, { classId: "x" }, { search: "a" }, { kind: AttendanceChangeKind.SUBMITTED }]) {
      expect(auditFiltersChanged(filters(change), TODAY)).toBe(true);
    }
  });
});

describe("auditFilterProblem", () => {
  it.each([
    [{ from: "", to: TODAY }, AuditText.PICK_RANGE],
    [{ from: TODAY, to: "" }, AuditText.PICK_RANGE],
    [{ from: "2026-10-30", to: "2026-10-01" }, RecapText.RANGE_ORDER],
    [{ from: "2026-07-01", to: "2026-10-02" }, RecapText.RANGE_TOO_LONG],
  ])("explains %o", (range, message) => {
    expect(auditFilterProblem(range)).toBe(message);
  });

  it("accepts a range of exactly three months and a single day", () => {
    expect(auditFilterProblem({ from: "2026-07-01", to: "2026-10-01" })).toBeNull();
    expect(auditFilterProblem({ from: TODAY, to: TODAY })).toBeNull();
  });
});

describe("auditParams", () => {
  it("sends only what the user chose", () => {
    expect(auditParams(filters(), 1, 10)).toEqual({ from: "2026-10-27", to: TODAY, class_id: undefined, search: undefined, kind: undefined, page: "1", size: "10" });
  });

  it("sends a class, a trimmed user, and a type", () => {
    const params = auditParams(filters({ classId: "abc", search: "  admin ", kind: AttendanceChangeKind.CORRECTED }), 3, 50);

    expect(params).toMatchObject({ class_id: "abc", search: "admin", kind: "CORRECTED", page: "3", size: "50" });
  });

  it("leaves out a user that is only spaces", () => {
    expect(auditParams(filters({ search: "   " }), 1, 10).search).toBeUndefined();
  });
});

describe("auditSlice", () => {
  it("numbers the rows shown on the page", () => {
    expect(auditSlice({ page: 3, size: 10, total: 25, total_pages: 3 }, 5)).toEqual({ page: 3, totalPages: 3, total: 25, start: 21, end: 25 });
  });

  it("is zero when nothing is shown", () => {
    expect(auditSlice({ page: 1, size: 10, total: 0, total_pages: 1 }, 0)).toMatchObject({ start: 0, end: 0 });
  });
});

describe("auditCell", () => {
  const time = (iso: string) => `at ${iso}`;
  const item = auditItem();

  it.each([
    [AuditColumn.WHEN, "at 2026-10-30T03:00:00.000Z"],
    [AuditColumn.BY, "admin@millennia21.id"],
    [AuditColumn.KIND, "Corrected"],
    [AuditColumn.CLASS, "Class 1A"],
    [AuditColumn.STUDENT, "Ana"],
    [AuditColumn.DATE, "Fri, 30 Oct 2026"],
    [AuditColumn.FROM, ClassText.EMPTY_VALUE],
  ])("shows one value for %s", (key, expected) => {
    expect(auditCell(item, key, time)).toBe(expected);
  });

  it("prefers the actor name over the email", () => {
    expect(auditCell({ ...item, changed_by_name: "Admin User" }, AuditColumn.BY, time)).toBe("Admin User");
  });
});
