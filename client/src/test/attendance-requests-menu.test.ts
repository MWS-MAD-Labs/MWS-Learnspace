import { describe, expect, it } from "vitest";
import { NavLabel } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { visibleNavSections } from "#lib/utils/navigation.ts";

const labelsFor = (permissions: Permission[]) => visibleNavSections(permissions).flatMap((section) => section.items.map((item) => item.label));

describe("the Attendance Requests menu item", () => {
  it.each([[Permission.ATTENDANCE_RECORD], [Permission.ATTENDANCE_MANAGE], [Permission.ATTENDANCE_APPROVE]])("is shown to the holder of %s", (part) => {
    expect(labelsFor([Permission.USE, part])).toContain(NavLabel.ATTENDANCE_REQUESTS);
  });

  it.each([[Permission.ATTENDANCE_READ], [Permission.STUDENTS_READ_ALL], [Permission.AUDIT_READ], [Permission.OBSERVATION_MANAGE], [Permission.OBSERVATION_RECORD]])(
    "is not shown to the holder of only %s",
    (outside) => {
      expect(labelsFor([Permission.USE, outside])).not.toContain(NavLabel.ATTENDANCE_REQUESTS);
    },
  );
});
