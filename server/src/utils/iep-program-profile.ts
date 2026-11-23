import { IepTeamRole } from "../constants/iep-program";
import type { IepProgramProfile } from "../model/iep-program-model";

// Whole years and months from a birth date to a day (both as YYYY-MM-DD).
export function ageOn(birth: string, day: string): { years: number; months: number } | null {
  const [by, bm, bd] = birth.split("-").map(Number) as [number, number, number];
  const [dy, dm, dd] = day.split("-").map(Number) as [number, number, number];
  let months = (dy - by) * 12 + (dm - bm) - (dd < bd ? 1 : 0);
  if (months < 0) return null;
  return { years: Math.floor(months / 12), months: months % 12 };
}

type Person = { name: string };

// The signers in the order of the document: principal, class teachers, SE teachers, head of SE teachers, parents.
// A role with no one has one row with no name, which the page says is not assigned in Central.
export function teamOf(input: {
  principal: string | null;
  classTeachers: readonly Person[];
  seTeachers: readonly Person[];
  seHead: string | null;
  parents: readonly (Person & { relationship: "FATHER" | "MOTHER" | "GUARDIAN" })[];
}): IepProgramProfile["team"] {
  const rows = (role: IepTeamRole, people: readonly Person[]) => (people.length > 0 ? people.map((person) => ({ role, name: person.name, relationship: null })) : [{ role, name: null, relationship: null }]);
  return [
    ...rows(IepTeamRole.PRINCIPAL, input.principal ? [{ name: input.principal }] : []),
    ...rows(IepTeamRole.CLASS_TEACHER, input.classTeachers),
    ...rows(IepTeamRole.SE_TEACHER, input.seTeachers),
    ...rows(IepTeamRole.SE_HEAD, input.seHead ? [{ name: input.seHead }] : []),
    ...(input.parents.length > 0 ? input.parents.map((parent) => ({ role: IepTeamRole.PARENT, name: parent.name, relationship: parent.relationship })) : [{ role: IepTeamRole.PARENT, name: null, relationship: null }]),
  ];
}
