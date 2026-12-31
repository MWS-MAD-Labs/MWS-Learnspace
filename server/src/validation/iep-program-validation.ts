import { z } from "zod";
import { IepErrorMessage } from "../constants/iep";
import {
  IepAdaptation,
  IepConsentDecision,
  IepByTimetable,
  IepDurationUnit,
  IepFrequencyPeriod,
  IepNeedBasis,
  IepProgramCommand,
  IepProgramErrorMessage,
  IepProgramSection,
  IepWeekday,
  IEP_PROGRAM_REQUIRED_SECTIONS,
} from "../constants/iep-program";
import { LIMITS } from "../constants/limits";
import { IepCatalogKind } from "../generated/prisma/client";

const id = () => z.uuid(IepErrorMessage.INVALID_ID);
const text = (max: number = LIMITS.IEP_PROGRAM_TEXT_MAX) => z.string().trim().min(1).max(max);
// A text that may stay empty while the document is a draft.
const open = (max: number = LIMITS.IEP_PROGRAM_TEXT_MAX) => z.string().trim().max(max);
const line = (max: number = LIMITS.IEP_PROGRAM_LINE_MAX) => text(max).refine((value) => !/[\r\n]/.test(value), IepErrorMessage.POINT_ONE_LINE);
const noteText = () => z.string({ error: IepErrorMessage.NOTE_TEXT_REQUIRED }).trim().min(1, IepErrorMessage.NOTE_TEXT_REQUIRED).max(LIMITS.IEP_NOTE_MAX);
const label = () => text(LIMITS.IEP_PROGRAM_LABEL_MAX);
const day = () =>
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, IepProgramErrorMessage.INVALID_DATE)
    .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().startsWith(value), IepProgramErrorMessage.INVALID_DATE);
const whole = (max: number) => z.number().int().min(1).max(max);
// "10 to 30 minutes": the second number is optional and is not less than the first.
const durationValue = () =>
  z
    .object({ from: whole(LIMITS.IEP_PROGRAM_AMOUNT_MAX), to: whole(LIMITS.IEP_PROGRAM_AMOUNT_MAX).nullable(), unit: z.enum(IepDurationUnit) })
    .strict()
    .refine((value) => value.to === null || value.to >= value.from, IepProgramErrorMessage.RANGE);
const duration = () => durationValue().nullable();
// "2 to 3 times per week", "1 time per 2 weeks".
const frequencyValue = () =>
  z
    .object({ times_from: whole(LIMITS.IEP_PROGRAM_AMOUNT_MAX), times_to: whole(LIMITS.IEP_PROGRAM_AMOUNT_MAX).nullable(), every: whole(LIMITS.IEP_PROGRAM_EVERY_MAX), per: z.enum(IepFrequencyPeriod) })
    .strict()
    .refine((value) => value.times_to === null || value.times_to >= value.times_from, IepProgramErrorMessage.RANGE);
const frequency = () => frequencyValue().nullable();
// A duration or a frequency of a scheduled service may also be whatever the timetable of the school says.
const orTimetable = <T extends z.ZodType>(schema: T) => z.union([z.enum(IepByTimetable), schema]);
const labels = (max: number) => z.array(label()).max(max);
// Anyone listed once.
const unique = (items: string[]) => new Set(items.map((item) => item.toLowerCase())).size === items.length;

export const IEP_PROGRAM_SECTION_SCHEMAS = {
  [IepProgramSection.IDENTITY]: z
    // The rest of the identity (birth date, address, phone) comes from Central and is not written here.
    .object({ need_basis: z.enum(IepNeedBasis).nullable(), placement: label().nullable() })
    .strict(),
  [IepProgramSection.TEAM]: z
    // The team is read from the staff and the parents already synced, and the IEP starts with the semester: nothing is written here.
    .object({})
    .strict(),
  [IepProgramSection.PERFORMANCE]: z
    .object({
      // One line, as the school writes it: "Observation, learning portfolio, intervention log".
      assessments: open(LIMITS.IEP_PROGRAM_LINE_MAX).refine((value) => !/[\r\n]/.test(value), IepErrorMessage.POINT_ONE_LINE),
      // As the school writes it: strengths, needs, and the impact on learning are three separate lists of areas.
      strengths: z
        .array(z.object({ area: label(), text: text(LIMITS.IEP_PROGRAM_TEXT_MAX) }).strict())
        .max(LIMITS.IEP_PROGRAM_AREAS_MAX)
        .refine((areas) => unique(areas.map((item) => item.area)), IepProgramErrorMessage.DUPLICATE),
      needs: z
        .array(z.object({ area: label(), text: text(LIMITS.IEP_PROGRAM_TEXT_MAX) }).strict())
        .max(LIMITS.IEP_PROGRAM_AREAS_MAX)
        .refine((areas) => unique(areas.map((item) => item.area)), IepProgramErrorMessage.DUPLICATE),
      impacts: z
        .array(z.object({ area: label(), text: text(LIMITS.IEP_PROGRAM_TEXT_MAX) }).strict())
        .max(LIMITS.IEP_PROGRAM_AREAS_MAX)
        .refine((areas) => unique(areas.map((item) => item.area)), IepProgramErrorMessage.DUPLICATE),
    })
    .strict(),
  [IepProgramSection.SERVICES]: z
    .object({
      subjects: z
        // `subject_id` is the subject of Central; null only for a subject written before the list was Central's. The name is kept as it was when chosen.
        .array(z.object({ subject_id: z.uuid().nullable().default(null), subject: label(), adaptation: z.enum(IepAdaptation).nullable() }).strict())
        .max(LIMITS.IEP_PROGRAM_SUBJECTS_MAX)
        .refine((subjects) => unique(subjects.map((item) => item.subject_id ?? item.subject)), IepProgramErrorMessage.DUPLICATE),
      non_academic: z
        .object({
          duration: duration(),
          frequency: frequency(),
          location: open(LIMITS.IEP_PROGRAM_LINE_MAX),
          items: z.array(z.object({ item: label(), adaptation: z.enum(IepAdaptation).nullable() }).strict()).max(LIMITS.IEP_PROGRAM_ITEMS_MAX).refine((items) => unique(items.map((item) => item.item)), IepProgramErrorMessage.DUPLICATE),
        })
        .strict(),
      accommodations: z
        .object({
          instructional: labels(LIMITS.IEP_PROGRAM_ITEMS_MAX),
          environment: labels(LIMITS.IEP_PROGRAM_ITEMS_MAX),
          assessment: labels(LIMITS.IEP_PROGRAM_ITEMS_MAX),
        })
        .strict(),
    })
    .strict(),
  [IepProgramSection.GOALS]: z
    .object({
      goals: z
        .array(
          z
            .object({
              id: id().optional(),
              statement: text(),
              short_goals: z
                .array(
                  z
                    .object({
                      id: id().optional(),
                      statement: text(LIMITS.IEP_PROGRAM_SHORT_GOAL_MAX),
                      strategies: z.array(z.object({ title: line(), description: text() }).strict()).max(LIMITS.IEP_PROGRAM_STRATEGIES_MAX),
                    })
                    .strict(),
                )
                .max(LIMITS.IEP_PROGRAM_SHORT_GOALS_MAX),
            })
            .strict(),
        )
        .max(LIMITS.IEP_PROGRAM_GOALS_MAX),
      learning: z
        .array(z.object({ expectation: text(), strategies: z.array(line()).max(LIMITS.IEP_PROGRAM_ITEMS_MAX), assessments: z.array(line()).max(LIMITS.IEP_PROGRAM_ITEMS_MAX) }).strict())
        .max(LIMITS.IEP_PROGRAM_LEARNING_MAX),
    })
    .strict(),
  [IepProgramSection.SCHEDULE]: z
    .object({
      services: z
        .array(
          z
            .object({
              name: line(LIMITS.IEP_PROGRAM_LABEL_MAX),
              // The days it is given on, each once; Monday to Friday is five of them.
              days: z.array(z.enum(IepWeekday)).max(7).refine((days) => new Set(days).size === days.length, IepProgramErrorMessage.DUPLICATE),
              // Whether the modification and the accommodation are as the section of the services says.
              modification: z.boolean(),
              accommodation: z.boolean(),
              duration: orTimetable(durationValue()).nullable(),
              frequency: orTimetable(frequencyValue()).nullable(),
              location: open(LIMITS.IEP_PROGRAM_LINE_MAX),
              focus: open(),
            })
            .strict(),
        )
        .max(LIMITS.IEP_PROGRAM_SERVICES_MAX),
    })
    .strict(),
  [IepProgramSection.MEASURES]: z
    .object({
      methods: labels(LIMITS.IEP_PROGRAM_ITEMS_MAX),
      other: open(),
      communication: labels(LIMITS.IEP_PROGRAM_ITEMS_MAX),
    })
    .strict(),
  // Each item is a heading and what is asked of the family, as the school writes it: "Focus when doing a task - Set one simple target ...".
  [IepProgramSection.HOME]: z
    .object({ items: z.array(z.object({ title: line(), text: text() }).strict()).max(LIMITS.IEP_PROGRAM_POINTS_MAX) })
    .strict(),
  [IepProgramSection.CONSENT]: z
    .object({ decision: z.enum(IepConsentDecision).nullable(), name: open(LIMITS.IEP_PROGRAM_NAME_MAX), date: day().nullable() })
    .strict()
    // Recorded whole: a name without a decision, or a decision without who and when, is no consent.
    .refine((consent) => consent.decision !== null && consent.name !== "" && consent.date !== null, IepProgramErrorMessage.CONSENT_INCOMPLETE),
} as const;

export type IepProgramSections = { [K in IepProgramSection]: z.infer<(typeof IEP_PROGRAM_SECTION_SCHEMAS)[K]> };

const version = () => z.number().int().min(1).max(1_000_000);

export class IepProgramValidation {
  static readonly SECTION_PARAMS = z.object({ id: id(), section: z.enum(IepProgramSection, { error: IepProgramErrorMessage.INVALID_SECTION }) }).strict();

  static readonly CREATE = z.object({ semester_id: id() }).strict();

  static readonly SAVE = z.object({ expected_version: version(), data: z.unknown() }).strict();

  static readonly COMMAND = z
    .object({
      expected_version: version(),
      command: z.enum(IepProgramCommand, { error: IepProgramErrorMessage.INVALID_COMMAND }),
      reason: z.string().trim().max(LIMITS.IEP_REASON_MAX).optional(),
      section: z.enum(IepProgramSection, { error: IepProgramErrorMessage.INVALID_SECTION }).optional(),
    })
    .strict()
    .refine((request) => (request.command === IepProgramCommand.MARK_DONE || request.command === IepProgramCommand.REOPEN_SECTION) === (request.section !== undefined), {
      error: IepProgramErrorMessage.SECTION_REQUIRED,
      path: ["section"],
    });

  static readonly NOTE = z
    .object({
      section: z.enum(IepProgramSection, { error: IepProgramErrorMessage.INVALID_SECTION }).refine((section) => IEP_PROGRAM_REQUIRED_SECTIONS.includes(section), IepProgramErrorMessage.NOTE_SECTION),
      text: noteText(),
      // The unclear point this one answers.
      reply_to: id().optional(),
    })
    .strict();

  static readonly NOTE_TEXT = z.object({ text: noteText() }).strict();

  static readonly CATALOG_QUERY = z
    .object({ kind: z.enum(IepCatalogKind, { error: IepProgramErrorMessage.INVALID_KIND }).optional(), include_inactive: z.enum(["true", "false"]).optional() })
    .strict();

  static readonly CATALOG_CREATE = z.object({ kind: z.enum(IepCatalogKind, { error: IepProgramErrorMessage.INVALID_KIND }), label: text(LIMITS.IEP_CATALOG_LABEL_MAX) }).strict();

  static readonly CATALOG_UPDATE = z.object({ label: text(LIMITS.IEP_CATALOG_LABEL_MAX), expected_version: version() }).strict();

  static readonly CATALOG_ACTIVE = z.object({ is_active: z.boolean({ error: IepProgramErrorMessage.INVALID_ACTIVE }), expected_version: version() }).strict();
}

export type IepProgramCreateRequest = z.infer<typeof IepProgramValidation.CREATE>;
export type IepProgramNoteRequest = z.infer<typeof IepProgramValidation.NOTE>;
export type IepProgramCommandRequest = z.infer<typeof IepProgramValidation.COMMAND>;
