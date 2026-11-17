import { MtssCaseStatus, MtssDecisionType, MtssTier } from "../generated/prisma/client";

export type MtssDecisionResult = { tier: MtssTier | null; status: MtssCaseStatus };

// Where a decision leaves a case, from the tier it is at now (null: not decided yet). Null when the decision does not fit that tier.
//   Continue Tier 1 and Start Targeted come from no tier or Tier 1; Intensify from no tier, Tier 1 or Tier 2;
//   Change Support and Fade from Tier 2 or Tier 3; Close from anywhere.
export function decisionResult(type: MtssDecisionType, tier: MtssTier | null): MtssDecisionResult | null {
  switch (type) {
    case MtssDecisionType.CONTINUE_TIER_1:
      return tier === null || tier === MtssTier.TIER_1 ? { tier: MtssTier.TIER_1, status: MtssCaseStatus.MONITORING } : null;
    case MtssDecisionType.START_TARGETED:
      return tier === null || tier === MtssTier.TIER_1 ? { tier: MtssTier.TIER_2, status: MtssCaseStatus.PLANNING } : null;
    case MtssDecisionType.CHANGE_SUPPORT:
      return tier === MtssTier.TIER_2 || tier === MtssTier.TIER_3 ? { tier, status: MtssCaseStatus.PLANNING } : null;
    case MtssDecisionType.INTENSIFY:
      return tier === null || tier === MtssTier.TIER_1 || tier === MtssTier.TIER_2 ? { tier: MtssTier.TIER_3, status: MtssCaseStatus.PLANNING } : null;
    case MtssDecisionType.FADE:
      if (tier === MtssTier.TIER_3) return { tier: MtssTier.TIER_2, status: MtssCaseStatus.MONITORING };
      if (tier === MtssTier.TIER_2) return { tier: MtssTier.TIER_1, status: MtssCaseStatus.MONITORING };
      return null;
    case MtssDecisionType.CLOSE:
      return { tier, status: MtssCaseStatus.CLOSED };
  }
}
