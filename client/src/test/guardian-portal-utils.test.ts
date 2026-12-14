import { describe, expect, it } from "vitest";
import { FamilyPortalText, PeriodStateLabel } from "#lib/constants/copy.ts";
import { GuardianAccessMode, PortalPeriodState } from "#lib/constants/guardian-portal.ts";
import {
  NO_LIMIT,
  PERIOD_STATE_LABEL,
  PeriodColumn,
  emptyPeriodForm,
  hasPeriodErrors,
  periodCell,
  portalEyebrow,
  showsPeriods,
  periodRowClass,
  periodErrors,
  periodFormOf,
  readingChoice,
  readingDaysOf,
  readingOptionsFor,
  sessionChoice,
  sessionOptionsFor,
  toPeriodBody,
  type PeriodForm,
} from "#lib/utils/guardian-portal.ts";
import { OTHER_PERIOD_ID, periodFixture } from "./guardian-portal-fixtures.ts";

const valid = (over: Partial<PeriodForm> = {}): PeriodForm => ({ id: null, name: "Reports for November", opens: "2026-11-26", closes: "2026-11-30", due: "2026-11-24", coversFrom: "", coversTo: "", ...over });

describe("the choices of the portal", () => {
  it("turns a setting into the value of its select and back", () => {
    expect(sessionChoice(24)).toBe("24");
    expect(readingChoice(30)).toBe("30");
    expect(readingChoice(null)).toBe(NO_LIMIT);
    expect(readingDaysOf("90")).toBe(90);
    expect(readingDaysOf(NO_LIMIT)).toBeNull();
  });

  it("still shows a number that is not one of the choices", () => {
    expect(sessionOptionsFor(12).map((option) => option.label)).toEqual(["1 hour", "12 hours", "1 day", "7 days"]);
    expect(sessionOptionsFor(5).at(-1)).toEqual({ value: "5", label: "5 hours" });
    expect(readingOptionsFor(null).map((option) => option.label)).toEqual(["30 days", "90 days", "No limit"]);
    expect(readingOptionsFor(45)[0]).toEqual({ value: "45", label: "45 days" });
  });
});

describe("the portal above its title", () => {
  it("says it is closed, or open with the period open now, else the next one", () => {
    const open = periodFixture({ state: PortalPeriodState.OPEN });
    const next = periodFixture({ name: "Semester 1 Report", state: PortalPeriodState.UPCOMING, opens_on: "2027-01-11" });
    const periods = GuardianAccessMode.PERIODS;
    expect(portalEyebrow(false, periods, [open])).toBe(FamilyPortalText.STATUS_CLOSED);
    expect(portalEyebrow(true, periods, [next, open])).toBe("Open · Reports for October until Fri, 30 Oct 2026");
    expect(portalEyebrow(true, periods, [next])).toBe("Closed · Semester 1 Report opens Mon, 11 Jan 2027");
    expect(portalEyebrow(true, periods, [])).toBe(FamilyPortalText.STATUS_CLOSED);
    expect(portalEyebrow(true, GuardianAccessMode.ALWAYS, [])).toBe(FamilyPortalText.STATUS_OPEN);
    expect(portalEyebrow(false, GuardianAccessMode.ALWAYS, [])).toBe(FamilyPortalText.STATUS_CLOSED);
    expect(showsPeriods(GuardianAccessMode.ALWAYS)).toBe(false);
    expect(showsPeriods(GuardianAccessMode.PERIODS)).toBe(true);
    expect(periodRowClass(periodFixture({ state: PortalPeriodState.CLOSED }))).toBe("past");
    expect(periodRowClass(open)).toBeUndefined();
  });
});

describe("the periods", () => {
  it("writes a day with its weekday and year, and names the cells", () => {
    const period = periodFixture();
    expect([PeriodColumn.NAME, PeriodColumn.OPENS, PeriodColumn.CLOSES, PeriodColumn.DUE].map((key) => periodCell(period, key))).toEqual(["Reports for October", "Mon, 26 Oct 2026", "Fri, 30 Oct 2026", "Sat, 24 Oct 2026"]);
    expect(PERIOD_STATE_LABEL[PortalPeriodState.OPEN]).toBe(PeriodStateLabel.OPEN);
  });

  it("makes the form of a period and sends it back, with nothing covered as null", () => {
    const form = periodFormOf(periodFixture({ covers_from: "2026-10-01", covers_to: "2026-10-23" }));

    expect(form).toMatchObject({ id: periodFixture().id, coversFrom: "2026-10-01", coversTo: "2026-10-23" });
    expect(toPeriodBody(form)).toEqual({ name: "Reports for October", opens_on: "2026-10-26", closes_on: "2026-10-30", fill_deadline: "2026-10-24", covers_from: "2026-10-01", covers_to: "2026-10-23" });
    expect(toPeriodBody(valid({ name: "  Reports  " }))).toMatchObject({ name: "Reports", covers_from: null, covers_to: null });
    expect(emptyPeriodForm()).toMatchObject({ id: null, name: "", opens: "" });
  });

  it("finds nothing wrong with a period that works", () => {
    expect(hasPeriodErrors(periodErrors(valid(), []))).toBe(false);
    expect(hasPeriodErrors(periodErrors(valid({ coversFrom: "2026-11-01", coversTo: "2026-11-23" }), []))).toBe(false);
  });

  it("asks for a name and the three days", () => {
    const errors = periodErrors(emptyPeriodForm(), []);

    expect(errors).toMatchObject({ name: FamilyPortalText.NAME_REQUIRED, opens: FamilyPortalText.DATE_REQUIRED, closes: FamilyPortalText.DATE_REQUIRED, due: FamilyPortalText.DATE_REQUIRED });
  });

  it("holds to the order of the days and the length of a period", () => {
    expect(periodErrors(valid({ closes: "2026-11-25" }), []).closes).toBe(FamilyPortalText.DATE_ORDER);
    expect(periodErrors(valid({ opens: "2026-11-01", closes: "2027-01-31" }), []).closes).toBe(FamilyPortalText.TOO_LONG);
    expect(periodErrors(valid({ due: "2026-11-26" }), []).due).toBe(FamilyPortalText.DUE_ORDER);
    expect(periodErrors(valid({ due: "2026-11-27" }), []).due).toBe(FamilyPortalText.DUE_ORDER);
  });

  it("asks for both days covered or neither, in order, and ending by the deadline", () => {
    expect(periodErrors(valid({ coversFrom: "2026-11-01" }), []).covers).toBe(FamilyPortalText.COVERS_TOGETHER);
    expect(periodErrors(valid({ coversFrom: "2026-11-20", coversTo: "2026-11-10" }), []).covers).toBe(FamilyPortalText.COVERS_ORDER);
    expect(periodErrors(valid({ coversFrom: "2026-11-01", coversTo: "2026-11-25" }), []).covers).toBe(FamilyPortalText.COVERS_DEADLINE);
  });

  it("refuses a period that shares a day with another, but not with itself", () => {
    const other = periodFixture({ id: OTHER_PERIOD_ID, opens_on: "2026-11-28", closes_on: "2026-12-02", fill_deadline: "2026-11-26" });

    expect(periodErrors(valid(), [other]).closes).toBe(FamilyPortalText.OVERLAP);
    expect(periodErrors(valid({ id: OTHER_PERIOD_ID }), [other]).closes).toBeUndefined();
    expect(periodErrors(valid({ closes: "2026-11-27" }), [other]).closes).toBeUndefined();
  });
});
