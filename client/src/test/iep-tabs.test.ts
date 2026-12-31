import { describe, expect, it } from "vitest";
import { IepProgramTabLabel } from "#lib/constants/copy.ts";
import { IepPlanStatus, IepReportType } from "#lib/constants/iep.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { IepStepText, IepTabLabel } from "#lib/constants/copy.ts";
import { canOpenNarrativeTexts, visibleIepTabs, visibleStudentTabs } from "#lib/utils/iep-tabs.ts";
import { iepMonthlyRoute, iepPlanIepRoute, iepStudentReportsRoute, iepStudentRoute, iepWeeklyRoute } from "#lib/constants/routes.ts";
import { anyPlanIepApproved, lockedRedirect, overviewNext, waitingSemester } from "#lib/utils/iep.ts";
import { IEP_STUDENT_ID, iepDesign } from "./iep-fixtures.ts";
import { reportItem } from "./iep-report-fixtures.ts";
import { NarrativeView, filterByName, oldListTarget, parseKind, parseView, periodRailRows, pickPeriod } from "#lib/utils/iep-period-reports.ts";

const labels = (permissions: string[]) => visibleIepTabs(permissions).map((tab) => tab.label);

describe("the tabs of the IEP page", () => {
  it.each([
    ["a person with no part in the IEP", [Permission.USE]],
    ["a teacher of classes", [Permission.USE, Permission.REPORT_READ]],
  ])("shows no tab to %s", (_who, permissions) => {
    expect(labels(permissions)).toEqual([]);
  });

  it.each([
    ["a reader", [Permission.USE, Permission.IEP_READ]],
  ])("shows the overview and the students to %s", (_who, permissions) => {
    expect(labels(permissions)).toEqual([IepProgramTabLabel.OVERVIEW, IepProgramTabLabel.STUDENTS]);
    expect(visibleIepTabs(permissions).map((tab) => tab.href)).toEqual(["/iep", "/iep/students"]);
  });

  it("has no Plan tab for anyone: the plan of a student is read in the page of the student", () => {
    for (const permissions of [[Permission.USE, Permission.IEP_READ, Permission.IEP_MANAGE], [Permission.USE, Permission.IEP_READ, Permission.IEP_WRITE]]) {
      expect(labels(permissions)).toEqual([IepProgramTabLabel.OVERVIEW, IepProgramTabLabel.STUDENTS]);
    }
  });

  it("opens the Narrative Texts for those who write the IEP only", () => {
    expect(canOpenNarrativeTexts([Permission.IEP_READ, Permission.IEP_WRITE])).toBe(true);
    expect(canOpenNarrativeTexts([Permission.IEP_READ, Permission.IEP_MANAGE])).toBe(false);
  });

  it("makes a row of the card of periods for each period, and finds students by part of the name", () => {
    expect(periodRailRows([{ period_start: "2026-11-01", period_end: "2026-11-30" }])).toMatchObject([{ month: "2026-11-01", hasPlan: true, stages: [] }]);
    const items = [reportItem({ student: { id: "a", full_name: "Alya Putri" } }), reportItem({ student: { id: "b", full_name: "Budi" } })];
    expect(filterByName(items, " AL ").map((item) => item.student.full_name)).toEqual(["Alya Putri"]);
    expect(filterByName(items, "")).toHaveLength(2);
  });

  it("reads the view of the Narrative tab: the awaiting list only exists for a reviewer", () => {
    expect(parseView("awaiting", true)).toBe(NarrativeView.AWAITING);
    expect(parseView("awaiting", false)).toBe(NarrativeView.PERIOD);
    expect(parseView(null, true)).toBe(NarrativeView.PERIOD);
  });

  it("sends the old address of a list to the IEP tab of Reports, a week or a month on its period", () => {
    expect(oldListTarget(IepReportType.MONTHLY, new URLSearchParams())).toBe("/reports/iep?kind=IEP_MONTHLY");
    expect(oldListTarget(IepReportType.MONTHLY, new URLSearchParams("period=2026-11-02"))).toBe("/reports/iep?kind=IEP_MONTHLY&month=2026-11");
    expect(oldListTarget(IepReportType.WEEKLY, new URLSearchParams("period=2026-11-02"))).toBe("/reports/iep?kind=IEP_WEEKLY&month=2026-11&week=2026-11-02");
    // Named by the first day of a semester, which is not the month their report is in.
    expect(oldListTarget(IepReportType.SEMESTER, new URLSearchParams("period=2026-07-01"))).toBe("/reports/iep?kind=IEP_SEMESTER");
    expect(oldListTarget(IepReportType.WEEKLY, new URLSearchParams("period=x"))).toBe("/reports/iep?kind=IEP_WEEKLY");
  });

  it("reads the kind of the address and picks the period asked for, else the newest", () => {
    expect(parseKind("SEMESTER")).toBe("SEMESTER");
    expect(parseKind("nope")).toBe("WEEKLY");
    const periods = [{ period_start: "2026-11-01" }, { period_start: "2026-10-01" }];
    expect(pickPeriod(periods, "2026-10-01")).toBe("2026-10-01");
    expect(pickPeriod(periods, "2000-01-01")).toBe("2026-11-01");
    expect(pickPeriod([], null)).toBe("");
  });
});

describe("the tabs of one student", () => {
  const studentLabels = (permissions: string[]) => visibleStudentTabs(permissions, IEP_STUDENT_ID).map((tab) => tab.label);

  it.each([
    ["the SE teacher", [Permission.USE, Permission.IEP_READ, Permission.IEP_WRITE]],
    ["the coordinator", [Permission.USE, Permission.IEP_READ, Permission.IEP_MANAGE]],
    ["a reader", [Permission.USE, Permission.IEP_READ]],
  ])("has the Plan IEP first, then each stretch of the IEP and the progress for %s", (_who, permissions) => {
    expect(studentLabels(permissions)).toEqual([IepTabLabel.PLAN_IEP, IepTabLabel.WEEKLY, IepTabLabel.MONTHLY, IepTabLabel.MID_SEMESTER, IepTabLabel.PROGRAM, IepTabLabel.PROGRESS]);
  });

  it("has no tab for a person who may not read the IEP", () => {
    expect(studentLabels([Permission.USE])).toEqual([]);
    expect(studentLabels([Permission.USE, Permission.IEP_WRITE])).toEqual([]);
  });
  it.each([
    ["the SE teacher", [Permission.USE, Permission.IEP_READ, Permission.IEP_WRITE]],
    ["the coordinator", [Permission.USE, Permission.IEP_READ, Permission.IEP_MANAGE]],
    ["a reader", [Permission.USE, Permission.IEP_READ]],
  ])("shows the weeks and the reports with a lock for %s until the Plan IEP of the semester is approved", (_who, permissions) => {
    const locked = (approved: boolean) => visibleStudentTabs(permissions, IEP_STUDENT_ID, approved).filter((tab) => tab.locked).map((tab) => tab.label);
    expect(locked(false)).toEqual([IepTabLabel.WEEKLY, IepTabLabel.MONTHLY, IepTabLabel.MID_SEMESTER, IepTabLabel.PROGRAM]);
    expect(visibleStudentTabs(permissions, IEP_STUDENT_ID, false).find((tab) => tab.locked)?.title).toBe(IepTabLabel.LOCKED);
    expect(locked(true)).toEqual([]);
  });

  it("sends an address under a locked tab, or a report, to the Plan IEP, and leaves the open tabs where they are", () => {
    const tabs = visibleStudentTabs([Permission.USE, Permission.IEP_READ], IEP_STUDENT_ID, false);
    const planIep = iepPlanIepRoute(IEP_STUDENT_ID);
    expect(lockedRedirect(iepWeeklyRoute(IEP_STUDENT_ID), tabs, IEP_STUDENT_ID)).toBe(planIep);
    expect(lockedRedirect(`${iepMonthlyRoute(IEP_STUDENT_ID)}/x`, tabs, IEP_STUDENT_ID)).toBe(planIep);
    expect(lockedRedirect(`${iepStudentReportsRoute(IEP_STUDENT_ID)}/r1`, tabs, IEP_STUDENT_ID)).toBe(planIep);
    expect(lockedRedirect(planIep, tabs, IEP_STUDENT_ID)).toBeNull();
    expect(lockedRedirect(iepStudentRoute(IEP_STUDENT_ID), tabs, IEP_STUDENT_ID)).toBeNull();
    expect(lockedRedirect(iepWeeklyRoute(IEP_STUDENT_ID), visibleStudentTabs([Permission.USE, Permission.IEP_READ], IEP_STUDENT_ID, true), IEP_STUDENT_ID)).toBeNull();
  });
});

describe("the first day of a new semester", () => {
  const semesters = [
    { name: "Semester 1", start_date: "2026-07-01", end_date: "2026-12-30", approved: true },
    { name: "Semester 2", start_date: "2026-12-31", end_date: "2027-06-30", approved: false },
  ];

  it("keeps the tabs open once a semester was approved, and locks them while none is", () => {
    expect(anyPlanIepApproved({ plan_iep_semesters: semesters })).toBe(true);
    expect(anyPlanIepApproved({ plan_iep_semesters: semesters.map((semester) => ({ ...semester, approved: false })) })).toBe(false);
    expect(anyPlanIepApproved({ plan_iep_semesters: [] })).toBe(false);
  });

  it("names the semester a week waits for, and holds back no week of an approved one or outside them", () => {
    const design = { plan_iep_semesters: semesters };
    expect(waitingSemester(design, "2026-12-30")).toBeNull();
    expect(waitingSemester(design, "2026-12-31")).toBe("Semester 2");
    expect(waitingSemester(design, "2027-07-05")).toBeNull();
  });

  it("asks for the Plan IEP of the new semester, though the plan of the year is ready", () => {
    const design = iepDesign({ plan_status: IepPlanStatus.READY, plan_iep_approved: false, plan_iep_semesters: semesters });
    expect(overviewNext(design, null, false)).toMatchObject({ message: IepStepText.PLAN_IEP_FIRST, href: iepPlanIepRoute(IEP_STUDENT_ID) });
  });
});
