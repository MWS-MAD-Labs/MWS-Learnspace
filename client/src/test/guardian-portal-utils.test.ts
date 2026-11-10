import { describe, expect, it } from "vitest";
import { FamilyPortalText } from "#lib/constants/copy.ts";
import { PortalDay } from "#lib/constants/guardian-portal.ts";
import { hasPortalErrors, lastChanged, portalErrors, portalFormOf, portalSummary, toPortalBody, type PortalForm } from "#lib/utils/guardian-portal.ts";
import { portalFixture } from "./guardian-portal-fixtures.ts";

const form = (over: Partial<PortalForm> = {}): PortalForm => ({ ...portalFormOf(portalFixture()), ...over });

describe("the form of the family portal", () => {
  it("is made of the setting, with no limit when the reading period has none", () => {
    expect(portalFormOf(portalFixture({ report_days: null }))).toMatchObject({ noLimit: true, reportDays: "", opens: "06:00", closes: "21:00", sessionHours: "12" });
    expect(portalFormOf(portalFixture({ report_days: 30 }))).toMatchObject({ noLimit: false, reportDays: "30" });
  });

  it("is sent as the setting, the days in the order of the week and no limit as null", () => {
    const body = toPortalBody(form({ days: [PortalDay.SUNDAY, PortalDay.MONDAY], noLimit: true, reportDays: "99", sessionHours: "24" }));

    expect(body).toEqual({ is_open: true, open_time: "06:00", close_time: "21:00", days: [PortalDay.MONDAY, PortalDay.SUNDAY], report_days: null, session_hours: 24 });
    expect(toPortalBody(form({ noLimit: false, reportDays: "45" })).report_days).toBe(45);
  });

  it("finds nothing wrong with a setting that works", () => {
    expect(hasPortalErrors(portalErrors(form()))).toBe(false);
  });

  it("asks for a day, for times in order, and for numbers inside the limits", () => {
    expect(portalErrors(form({ days: [] })).days).toBe(FamilyPortalText.DAYS_REQUIRED);
    expect(portalErrors(form({ opens: "" })).opens).toBe(FamilyPortalText.TIME_REQUIRED);
    expect(portalErrors(form({ opens: "21:00", closes: "06:00" })).closes).toBe(FamilyPortalText.TIME_ORDER);
    expect(portalErrors(form({ opens: "06:00", closes: "06:00" })).closes).toBe(FamilyPortalText.TIME_ORDER);
    expect(portalErrors(form({ noLimit: false, reportDays: "0" })).reportDays).toBe(FamilyPortalText.REPORT_DAYS_INVALID);
    expect(portalErrors(form({ noLimit: false, reportDays: "366" })).reportDays).toBe(FamilyPortalText.REPORT_DAYS_INVALID);
    expect(portalErrors(form({ noLimit: true, reportDays: "" })).reportDays).toBeUndefined();
    expect(portalErrors(form({ sessionHours: "0" })).sessionHours).toBe(FamilyPortalText.SESSION_INVALID);
    expect(portalErrors(form({ sessionHours: "169" })).sessionHours).toBe(FamilyPortalText.SESSION_INVALID);
    expect(portalErrors(form({ sessionHours: "" })).sessionHours).toBe(FamilyPortalText.SESSION_INVALID);
  });

  it("says the setting in words, and who changed it last", () => {
    const lines = portalSummary(portalFixture({ days: [PortalDay.MONDAY, PortalDay.TUESDAY], report_days: null }));

    expect(lines.map((line) => [line.label, line.value])).toEqual([
      ["Portal Open", "Yes"],
      ["Days Open", "Monday, Tuesday"],
      ["Opens At", "06:00"],
      ["Closes At", "21:00"],
      ["Reading Period (Days)", "No Limit"],
      ["Sign-in Length (Hours)", "12"],
    ]);
    expect(lastChanged(portalFixture({ updated_by: "sari@school.id", updated_at: "2026-11-12T03:00:00.000Z" }))).toBe("Last changed by sari@school.id, 12 Nov");
    expect(lastChanged(portalFixture({ updated_by: null }))).toBe("Not changed yet.");
  });
});
