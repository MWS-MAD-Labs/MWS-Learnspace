import { z } from "zod";
import { LIMITS } from "../constants/limits";
import { centralClient } from "../lib/central";
import { logger } from "../lib/logger";

const NOT_FOUND = 404;
const PROFILE = z.object({
  unit_id: z.string().min(1).max(LIMITS.CENTRAL_ID_MAX),
  full_name: z.string().trim().min(1).max(LIMITS.MEMBER_NAME_MAX),
});

export type EmployeeProfile = { unitId: string; fullName: string };

// The unit on a person's Central employee profile. It limits what people without
// scope.organization can see, so a person who is not an employee has none.
export class EmployeeUnitService {
  // undefined: Central did not give a usable answer, so the caller keeps what it already knows.
  static async unitOf(personId: string): Promise<string | null | undefined> {
    const profile = await this.profileOf(personId);
    return profile === undefined ? undefined : profile?.unitId ?? null;
  }

  static async profileOf(personId: string): Promise<EmployeeProfile | null | undefined> {
    try {
      const profile = PROFILE.safeParse(await centralClient.lookupEmployee({ person_id: personId }));
      if (profile.success) return { unitId: profile.data.unit_id, fullName: profile.data.full_name };
      logger.warn("Central employee profile has no usable unit", { personId });
      return undefined;
    } catch (error) {
      if (error instanceof Error && "status" in error && error.status === NOT_FOUND) return null;
      logger.warn("Central employee lookup failed", { personId, error: String(error) });
      return undefined;
    }
  }
}
