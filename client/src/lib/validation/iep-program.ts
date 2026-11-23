import { z } from "zod";
import { IepAdaptation, IepCatalogKind, IepConsentDecision, IepNeedBasis, IepProgramStatus, IepTeamRole } from "#lib/constants/iep-program.ts";
import { LIMITS } from "#lib/constants/limits.ts";

// Shapes from docs/server/api-iep-program.md.
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const label = z.string().min(1).max(LIMITS.IEP_PROGRAM_LABEL_MAX);
const text = z.string().max(LIMITS.IEP_PROGRAM_TEXT_MAX);
const labels = z.array(label).max(LIMITS.IEP_PROGRAM_ITEMS_MAX);

export const identitySchema = z.object({
  need_basis: z.enum(IepNeedBasis).nullable(),
  birth_date: date.nullable(),
  address: z.string().max(LIMITS.IEP_PROGRAM_ADDRESS_MAX),
  phone: z.string().max(LIMITS.IEP_PROGRAM_SHORT_MAX),
  placement: label.nullable(),
});
export const teamSchema = z.object({
  start_date: date.nullable(),
  members: z.array(z.object({ role: z.enum(IepTeamRole), name: z.string().min(1).max(LIMITS.IEP_PROGRAM_NAME_MAX), initialed: z.boolean() })).max(LIMITS.IEP_PROGRAM_TEAM_MAX),
});
export const performanceSchema = z.object({
  assessments: text,
  areas: z.array(z.object({ area: label, strengths: text, needs: text, impact: text })).max(LIMITS.IEP_PROGRAM_AREAS_MAX),
});
export const servicesSchema = z.object({
  subjects: z.array(z.object({ subject: label, adaptation: z.enum(IepAdaptation).nullable() })).max(LIMITS.IEP_PROGRAM_SUBJECTS_MAX),
  non_academic: z.object({
    duration: z.string().max(LIMITS.IEP_PROGRAM_SHORT_MAX),
    frequency: z.string().max(LIMITS.IEP_PROGRAM_SHORT_MAX),
    location: z.string().max(LIMITS.IEP_PROGRAM_LINE_MAX),
    items: z.array(z.object({ item: label, adaptation: z.enum(IepAdaptation).nullable() })).max(LIMITS.IEP_PROGRAM_ITEMS_MAX),
  }),
  accommodations: z.object({ instructional: labels, environment: labels, assessment: labels }),
});
export const goalsSchema = z.object({
  goals: z
    .array(
      z.object({
        id: z.uuid(),
        number: z.string(),
        area: label,
        statement: z.string().min(1).max(LIMITS.IEP_PROGRAM_TEXT_MAX),
        short_goals: z
          .array(
            z.object({
              id: z.uuid(),
              number: z.string(),
              statement: z.string().min(1).max(LIMITS.IEP_PROGRAM_TEXT_MAX),
              strategies: z.array(z.object({ title: z.string().min(1).max(LIMITS.IEP_PROGRAM_LINE_MAX), description: z.string().min(1).max(LIMITS.IEP_PROGRAM_TEXT_MAX) })).max(LIMITS.IEP_PROGRAM_STRATEGIES_MAX),
            }),
          )
          .max(LIMITS.IEP_PROGRAM_SHORT_GOALS_MAX),
      }),
    )
    .max(LIMITS.IEP_PROGRAM_GOALS_MAX),
  learning: z
    .array(z.object({ expectation: z.string().min(1).max(LIMITS.IEP_PROGRAM_TEXT_MAX), strategies: z.array(z.string().max(LIMITS.IEP_PROGRAM_LINE_MAX)).max(LIMITS.IEP_PROGRAM_ITEMS_MAX), assessments: z.array(z.string().max(LIMITS.IEP_PROGRAM_LINE_MAX)).max(LIMITS.IEP_PROGRAM_ITEMS_MAX) }))
    .max(LIMITS.IEP_PROGRAM_LEARNING_MAX),
});
export const scheduleSchema = z.object({
  services: z
    .array(
      z.object({
        name: z.string().min(1).max(LIMITS.IEP_PROGRAM_LABEL_MAX),
        time: z.string().max(LIMITS.IEP_PROGRAM_SHORT_MAX),
        duration: z.string().max(LIMITS.IEP_PROGRAM_SHORT_MAX),
        frequency: z.string().max(LIMITS.IEP_PROGRAM_SHORT_MAX),
        location: z.string().max(LIMITS.IEP_PROGRAM_LINE_MAX),
        focus: text,
      }),
    )
    .max(LIMITS.IEP_PROGRAM_SERVICES_MAX),
});
export const measuresSchema = z.object({ methods: labels, other: text, communication: labels });
export const homeSchema = z.object({ points: z.array(z.string().min(1).max(LIMITS.IEP_PROGRAM_TEXT_MAX)).max(LIMITS.IEP_PROGRAM_POINTS_MAX) });
export const consentSchema = z.object({ decision: z.enum(IepConsentDecision).nullable(), name: z.string().max(LIMITS.IEP_PROGRAM_NAME_MAX), date: date.nullable() });

export const programSchema = z.object({
  id: z.uuid(),
  student: z.object({ id: z.uuid(), nis: z.string().nullable(), full_name: z.string() }),
  semester: z.object({ id: z.uuid(), name: z.string(), start_date: date, end_date: date }),
  status: z.enum(IepProgramStatus),
  version: z.number().int().positive(),
  can_write: z.boolean(),
  can_manage: z.boolean(),
  can_record_consent: z.boolean(),
  content: z.object({
    IDENTITY: identitySchema,
    TEAM: teamSchema,
    PERFORMANCE: performanceSchema,
    SERVICES: servicesSchema,
    GOALS: goalsSchema,
    SCHEDULE: scheduleSchema,
    MEASURES: measuresSchema,
    HOME: homeSchema,
    CONSENT: consentSchema,
  }),
  submitted_at: z.string().nullable(),
  approved_at: z.string().nullable(),
  approved_by: z.string().nullable(),
  created_by: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const programResponseSchema = z.object({ data: programSchema });

export const programListResponseSchema = z.object({
  data: z.object({
    items: z.array(z.object({ id: z.uuid(), semester: z.object({ id: z.uuid(), name: z.string() }), status: z.enum(IepProgramStatus), version: z.number().int().positive(), updated_at: z.string() })),
    can_create: z.boolean(),
  }),
});

export const catalogItemSchema = z.object({ id: z.uuid(), kind: z.enum(IepCatalogKind), label: z.string(), position: z.number().int(), is_active: z.boolean(), version: z.number().int().positive() });
export const catalogResponseSchema = z.object({ data: z.object({ items: z.array(catalogItemSchema) }) });
export const catalogItemResponseSchema = z.object({ data: catalogItemSchema });

export type IepProgram = z.infer<typeof programSchema>;
export type IepProgramList = z.infer<typeof programListResponseSchema>["data"];
export type IepCatalogItem = z.infer<typeof catalogItemSchema>;
export type IepProgramContent = IepProgram["content"];

// What is sent for the goals: the same without the numbers the server counts, and with an id for a goal or a short term goal written now.
export const goalsPayloadSchema = z.object({
  goals: z
    .array(
      z.object({
        id: z.uuid(),
        area: label,
        statement: z.string().min(1).max(LIMITS.IEP_PROGRAM_TEXT_MAX),
        short_goals: z
          .array(
            z.object({
              id: z.uuid(),
              statement: z.string().min(1).max(LIMITS.IEP_PROGRAM_TEXT_MAX),
              strategies: z.array(z.object({ title: z.string().min(1).max(LIMITS.IEP_PROGRAM_LINE_MAX), description: z.string().min(1).max(LIMITS.IEP_PROGRAM_TEXT_MAX) })).max(LIMITS.IEP_PROGRAM_STRATEGIES_MAX),
            }),
          )
          .max(LIMITS.IEP_PROGRAM_SHORT_GOALS_MAX),
      }),
    )
    .max(LIMITS.IEP_PROGRAM_GOALS_MAX),
  learning: goalsSchema.shape.learning,
});
