import { Religion } from "../generated/prisma/client";

// The name a subject written per religion takes in the report of a student of that religion.
export const RELIGION_LABEL: Record<Religion, string> = {
  [Religion.ISLAM]: "Islamic",
  [Religion.PROTESTANTISM]: "Christian",
  [Religion.CATHOLICISM]: "Catholic",
  [Religion.HINDUISM]: "Hindu",
  [Religion.BUDDHISM]: "Buddhist",
  [Religion.CONFUCIANISM]: "Confucian",
  [Religion.OTHER]: "Religion",
};

// Other takes the name Central keeps for it, when there is one.
export const religionLabel = (religion: Religion, other: string | null) => (religion === Religion.OTHER && other?.trim() ? other.trim() : RELIGION_LABEL[religion]);

type WithReligion = { id: string; text: string; religion?: Religion };

// A subject as one student reads it: when its objectives are per religion, those for All Religions and those of the religion of the student under its name;
// a student without a religion has those for All Religions under the name of the subject.
export function subjectForStudent<T extends WithReligion>(name: string, objectives: readonly T[], student: { religion: Religion | null; religion_other: string | null }) {
  if (!objectives.some((objective) => objective.religion)) return { name, objectives: [...objectives] };
  if (!student.religion) return { name, objectives: objectives.filter((objective) => !objective.religion) };
  return { name: religionLabel(student.religion, student.religion_other), objectives: objectives.filter((objective) => !objective.religion || objective.religion === student.religion) };
}
