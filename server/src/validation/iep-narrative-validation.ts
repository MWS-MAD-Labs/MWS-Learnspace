import { z } from "zod";
import { IepNarrativeMessage } from "../constants/iep";
import { LIMITS } from "../constants/limits";

const score = () => z.coerce.number({ error: IepNarrativeMessage.INVALID_SCORE }).int(IepNarrativeMessage.INVALID_SCORE).min(1, IepNarrativeMessage.INVALID_SCORE).max(5, IepNarrativeMessage.INVALID_SCORE);

export class IepNarrativeValidation {
  static readonly PARAMS = z.object({ score: score() }).strict();
  // The version is given when the text is changed, and left out when it is written for the first time.
  static readonly SAVE = z.object({ text: z.string().trim().min(1).max(LIMITS.IEP_NARRATIVE_TEMPLATE_MAX), expected_version: z.number().int().min(1).optional() }).strict();
}

export type IepNarrativeSaveRequest = z.infer<typeof IepNarrativeValidation.SAVE>;
