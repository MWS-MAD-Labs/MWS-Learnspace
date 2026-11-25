import { z } from "zod";
import { LIMITS } from "#lib/constants/limits.ts";

// Shapes from docs/server/api-iep.md, "Narrative Summary per skor": one text for each score of the teacher.
export const narrativeTemplateSchema = z.object({
  score: z.number().int().min(1).max(5),
  text: z.string().min(1).max(LIMITS.IEP_NARRATIVE_TEMPLATE_MAX),
  version: z.number().int().positive(),
});
export const narrativeTemplatesResponseSchema = z.object({ data: z.object({ items: z.array(narrativeTemplateSchema) }) });
export const narrativeTemplateResponseSchema = z.object({ data: narrativeTemplateSchema });

export type NarrativeTemplate = z.infer<typeof narrativeTemplateSchema>;

// The form checks what the server checks, with the same limit.
export const narrativeTextSchema = z.string().trim().min(1).max(LIMITS.IEP_NARRATIVE_TEMPLATE_MAX);
