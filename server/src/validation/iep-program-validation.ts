import { z } from "zod";
import { IepErrorMessage } from "../constants/iep";
import {
  IepAdaptation,
  IepConsentDecision,
  IepNeedBasis,
  IepProgramCommand,
  IepProgramErrorMessage,
  IepProgramSection,
  IepTeamRole,
} from "../constants/iep-program";
import { LIMITS } from "../constants/limits";
import { IepCatalogKind } from "../generated/prisma/client";

const id = () => z.uuid(IepErrorMessage.INVALID_ID);
const text = (max: number = LIMITS.IEP_PROGRAM_TEXT_MAX) => z.string().trim().min(1).max(max);
// A text that may stay empty while the document is a draft.
const open = (max: number = LIMITS.IEP_PROGRAM_TEXT_MAX) => z.string().trim().max(max);
const line = (max: number = LIMITS.IEP_PROGRAM_LINE_MAX) => text(max).refine((value) => !/[\r\n]/.test(value), IepErrorMessage.POINT_ONE_LINE);
const label = () => text(LIMITS.IEP_PROGRAM_LABEL_MAX);
const day = () =>
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, IepProgramErrorMessage.INVALID_DATE)
    .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().startsWith(value), IepProgramErrorMessage.INVALID_DATE);
const labels = (max: number) => z.array(label()).max(max);
// Anyone listed once.
const unique = (items: string[]) => new Set(items.map((item) => item.toLowerCase())).size === items.length;

export const IEP_PROGRAM_SECTION_SCHEMAS = {
  [IepProgramSection.IDENTITY]: z
    .object({
      need_basis: z.enum(IepNeedBasis).nullable(),
      birth_date: day().nullable(),
      address: open(LIMITS.IEP_PROGRAM_ADDRESS_MAX),
      phone: open(LIMITS.IEP_PROGRAM_SHORT_MAX),
      placement: label().nullable(),
    })
    .strict(),
  [IepProgramSection.TEAM]: z
    .object({
      start_date: day().nullable(),
      members: z.array(z.object({ role: z.enum(IepTeamRole), name: text(LIMITS.IEP_PROGRAM_NAME_MAX), initialed: z.boolean() }).strict()).max(LIMITS.IEP_PROGRAM_TEAM_MAX),
    })
    .strict(),
  [IepProgramSection.PERFORMANCE]: z
    .object({
      assessments: open(),
      areas: z
        .array(z.object({ area: label(), strengths: open(), needs: open(), impact: open() }).strict())
        .max(LIMITS.IEP_PROGRAM_AREAS_MAX)
        .refine((areas) => unique(areas.map((item) => item.area)), IepProgramErrorMessage.DUPLICATE),
    })
    .strict(),
  [IepProgramSection.SERVICES]: z
    .object({
      subjects: z
        .array(z.object({ subject: label(), adaptation: z.enum(IepAdaptation).nullable() }).strict())
        .max(LIMITS.IEP_PROGRAM_SUBJECTS_MAX)
        .refine((subjects) => unique(subjects.map((item) => item.subject)), IepProgramErrorMessage.DUPLICATE),
      non_academic: z
        .object({
          duration: open(LIMITS.IEP_PROGRAM_SHORT_MAX),
          frequency: open(LIMITS.IEP_PROGRAM_SHORT_MAX),
          location: open(LIMITS.IEP_PROGRAM_LINE_MAX),
          items: z.array(z.object({ item: label(), adaptation: z.enum(IepAdaptation).nullable() }).strict()).max(LIMITS.IEP_PROGRAM_ITEMS_MAX),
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
              area: label(),
              statement: text(),
              short_goals: z
                .array(
                  z
                    .object({
                      id: id().optional(),
                      statement: text(),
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
              time: open(LIMITS.IEP_PROGRAM_SHORT_MAX),
              duration: open(LIMITS.IEP_PROGRAM_SHORT_MAX),
              frequency: open(LIMITS.IEP_PROGRAM_SHORT_MAX),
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
  [IepProgramSection.HOME]: z.object({ points: z.array(line(LIMITS.IEP_PROGRAM_TEXT_MAX)).max(LIMITS.IEP_PROGRAM_POINTS_MAX) }).strict(),
  [IepProgramSection.CONSENT]: z
    .object({ decision: z.enum(IepConsentDecision).nullable(), name: open(LIMITS.IEP_PROGRAM_NAME_MAX), date: day().nullable() })
    .strict(),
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
    })
    .strict();

  static readonly CATALOG_QUERY = z
    .object({ kind: z.enum(IepCatalogKind, { error: IepProgramErrorMessage.INVALID_KIND }).optional(), include_inactive: z.enum(["true", "false"]).optional() })
    .strict();

  static readonly CATALOG_CREATE = z.object({ kind: z.enum(IepCatalogKind, { error: IepProgramErrorMessage.INVALID_KIND }), label: text(LIMITS.IEP_CATALOG_LABEL_MAX) }).strict();

  static readonly CATALOG_UPDATE = z.object({ label: text(LIMITS.IEP_CATALOG_LABEL_MAX), expected_version: version() }).strict();

  static readonly CATALOG_ACTIVE = z.object({ is_active: z.boolean({ error: IepProgramErrorMessage.INVALID_ACTIVE }), expected_version: version() }).strict();
}

export type IepProgramCreateRequest = z.infer<typeof IepProgramValidation.CREATE>;
export type IepProgramCommandRequest = z.infer<typeof IepProgramValidation.COMMAND>;
