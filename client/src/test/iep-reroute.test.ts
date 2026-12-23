import { describe, expect, it } from "vitest";
import { iepPageOf } from "../hooks.ts";
import { prettyAddress } from "#lib/utils/iep-address.ts";
import { iepPlanIepRoute } from "#lib/constants/routes.ts";

const ID = "5d2c0000-0000-4000-8000-000000000001";

describe("the old plan of a student", () => {
  it("leads to the Plan IEP, and so does the page where its goals were written", async () => {
    const { load } = await import("../routes/(app)/iep/students/[id]/plan/[...rest]/+page.ts");
    expect(() => load({ params: { id: ID } })).toThrow(expect.objectContaining({ status: 307, location: iepPlanIepRoute(ID) }));
  });
});

describe("the old page where a plan was marked ready", () => {
  it("leads to the Plan IEP, whose approval makes the plan ready", async () => {
    const { load } = await import("../routes/(app)/iep/review/[id]/+page.ts");
    expect(() => load({ params: { id: ID } })).toThrow(expect.objectContaining({ status: 307, location: iepPlanIepRoute(ID) }));
  });
});

describe("a student under the tab it is read from", () => {
  it.each([
    [`/iep/weekly/${ID}`, `/iep/students/${ID}/weekly`],
    [`/iep/plan/${ID}`, `/iep/students/${ID}/plan`],
    [`/iep/plan/${ID}/goal`, `/iep/students/${ID}/plan/goal`],
    [`/iep/monthly/${ID}/2026-11`, `/iep/students/${ID}/monthly/2026-11`],
    [`/iep/mid-semester/${ID}`, `/iep/students/${ID}/mid-semester`],
    [`/iep/semester/${ID}`, `/iep/students/${ID}/program`],
    [`/iep/plan-iep/${ID}`, `/iep/students/${ID}/plan-iep`],
    [`/iep/plan-iep/${ID}/view`, `/iep/students/${ID}/plan-iep/view`],
  ])("loads the page of %s", (pretty, page) => {
    expect(iepPageOf(pretty)).toBe(page);
  });

  it("leaves the lists of the tabs and every other address alone", () => {
    for (const path of ["/iep/weekly", "/iep/narrative/abc", "/iep/weekly/not-an-id", `/iep/students/${ID}/weekly`, "/classes/x"]) expect(iepPageOf(path)).toBeNull();
  });

  it("sends an old address of a page of the student to the one under its tab", () => {
    expect(prettyAddress(`/iep/students/${ID}/weekly`)).toBe(`/iep/weekly/${ID}`);
    expect(prettyAddress(`/iep/students/${ID}/program`)).toBe(`/iep/semester/${ID}`);
    expect(prettyAddress(`/iep/students/${ID}/plan-iep/view`)).toBe(`/iep/plan-iep/${ID}/view`);
    expect(prettyAddress(`/iep/students/${ID}`)).toBeNull();
    expect(prettyAddress(`/iep/students/${ID}/reports/r1`)).toBeNull();
  });
});
