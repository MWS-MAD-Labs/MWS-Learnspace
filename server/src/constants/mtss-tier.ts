import { MtssFrequency, MtssTier } from "../generated/prisma/client";

// What each tier asks of an intervention. Tier 1 is light, Tier 2 targets a known gap, Tier 3 is intensive.
export type TierRule = {
  // Weeks an intervention may last, as chosen when it starts.
  durations: readonly number[];
  // How often a check-in may be due. Tier 3 asks for the most.
  frequencies: readonly MtssFrequency[];
  // Whether a baseline and a target are required (Tier 1 may leave them out, but not half of them).
  needsMeasure: boolean;
  minStrategies: number;
  needsSafetyScreen: boolean;
  // Check-ins that were done, before the goal can be called met.
  minCheckInsForGoalMet: number;
};

export const TIER_RULES: Record<MtssTier, TierRule> = {
  [MtssTier.TIER_1]: {
    durations: [2, 4, 6],
    frequencies: [MtssFrequency.BIWEEKLY, MtssFrequency.WEEKLY, MtssFrequency.TWICE_WEEKLY],
    needsMeasure: false,
    minStrategies: 0,
    needsSafetyScreen: false,
    minCheckInsForGoalMet: 1,
  },
  [MtssTier.TIER_2]: {
    durations: [6, 8],
    frequencies: [MtssFrequency.WEEKLY, MtssFrequency.TWICE_WEEKLY],
    needsMeasure: true,
    minStrategies: 1,
    needsSafetyScreen: true,
    minCheckInsForGoalMet: 3,
  },
  [MtssTier.TIER_3]: {
    durations: [4, 6],
    frequencies: [MtssFrequency.TWICE_WEEKLY, MtssFrequency.DAILY],
    needsMeasure: true,
    minStrategies: 1,
    needsSafetyScreen: true,
    minCheckInsForGoalMet: 4,
  },
};

export const MAX_STRATEGIES_PER_INTERVENTION = 3;

// A custom schedule leaves the tier's durations: any whole number of weeks up to this, and a start date up to this many days
// back for an intervention that began before it was entered.
export const CUSTOM_SCHEDULE_MAX_WEEKS = 12;
export const CUSTOM_SCHEDULE_BACKDATE_DAYS = 30;

// Days between two check-ins for each frequency. Twice a week is every four days.
export const FREQUENCY_DAYS: Record<MtssFrequency, number> = {
  [MtssFrequency.BIWEEKLY]: 14,
  [MtssFrequency.WEEKLY]: 7,
  [MtssFrequency.TWICE_WEEKLY]: 4,
  [MtssFrequency.DAILY]: 1,
};

// A check-in may be written for today or this many days back, and changed by its author within the same time.
export const CHECK_IN_BACKDATE_DAYS = 7;
