import { AccessDecision, AccessDenialReason } from "../constants/auth";
import { centralClient } from "../lib/central";
import { env } from "../lib/env";
import { logger } from "../lib/logger";
import type { AccessResult } from "../model/auth-model";
import { Permission, permissions } from "../permissions";
import { AuthValidation, type EntitlementData } from "../validation/auth-validation";

const denied = (reason: AccessDenialReason): AccessResult => ({ decision: AccessDecision.DENIED, reason });

function checkEntitlement(personId: string, entitlement: EntitlementData): AccessResult {
  if (!entitlement.is_active) return denied(AccessDenialReason.ENTITLEMENT_INACTIVE);
  if (entitlement.person_id !== personId) return denied(AccessDenialReason.PERSON_MISMATCH);
  if (entitlement.application_id !== env.HUB_SSO_APP_ID) {
    return denied(AccessDenialReason.APPLICATION_MISMATCH);
  }
  if (env.CENTRAL_ORGANIZATION_ID && entitlement.organization_id !== env.CENTRAL_ORGANIZATION_ID) {
    return denied(AccessDenialReason.ORGANIZATION_MISMATCH);
  }

  // Keys the manifest does not list grant nothing, so they are not kept.
  const known = entitlement.permissions.filter((key) => permissions.has(key));
  if (!known.includes(Permission.USE)) return denied(AccessDenialReason.MISSING_USE_PERMISSION);

  return {
    decision: AccessDecision.ALLOWED,
    role: entitlement.role,
    permissions: known,
    version: entitlement.version,
  };
}

export class EntitlementService {
  static async resolve(personId: string): Promise<AccessResult> {
    let raw: unknown;
    try {
      raw = await centralClient.lookupApplicationEntitlement({
        person_id: personId,
        application_id: env.HUB_SSO_APP_ID,
      });
    } catch (error) {
      logger.error("Central entitlement lookup failed", { personId, error: String(error) });
      return { decision: AccessDecision.UNAVAILABLE };
    }

    if (raw === null) return denied(AccessDenialReason.ENTITLEMENT_NOT_FOUND);

    const parsed = AuthValidation.ENTITLEMENT.safeParse(raw);
    if (!parsed.success) {
      logger.warn("Central entitlement is invalid", { personId, issues: parsed.error.issues });
      return denied(AccessDenialReason.INVALID_ENTITLEMENT);
    }

    return checkEntitlement(personId, parsed.data);
  }
}
