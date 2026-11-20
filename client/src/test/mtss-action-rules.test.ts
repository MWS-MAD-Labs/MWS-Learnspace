import { describe, expect, it } from "vitest";
import { MtssInterventionStatus } from "#lib/constants/mtss.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { hasActions, interventionActions } from "#lib/utils/mtss-action.ts";
import { intervention } from "./intervention-fixtures.ts";

const WRITER = [Permission.USE, Permission.MTSS_READ, Permission.MTSS_WRITE];
const MANAGER = [...WRITER, Permission.MTSS_MANAGE];
const as = (status: MtssInterventionStatus, can: boolean) => intervention({ status, can_edit: can, can_end: can });

describe("which changes an intervention offers the person", () => {
  it("offers pause and end, and not resume, to someone who may change a running intervention", () => {
    expect(interventionActions(as(MtssInterventionStatus.ACTIVE, true), WRITER)).toEqual({ pause: true, resume: false, edit: true, end: true, owner: false });
  });

  it("offers resume and end, and not pause, for a paused intervention", () => {
    expect(interventionActions(as(MtssInterventionStatus.PAUSED, true), WRITER)).toEqual({ pause: false, resume: true, edit: true, end: true, owner: false });
  });

  it("offers nothing for an intervention that has ended, not even to a manager", () => {
    const actions = interventionActions(as(MtssInterventionStatus.COMPLETED, true), MANAGER);

    expect(actions).toEqual({ pause: false, resume: false, edit: false, end: false, owner: false });
    expect(hasActions(actions)).toBe(false);
  });

  it("offers nothing to someone the server does not let change it", () => {
    for (const status of [MtssInterventionStatus.ACTIVE, MtssInterventionStatus.PAUSED]) {
      expect(hasActions(interventionActions(as(status, false), WRITER))).toBe(false);
    }
  });

  it("offers a new owner to a manager only, while the intervention runs or is paused", () => {
    expect(interventionActions(as(MtssInterventionStatus.ACTIVE, true), MANAGER).owner).toBe(true);
    expect(interventionActions(as(MtssInterventionStatus.PAUSED, true), MANAGER).owner).toBe(true);
    expect(interventionActions(as(MtssInterventionStatus.ACTIVE, true), WRITER).owner).toBe(false);
    expect(interventionActions(as(MtssInterventionStatus.ACTIVE, false), MANAGER).owner).toBe(true);
  });
});
