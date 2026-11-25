import { z } from "zod";
import { LIMITS } from "#lib/constants/limits.ts";

// Shapes from docs/server/api-iep.md, "Narrative Summary per skor".
export const narrativeTemplateSchema = z.object({
  id: z.uuid(),
  score: z.number().int().min(1).max(5),
  title: z.string().min(1).max(LIMITS.IEP_NARRATIVE_TITLE_MAX),
  text: z.string().min(1).max(LIMITS.IEP_NARRATIVE_TEMPLATE_MAX),
  position: z.number().int(),
  is_active: z.boolean(),
  version: z.number().int().positive(),
});
export const narrativeTemplatesResponseSchema = z.object({ data: z.object({ items: z.array(narrativeTemplateSchema) }) });
export const narrativeTemplateResponseSchema = z.object({ data: narrativeTemplateSchema });

export type NarrativeTemplate = z.infer<typeof narrativeTemplateSchema>;

// The form checks what the server checks, with the same limits.
export const narrativeTemplateFormSchema = z.object({
  title: z.string().trim().min(1).max(LIMITS.IEP_NARRATIVE_TITLE_MAX),
  text: z.string().trim().min(1).max(LIMITS.IEP_NARRATIVE_TEMPLATE_MAX),
});
