import { z } from "zod";
import { IepErrorMessage, IepNarrativeMessage } from "../constants/iep";
import { LIMITS } from "../constants/limits";

const id = () => z.uuid(IepErrorMessage.INVALID_ID);
const version = () => z.number().int().min(1);
const score = () => z.coerce.number({ error: IepNarrativeMessage.INVALID_SCORE }).int(IepNarrativeMessage.INVALID_SCORE).min(1, IepNarrativeMessage.INVALID_SCORE).max(5, IepNarrativeMessage.INVALID_SCORE);

export class IepNarrativeValidation {
  static readonly PARAMS = z.object({ id: id() }).strict();
  static readonly QUERY = z.object({ score: score().optional(), include_inactive: z.enum(["true", "false"]).optional() }).strict();
  static readonly CREATE = z
    .object({ score: z.number({ error: IepNarrativeMessage.INVALID_SCORE }).int(IepNarrativeMessage.INVALID_SCORE).min(1, IepNarrativeMessage.INVALID_SCORE).max(5, IepNarrativeMessage.INVALID_SCORE), title: z.string().trim().min(1).max(LIMITS.IEP_NARRATIVE_TITLE_MAX), text: z.string().trim().min(1).max(LIMITS.IEP_NARRATIVE_TEMPLATE_MAX) })
    .strict();
  static readonly UPDATE = z.object({ title: z.string().trim().min(1).max(LIMITS.IEP_NARRATIVE_TITLE_MAX), text: z.string().trim().min(1).max(LIMITS.IEP_NARRATIVE_TEMPLATE_MAX), expected_version: version() }).strict();
  static readonly ACTIVE = z.object({ is_active: z.boolean({ error: IepNarrativeMessage.INVALID_ACTIVE }), expected_version: version() }).strict();
}

export type IepNarrativeCreateRequest = z.infer<typeof IepNarrativeValidation.CREATE>;
export type IepNarrativeUpdateRequest = z.infer<typeof IepNarrativeValidation.UPDATE>;
export type IepNarrativeActiveRequest = z.infer<typeof IepNarrativeValidation.ACTIVE>;
