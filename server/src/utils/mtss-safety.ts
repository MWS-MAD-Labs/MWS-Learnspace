import { MtssSafetyOutcome } from "../generated/prisma/client";

export type MtssSafetyFacts = {
  immediate_danger: boolean;
  safeguarding: boolean;
  self_harm_or_threat: boolean;
  medical_concern: boolean;
  developmental_need: boolean;
  formal_request: boolean;
};

// Where the facts send a case. Danger, a safeguarding concern, self-harm or a threat, or a medical concern stop it: those need a
// formal pathway first. A developmental need or a formal request runs beside MTSS. Anything else is clear.
export function safetyOutcome(facts: MtssSafetyFacts): MtssSafetyOutcome {
  if (facts.immediate_danger || facts.safeguarding || facts.self_harm_or_threat || facts.medical_concern) {
    return MtssSafetyOutcome.STOP_AND_ESCALATE;
  }
  if (facts.developmental_need || facts.formal_request) return MtssSafetyOutcome.PARALLEL_FORMAL_PATHWAY;
  return MtssSafetyOutcome.CLEAR_FOR_MTSS;
}
