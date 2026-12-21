import type { Context } from "hono";
import { ClassReportKind } from "../generated/prisma/client";
import { ClassNarrativeEditService } from "../service/class-narrative-edit-service";
import { ClassNarrativeEventService } from "../service/class-narrative-event-service";
import { ClassNarrativeService, type NarrativeTarget } from "../service/class-narrative-service";
import type { AuthVariables } from "../type/hono-context";
import { Validation } from "../validation/validation";
import { ClassNarrativeValidation } from "../validation/class-narrative-validation";

type C = Context<{ Variables: AuthVariables }>;

// The narrative of a month is addressed by its month, that of a Mid Semester or a Semester report by its semester; the kind is set by the route.
export const narrativeTarget = (kind: ClassReportKind) => (c: C): NarrativeTarget & { religion_code?: string; subject_id?: string; student_id?: string; event_id?: string } => {
  const params = Validation.validate(ClassNarrativeValidation.params(kind), c.req.param());
  const query = Validation.validate(ClassNarrativeValidation.SCOPE_QUERY, c.req.query());
  return { kind, classId: params.id, key: params.key, ...(query.grade_id ? { gradeId: query.grade_id } : {}), ...(query.religion_code ? { religion_code: query.religion_code } : {}), ...(params.subject_id ? { subject_id: params.subject_id } : {}), ...(params.student_id ? { student_id: params.student_id } : {}), ...(params.event_id ? { event_id: params.event_id } : {}) };
};

export class ClassNarrativeController {
  constructor(private readonly kind: ClassReportKind) {}

  private target(c: C) {
    return narrativeTarget(this.kind)(c);
  }

  private summaryTarget(c: C) {
    const params = Validation.validate(ClassNarrativeValidation.params(this.kind), c.req.param());
    const query = Validation.validate(ClassNarrativeValidation.SUMMARY_QUERY, c.req.query());
    return { target: { kind: this.kind, classId: params.id, key: params.key, gradeId: query.grade_id }, section: query.section };
  }

  get = async (c: C) => c.json({ data: await ClassNarrativeService.get(this.target(c), c.get("principal")) });

  statuses = async (c: C) => {
    const params = Validation.validate(ClassNarrativeValidation.CLASS_PARAMS, c.req.param());
    return c.json({ data: await ClassNarrativeService.statuses(params.id, c.get("principal")) });
  };

  saveSubject = async (c: C) => {
    const target = this.target(c);
    const request = Validation.validate(ClassNarrativeValidation.SAVE_SUBJECT, await c.req.json().catch(() => null));
    return c.json({ data: await ClassNarrativeService.saveSubject(target, target.subject_id!, request, c.get("principal")) });
  };

  addLearningObjective = async (c: C) => {
    const request = Validation.validate(ClassNarrativeValidation.ADD_LEARNING_OBJECTIVE, await c.req.json().catch(() => null));
    return c.json({ data: await ClassNarrativeService.addLearningObjective(this.target(c), request, c.get("principal")) }, 201);
  };

  removeLearningObjective = async (c: C) => c.json({ data: await ClassNarrativeService.removeLearningObjective(this.target(c), this.target(c).subject_id!, c.get("principal")) });

  done = async (c: C) => {
    const target = this.target(c);
    return c.json({ data: await ClassNarrativeService.markDone(target, target.subject_id!, c.get("principal"), target.religion_code) });
  };

  noLearningObjectives = async (c: C) => {
    const target = this.target(c);
    const request = Validation.validate(ClassNarrativeValidation.NOT_APPLICABLE, await c.req.json().catch(() => null));
    return c.json({ data: await ClassNarrativeService.markLearningObjectivesNotApplicable(target, target.subject_id!, request, c.get("principal")) });
  };

  reopen = async (c: C) => {
    const target = this.target(c);
    return c.json({ data: await ClassNarrativeService.reopen(target, target.subject_id!, c.get("principal"), target.religion_code) });
  };

  addEvent = async (c: C) => {
    const request = Validation.validate(ClassNarrativeValidation.SAVE_EVENT, await c.req.json().catch(() => null));
    return c.json({ data: await ClassNarrativeEventService.add(this.target(c), request, c.get("principal")) });
  };

  saveEvent = async (c: C) => {
    const target = this.target(c);
    const request = Validation.validate(ClassNarrativeValidation.SAVE_EVENT, await c.req.json().catch(() => null));
    return c.json({ data: await ClassNarrativeEventService.save(target, target.event_id!, request, c.get("principal")) });
  };

  removeEvent = async (c: C) => {
    const target = this.target(c);
    return c.json({ data: await ClassNarrativeEventService.remove(target, target.event_id!, c.get("principal")) });
  };

  eventDone = async (c: C) => {
    const target = this.target(c);
    return c.json({ data: await ClassNarrativeEventService.markDone(target, target.event_id!, c.get("principal")) });
  };

  eventReopen = async (c: C) => {
    const target = this.target(c);
    return c.json({ data: await ClassNarrativeEventService.reopen(target, target.event_id!, c.get("principal")) });
  };

  saveSummary = async (c: C) => {
    const request = Validation.validate(ClassNarrativeValidation.SAVE_SUMMARY, await c.req.json().catch(() => null));
    return c.json({ data: await ClassNarrativeService.saveSummary(this.target(c), request, c.get("principal")) });
  };

  summaryDone = async (c: C) => {
    const { target, section } = this.summaryTarget(c);
    return c.json({ data: await ClassNarrativeService.markSummaryDone(target, c.get("principal"), section) });
  };

  photosDone = async (c: C) => c.json({ data: await ClassNarrativeService.markPhotosDone(this.target(c), c.get("principal")) });

  photosReopen = async (c: C) => c.json({ data: await ClassNarrativeService.reopenPhotos(this.target(c), c.get("principal")) });

  summaryReopen = async (c: C) => {
    const { target, section } = this.summaryTarget(c);
    return c.json({ data: await ClassNarrativeService.reopenSummary(target, c.get("principal"), section) });
  };

  decide = async (c: C) => {
    const target = this.target(c);
    const request = Validation.validate(ClassNarrativeValidation.DECIDE, await c.req.json().catch(() => null));
    return c.json({ data: await ClassNarrativeService.decide(target, request, c.get("principal")) });
  };

  returnToDraft = async (c: C) => {
    const request = Validation.validate(ClassNarrativeValidation.RETURN, await c.req.json().catch(() => null));
    return c.json({ data: await ClassNarrativeService.returnToDraft(this.target(c), request, c.get("principal")) });
  };

  reviews = async (c: C) => c.json({ data: await ClassNarrativeService.reviews(this.target(c), c.get("principal")) });

  resolveRevision = async (c: C) => {
    const params = Validation.validate(ClassNarrativeValidation.REVISION_ITEM_PARAMS, c.req.param());
    const request = Validation.validate(ClassNarrativeValidation.REVISION_ITEM, await c.req.json().catch(() => null));
    return c.json({ data: await ClassNarrativeService.resolveRevision(this.target(c), params.review_id, params.item_index, request, c.get("principal")) });
  };

  closeRevision = async (c: C) => {
    const params = Validation.validate(ClassNarrativeValidation.REVISION_ITEM_PARAMS, c.req.param());
    return c.json({ data: await ClassNarrativeService.closeRevision(this.target(c), params.review_id, params.item_index, c.get("principal")) });
  };

  edit = async (c: C) => {
    const target = this.target(c);
    const request = Validation.validate(ClassNarrativeValidation.EDIT, await c.req.json().catch(() => null));
    return c.json({ data: await ClassNarrativeEditService.edit(target, target.student_id!, request, c.get("principal")) });
  };

  reset = async (c: C) => {
    const target = this.target(c);
    const request = Validation.validate(ClassNarrativeValidation.RESET, await c.req.json().catch(() => null));
    return c.json({ data: await ClassNarrativeEditService.reset(target, target.student_id!, request, c.get("principal")) });
  };

  list = async (c: C) => c.json({ data: await ClassNarrativeEditService.list(this.target(c), c.get("principal")) });
}

