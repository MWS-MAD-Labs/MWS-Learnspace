import { IepProgramSection } from "../constants/iep-program";
import type { IepCatalogKind } from "../generated/prisma/client";
import type { IepProgramSections } from "../validation/iep-program-validation";

export type Choice = { kind: IepCatalogKind; label: string };

// What a section chose from the lists of the school. Everything else in a section is written by hand.
export function choicesOf<S extends IepProgramSection>(section: S, data: IepProgramSections[S]): Choice[] {
  switch (section) {
    case IepProgramSection.IDENTITY: {
      const identity = data as IepProgramSections[IepProgramSection.IDENTITY];
      return identity.placement === null ? [] : [{ kind: "PLACEMENT", label: identity.placement }];
    }
    case IepProgramSection.PERFORMANCE: {
      const performance = data as IepProgramSections[IepProgramSection.PERFORMANCE];
      return [...performance.strengths, ...performance.needs].map((item) => ({ kind: "PERFORMANCE_AREA" as const, label: item.area }));
    }
    case IepProgramSection.SERVICES: {
      const services = data as IepProgramSections[IepProgramSection.SERVICES];
      return [
        // A subject with an id is a subject of Central; only one written before that is checked by name.
        ...services.subjects.filter((item) => item.subject_id === null).map((item) => ({ kind: "SUBJECT" as const, label: item.subject })),
        ...services.non_academic.items.map((item) => ({ kind: "NON_ACADEMIC_SERVICE" as const, label: item.item })),
        ...services.accommodations.instructional.map((label) => ({ kind: "ACCOMMODATION_INSTRUCTIONAL" as const, label })),
        ...services.accommodations.environment.map((label) => ({ kind: "ACCOMMODATION_ENVIRONMENT" as const, label })),
        ...services.accommodations.assessment.map((label) => ({ kind: "ACCOMMODATION_ASSESSMENT" as const, label })),
      ];
    }
    case IepProgramSection.GOALS:
      return (data as IepProgramSections[IepProgramSection.GOALS]).goals.map((goal) => ({ kind: "PERFORMANCE_AREA" as const, label: goal.area }));
    case IepProgramSection.MEASURES: {
      const measures = data as IepProgramSections[IepProgramSection.MEASURES];
      return [
        ...measures.methods.map((label) => ({ kind: "EVALUATION_METHOD" as const, label })),
        ...measures.communication.map((label) => ({ kind: "PARENT_COMMUNICATION" as const, label })),
      ];
    }
    default:
      return [];
  }
}

// The choices that are not in the list any more and were not already in the document: these are refused.
export function unknownChoices(next: readonly Choice[], current: readonly Choice[], active: readonly Choice[]): Choice[] {
  const key = (choice: Choice) => `${choice.kind}:${choice.label.toLowerCase()}`;
  const allowed = new Set([...current, ...active].map(key));
  return next.filter((choice) => !allowed.has(key(choice)));
}
