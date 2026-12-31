import { z } from "zod";
import { IepAdaptation, IepByTimetable, IepCatalogKind, IepConsentDecision, IepDurationUnit, IepFrequencyPeriod, IepNeedBasis, IepProgramNoteStatus, IepProgramSection, IepProgramStatus, IepTeamRole, IepWeekday } from "#lib/constants/iep-program.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { reviewStandSchema } from "./iep-report-narrative.ts";
import { Gender } from "#lib/constants/academic.ts";

// Shapes from docs/server/api-iep-program.md.
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const label = z.string().min(1).max(LIMITS.IEP_PROGRAM_LABEL_MAX);
const text = z.string().max(LIMITS.IEP_PROGRAM_TEXT_MAX);
const whole = (max: number) => z.number().int().min(1).max(max);
// "10 to 30 minutes" and "2 to 3 times per week": the second number is optional and not less than the first.
export const amountSchema = z
  .object({ from: whole(LIMITS.IEP_PROGRAM_AMOUNT_MAX), to: whole(LIMITS.IEP_PROGRAM_AMOUNT_MAX).nullable(), unit: z.enum(IepDurationUnit) })
  .refine((value) => value.to === null || value.to >= value.from);
export const rateSchema = z
  .object({ times_from: whole(LIMITS.IEP_PROGRAM_AMOUNT_MAX), times_to: whole(LIMITS.IEP_PROGRAM_AMOUNT_MAX).nullable(), every: whole(LIMITS.IEP_PROGRAM_EVERY_MAX), per: z.enum(IepFrequencyPeriod) })
  .refine((value) => value.times_to === null || value.times_to >= value.times_from);
const labels = z.array(label).max(LIMITS.IEP_PROGRAM_ITEMS_MAX);

// The identity and the team are read from Central (see the profile); only these are written.
export const identitySchema = z.object({ need_basis: z.enum(IepNeedBasis).nullable(), placement: label.nullable() });
// The team is read from Central and the IEP starts with the semester: nothing is written here.
export const teamSchema = z.object({});

const relationship = z.enum(["FATHER", "MOTHER", "GUARDIAN"]);
export const profileSchema = z.object({
  gender: z.enum(Gender),
  grade: z.string().nullable(),
  unit: z.string().nullable(),
  parents: z.array(z.object({ name: z.string(), relationship: relationship.nullable() })),
  birth_date: date.nullable(),
  age: z.object({ years: z.number().int().min(0), months: z.number().int().min(0).max(11) }).nullable(),
  address: z.string().nullable(),
  phone: z.string().nullable(),
  team: z.array(z.object({ role: z.enum(IepTeamRole), name: z.string().nullable(), relationship: relationship.nullable() })),
});
// As the school writes it: strengths, needs, and the impact on learning are three separate lists of areas.
export const performanceSchema = z.object({
  assessments: text,
  strengths: z.array(z.object({ area: label, text })).max(LIMITS.IEP_PROGRAM_AREAS_MAX),
  needs: z.array(z.object({ area: label, text })).max(LIMITS.IEP_PROGRAM_AREAS_MAX),
  impacts: z.array(z.object({ area: label, text })).max(LIMITS.IEP_PROGRAM_AREAS_MAX),
});
// What is written: every text of an area filled. A stored IEP from before may hold an empty one, so reading uses performanceSchema.
const filledText = z.string().trim().min(1).max(LIMITS.IEP_PROGRAM_TEXT_MAX);
const uniqueAreas = (items: { area: string }[]) => new Set(items.map((item) => item.area.toLowerCase())).size === items.length;
export const performancePayloadSchema = z.object({
  assessments: z.string().max(LIMITS.IEP_PROGRAM_LINE_MAX).refine((value) => !/[\r\n]/.test(value)),
  strengths: z.array(z.object({ area: label, text: filledText })).max(LIMITS.IEP_PROGRAM_AREAS_MAX).refine(uniqueAreas),
  needs: z.array(z.object({ area: label, text: filledText })).max(LIMITS.IEP_PROGRAM_AREAS_MAX).refine(uniqueAreas),
  impacts: z.array(z.object({ area: label, text: filledText })).max(LIMITS.IEP_PROGRAM_AREAS_MAX).refine(uniqueAreas),
});
export const servicesSchema = z.object({
  subjects: z.array(z.object({ subject_id: z.uuid().nullable().default(null), subject: label, adaptation: z.enum(IepAdaptation).nullable() })).max(LIMITS.IEP_PROGRAM_SUBJECTS_MAX),
  non_academic: z.object({
    duration: amountSchema.nullable(),
    frequency: rateSchema.nullable(),
    location: z.string().max(LIMITS.IEP_PROGRAM_LINE_MAX),
    items: z.array(z.object({ item: label, adaptation: z.enum(IepAdaptation).nullable() })).max(LIMITS.IEP_PROGRAM_ITEMS_MAX).refine((items) => new Set(items.map((item) => item.item.toLowerCase())).size === items.length),
  }),
  accommodations: z.object({ instructional: labels, environment: labels, assessment: labels }),
});
export const goalsSchema = z.object({
  goals: z
    .array(
      z.object({
        id: z.uuid(),
        number: z.string(),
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
        days: z.array(z.enum(IepWeekday)).max(7),
        modification: z.boolean(),
        accommodation: z.boolean(),
        // Whatever the timetable of the school says, instead of a number.
        duration: z.union([z.enum(IepByTimetable), amountSchema]).nullable(),
        frequency: z.union([z.enum(IepByTimetable), rateSchema]).nullable(),
        location: z.string().max(LIMITS.IEP_PROGRAM_LINE_MAX),
        focus: text,
      }),
    )
    .max(LIMITS.IEP_PROGRAM_SERVICES_MAX),
});
export const measuresSchema = z.object({ methods: labels, other: text, communication: labels });
// Each item is a heading and what is asked of the family.
export const homeSchema = z.object({ items: z.array(z.object({ title: z.string().max(LIMITS.IEP_PROGRAM_LINE_MAX), text: z.string().min(1).max(LIMITS.IEP_PROGRAM_TEXT_MAX) })).max(LIMITS.IEP_PROGRAM_POINTS_MAX) });
export const consentSchema = z.object({ decision: z.enum(IepConsentDecision).nullable(), name: z.string().max(LIMITS.IEP_PROGRAM_NAME_MAX), date: date.nullable() });

export const programSchema = z.object({
  id: z.uuid(),
  student: z.object({ id: z.uuid(), nis: z.string().nullable(), full_name: z.string(), class_id: z.uuid().nullable().optional() }),
  class_subjects: z.array(z.object({ id: z.uuid(), name: z.string() })).max(LIMITS.REPORT_SUBJECTS_MAX),
  semester: z.object({ id: z.uuid(), name: z.string(), start_date: date, end_date: date }),
  status: z.enum(IepProgramStatus),
  version: z.number().int().positive(),
  can_write: z.boolean(),
  can_manage: z.boolean(),
  // The reader decides on it now, and the phases Report Setup holds; none where the coordinators decide.
  can_review: z.boolean(),
  review: reviewStandSchema,
  can_record_consent: z.boolean(),
  can_pull_back: z.boolean(),
  profile: profileSchema,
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
  done_sections: z.array(z.enum(IepProgramSection)),
  required_sections: z.array(z.enum(IepProgramSection)),
  revision_requested: z.boolean(),
  notes: z
    .array(
      z.object({
        id: z.uuid(),
        section: z.enum(IepProgramSection),
        text: z.string().min(1).max(LIMITS.IEP_NOTE_MAX),
        status: z.enum(IepProgramNoteStatus),
        question: z.string().max(LIMITS.IEP_NOTE_MAX).nullable(),
        author: z.string(),
        created_at: z.string(),
        sent_at: z.string().nullable(),
        round: z.number().int().positive().nullable(),
      }),
    )
    .max(LIMITS.IEP_NOTES_READ_MAX),
  submitted_at: z.string().nullable(),
  approved_at: z.string().nullable(),
  approved_by: z.string().nullable(),
  created_by: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const programResponseSchema = z.object({ data: programSchema });

const semesterSchema = z.object({ id: z.uuid(), name: z.string(), start_date: date, end_date: date });

export const programListResponseSchema = z.object({
  data: z.object({
    items: z.array(z.object({ id: z.uuid(), semester: semesterSchema, status: z.enum(IepProgramStatus), revision_requested: z.boolean(), version: z.number().int().positive(), updated_at: z.string() })),
    startable: z.array(semesterSchema),
    can_create: z.boolean(),
  }),
});

export const catalogItemSchema = z.object({ id: z.uuid(), kind: z.enum(IepCatalogKind), label: z.string(), position: z.number().int(), is_active: z.boolean(), version: z.number().int().positive(), from_central: z.boolean() });
export const catalogResponseSchema = z.object({ data: z.object({ items: z.array(catalogItemSchema) }) });
export const catalogItemResponseSchema = z.object({ data: catalogItemSchema });

export type IepProgram = z.infer<typeof programSchema>;
export type IepProgramNote = IepProgram["notes"][number];
export type IepProgramList = z.infer<typeof programListResponseSchema>["data"];
export type IepCatalogItem = z.infer<typeof catalogItemSchema>;
export type IepAmount = z.infer<typeof amountSchema>;
export type IepRate = z.infer<typeof rateSchema>;
export type IepProgramContent = IepProgram["content"];
export type IepProgramProfile = IepProgram["profile"];

// Words that are more than spaces, as the server asks.
const written = (max: number) => z.string().trim().min(1).max(max);

// What is sent for the schedule: every service named.
export const schedulePayloadSchema = z.object({
  services: z.array(scheduleSchema.shape.services.element.extend({ name: written(LIMITS.IEP_PROGRAM_LABEL_MAX) })).max(LIMITS.IEP_PROGRAM_SERVICES_MAX),
});

// What is sent for the support at home: every item with its heading and what is asked.
export const homePayloadSchema = z.object({
  items: z.array(homeSchema.shape.items.element.extend({ title: written(LIMITS.IEP_PROGRAM_LINE_MAX), text: written(LIMITS.IEP_PROGRAM_TEXT_MAX) })).max(LIMITS.IEP_PROGRAM_POINTS_MAX),
});

// What is sent for the consent: recorded whole, with who decided and when.
export const consentPayloadSchema = z.object({ decision: z.enum(IepConsentDecision), name: written(LIMITS.IEP_PROGRAM_NAME_MAX), date });

// What is sent for the goals: the same without the numbers the server counts, and with an id for a goal or a short term goal written now.
export const goalsPayloadSchema = z.object({
  goals: z
    .array(
      z.object({
        id: z.uuid(),
        statement: written(LIMITS.IEP_PROGRAM_TEXT_MAX),
        short_goals: z
          .array(
            z.object({
              id: z.uuid(),
              statement: written(LIMITS.IEP_PROGRAM_SHORT_GOAL_MAX),
              strategies: z.array(z.object({ title: written(LIMITS.IEP_PROGRAM_LINE_MAX), description: written(LIMITS.IEP_PROGRAM_TEXT_MAX) })).max(LIMITS.IEP_PROGRAM_STRATEGIES_MAX),
            }),
          )
          .max(LIMITS.IEP_PROGRAM_SHORT_GOALS_MAX),
      }),
    )
    .max(LIMITS.IEP_PROGRAM_GOALS_MAX),
  learning: z
    .array(z.object({ expectation: written(LIMITS.IEP_PROGRAM_TEXT_MAX), strategies: z.array(written(LIMITS.IEP_PROGRAM_LINE_MAX)).max(LIMITS.IEP_PROGRAM_ITEMS_MAX), assessments: z.array(written(LIMITS.IEP_PROGRAM_LINE_MAX)).max(LIMITS.IEP_PROGRAM_ITEMS_MAX) }))
    .max(LIMITS.IEP_PROGRAM_LEARNING_MAX),
});
