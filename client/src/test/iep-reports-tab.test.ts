import { isRedirect } from "@sveltejs/kit";
import { describe, expect, it } from "vitest";
import { load } from "../routes/(app)/iep/(overview)/reports/+page.ts";

const target = (search: string) => {
  try {
    return load({ url: new URL(`http://app.test/iep/reports${search}`) });
  } catch (thrown) {
    return isRedirect(thrown) ? [thrown.status, thrown.location] : thrown;
  }
};

describe("the old address of the reports of the IEP", () => {
  it("goes to the IEP tab of Reports, on the kind and the period it names", () => {
    expect(target("?kind=MONTHLY&period=2026-12-01")).toEqual([307, "/reports/iep?kind=IEP_MONTHLY&month=2026-12"]);
    expect(target("")).toEqual([307, "/reports/iep?kind=IEP_WEEKLY"]);
  });
});
