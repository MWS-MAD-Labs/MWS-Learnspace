import { z } from "zod";
import { IepBoardErrorMessage, IepErrorMessage, IepPlanStatus, IepQueue, IepWeekDecision } from "../constants/iep";
import { LIMITS } from "../constants/limits";
import { IepNoteField, IepReadiness } from "../generated/prisma/client";
import { isoDate } from "./date-validation";

const id = () => z.uuid(IepErrorMessage.INVALID_ID);
const text = (max: number) => z.string().trim().min(1).max(max);

const wholeNumber = (message: string, min: number, max: number) =>
  z
    .string()
    .regex(/^\d{1,9}$/, message)
    .transform(Number)
    .refine((value) => value >= min && value <= max, message);

// One to eight points of one line each.
const points = () =>
  z
    .array(text(LIMITS.IEP_GOAL_POINT_MAX).refine((point) => !/[\r\n]/.test(point), IepErrorMessage.POINT_ONE_LINE))
    .min(1)
    .max(LIMITS.IEP_POINTS_MAX);

const goalFields = {
  goal_points: points(),
  strategy_points: points(),
  // The short term goal of the IEP of the semester this goal comes from; null when it is written without one.
  short_goal_id: id().nullable().default(null),
  // The week of the plan the goal is written for; the current week when left out.
  week_starting: isoDate(IepErrorMessage.INVALID_WEEK).optional(),
};

// The points of the goal and of the strategy are kept as one text each, which holds IEP_TEXT_MAX letters.
const withinColumns = (value: { goal_points: string[]; strategy_points: string[] }, context: z.RefinementCtx) => {
  for (const field of ["goal_points", "strategy_points"] as const) {
    if (value[field].join("\n").length > LIMITS.IEP_TEXT_MAX) context.addIssue({ code: "custom", path: [field], message: IepErrorMessage.GOAL_TEXT_TOO_LONG });
  }
};


export class IepValidation {
  static readonly PARAMS = z.object({ id: id() }).strict();
  static readonly WEEK_QUERY = z.object({ week: isoDate(IepErrorMessage.INVALID_WEEK).optional() }).strict();
  static readonly WEEK_PARAMS = z.object({ id: id(), week: isoDate(IepErrorMessage.INVALID_WEEK) }).strict();
  // A plan sent back names each goal to revise, the part of it, and why.
  static readonly WEEK_DECISION = z
    .object({
      decision: z.enum(IepWeekDecision),
      expected_version: z.number().int().positive(),
      items: z
        .array(z.object({ goal_id: id(), field: z.enum(IepNoteField), text: z.string({ error: IepErrorMessage.NOTE_TEXT_REQUIRED }).trim().min(1, IepErrorMessage.NOTE_TEXT_REQUIRED).max(LIMITS.IEP_NOTE_MAX) }).strict())
        .max(LIMITS.IEP_PLAN_BOARD_GOALS_MAX * 10)
        .refine((items) => new Set(items.map((item) => item.goal_id)).size === items.length, { error: IepErrorMessage.DUPLICATE_GOAL_ENTRY })
        .default([]),
    })
    .strict()
    .superRefine((value, context) => {
      if (value.decision === IepWeekDecision.REQUEST_REVISION && value.items.length === 0) context.addIssue({ code: "custom", path: ["items"], message: IepErrorMessage.REVISION_NEEDS_ITEMS });
      if (value.decision === IepWeekDecision.APPROVE && value.items.length > 0) context.addIssue({ code: "custom", path: ["items"], message: IepErrorMessage.REVISION_ONLY_ON_REQUEST });
    });

  static readonly LIST_QUERY = z
    .object({
      plan_status: z.enum(IepPlanStatus, { error: IepErrorMessage.INVALID_PLAN_STATUS }).optional(),
      queue: z.enum(IepQueue, { error: IepErrorMessage.INVALID_QUEUE }).optional(),
      search: z.string().trim().max(LIMITS.IEP_SEARCH_MAX, IepErrorMessage.INVALID_SEARCH).optional(),
      page: wholeNumber(IepErrorMessage.INVALID_PAGE, 1, 1_000_000).default(1),
      size: wholeNumber(IepErrorMessage.INVALID_PAGE_SIZE, 1, LIMITS.IEP_PAGE_SIZE_MAX).default(LIMITS.IEP_PAGE_SIZE_DEFAULT),
    })
    .strict();

  static readonly GOAL = z
    .object(goalFields)
    .strict()
    .superRefine(withinColumns);

  // Several goals at once, each from a short term goal or written on its own; none follows one short term goal twice.
  static readonly GOALS_BATCH = z
    .object({ goals: z.array(z.object(goalFields).strict().superRefine(withinColumns)).min(1).max(LIMITS.IEP_GOALS_BATCH_MAX) })
    .strict()
    .refine((value) => {
      const linked = value.goals.flatMap((goal) => (goal.short_goal_id ? [goal.short_goal_id] : []));
      return new Set(linked).size === linked.length;
    }, IepErrorMessage.SHORT_GOAL_TWICE);

  static readonly GOAL_VERSION = z
    .object({ expected_lifecycle_version: z.number().int().positive(), ...goalFields })
    .strict()
    .superRefine(withinColumns);

  static readonly DELETE_GOAL_QUERY = z.object({ expected_lifecycle_version: wholeNumber(IepErrorMessage.INVALID_VERSION, 1, 1_000_000) }).strict();


  static readonly NOTE = z
    .object({ goal_id: id().nullable().default(null), text: z.string({ error: IepErrorMessage.NOTE_TEXT_REQUIRED }).trim().min(1, IepErrorMessage.NOTE_TEXT_REQUIRED).max(LIMITS.IEP_NOTE_MAX) })
    .strict();

  static readonly REOPEN = z
    .object({
      expected_lifecycle_version: z.number().int().positive(),
      reason: z.string().trim().min(1, IepErrorMessage.REASON_REQUIRED).max(LIMITS.IEP_REASON_MAX),
      confirmed: z.literal(true, { error: IepErrorMessage.CONFIRM_REQUIRED }),
    })
    .strict();

  static readonly READINESS = z.object({ expected_version: z.number().int().positive(), readiness: z.enum(IepReadiness) }).strict();
}

// The days of a month: YYYY-MM.
const month = () => z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, IepBoardErrorMessage.INVALID_MONTH);

export class IepBoardValidation {
  static readonly OVERVIEW_QUERY = z
    .object({ month: month().optional(), semester_id: z.uuid(IepBoardErrorMessage.INVALID_SEMESTER).optional() })
    .strict()
    .refine((value) => !(value.month && value.semester_id), IepBoardErrorMessage.PERIOD_ONE_OF);

  static readonly BOARD_QUERY = z.object({ month: month(), week: isoDate(IepErrorMessage.INVALID_WEEK).optional() }).strict();

  // The goals written once for a group of students, the way a goal is written for one; a short term goal is the student's own, so none here.
  static readonly BOARD_GOALS = z
    .object({
      month: month(),
      week: isoDate(IepErrorMessage.INVALID_WEEK).optional(),
      groups: z
        .array(
          z
            .object({
              student_ids: z.array(id()).max(LIMITS.IEP_PAGE_SIZE_MAX * 10).default([]),
              is_rest: z.boolean().default(false),
              goals: z.array(z.object({ goal_points: points(), strategy_points: points() }).strict().superRefine(withinColumns)).min(1).max(LIMITS.IEP_PLAN_BOARD_GOALS_MAX),
            })
            .strict(),
        )
        .min(1)
        .max(LIMITS.IEP_PLAN_BOARD_GROUPS_MAX),
    })
    .strict()
    .superRefine((value, context) => {
      const named = value.groups.flatMap((group) => group.student_ids);
      if (new Set(named).size !== named.length) context.addIssue({ code: "custom", path: ["groups"], message: IepBoardErrorMessage.STUDENT_TWICE });
      if (value.groups.filter((group) => group.is_rest).length > 1) context.addIssue({ code: "custom", path: ["groups"], message: IepBoardErrorMessage.ONE_REST });
      if (value.groups.some((group) => !group.is_rest && group.student_ids.length === 0)) context.addIssue({ code: "custom", path: ["groups"], message: IepBoardErrorMessage.GROUP_NEEDS_STUDENTS });
    });

  // The edit of a group: its goals, and for a group that is not everyone not named, its students. The week is the one the group was written in.
  static readonly BOARD_GROUP = z
    .object({
      month: month(),
      student_ids: z.array(id()).min(1).max(LIMITS.IEP_PAGE_SIZE_MAX * 10).optional(),
      goals: z.array(z.object({ goal_points: points(), strategy_points: points() }).strict().superRefine(withinColumns)).min(1).max(LIMITS.IEP_PLAN_BOARD_GOALS_MAX),
    })
    .strict()
    .refine((value) => new Set(value.student_ids ?? []).size === (value.student_ids ?? []).length, { error: IepBoardErrorMessage.STUDENT_TWICE });
}

export type IepBoardGroupRequest = z.infer<typeof IepBoardValidation.BOARD_GROUP>;
export type IepOverviewQuery = z.infer<typeof IepBoardValidation.OVERVIEW_QUERY>;
export type IepBoardQuery = z.infer<typeof IepBoardValidation.BOARD_QUERY>;
export type IepBoardGoalsRequest = z.infer<typeof IepBoardValidation.BOARD_GOALS>;
export type IepListQuery = z.infer<typeof IepValidation.LIST_QUERY>;
export type IepGoalsBatchRequest = z.infer<typeof IepValidation.GOALS_BATCH>;
export type IepGoalRequest = z.infer<typeof IepValidation.GOAL>;
export type IepGoalVersionRequest = z.infer<typeof IepValidation.GOAL_VERSION>;
export type IepDeleteGoalQuery = z.infer<typeof IepValidation.DELETE_GOAL_QUERY>;
export type IepNoteRequest = z.infer<typeof IepValidation.NOTE>;
export type IepReopenRequest = z.infer<typeof IepValidation.REOPEN>;
export type IepWeekDecisionRequest = z.infer<typeof IepValidation.WEEK_DECISION>;
export type IepReadinessRequest = z.infer<typeof IepValidation.READINESS>;
