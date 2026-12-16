import type { IepStudentWords } from "../model/iep-report-model";

// What a text of the teacher may say about a student, written between braces, put in when the narrative is approved. The same words as the page of the
// narrative offers (and as the texts of the IEP): a word with nothing to say stays in the text, so the teacher sees what is missing.
export enum NarrativeToken {
  STUDENT_NAME = "{student_name}",
  NICK_NAME = "{nick_name}",
  CLASS = "{class}",
  PERIOD = "{period}",
  HOMEROOM = "{homeroom_teacher}",
  SUPPORTING_HOMEROOM = "{supporting_homeroom_teacher}",
  SUBJECT_TEACHERS = "{subject_teachers}",
  PRINCIPAL = "{principal}",
  MOTHER = "{mother}",
  FATHER = "{father}",
  GUARDIAN = "{guardian}",
  PARENTS = "{parents}",
}

// #N is the short way to write the nickname, as the teachers write it in their files.
export const NICK_NAME_SHORT = "#N";
const SUBJECT_TEACHER_PATTERN = /\{subject_teacher:([^}]+)\}/gi;
const GREETING = { FATHER: "Bapak", MOTHER: "Ibu", GUARDIAN: "Wali" } as const;
const AND = "dan";

export type TokenValues = Partial<Record<NarrativeToken, string>> & { subjects: Record<string, string> };

// "Ibu A, Ibu B dan Bapak C".
const joinNames = (names: readonly string[]): string => (names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} ${AND} ${names[names.length - 1]}`);

// The name with its greeting before it, unless the name already begins with it.
const greet = (relationship: keyof typeof GREETING, name: string): string => (name.toLowerCase().startsWith(`${GREETING[relationship].toLowerCase()} `) ? name : `${GREETING[relationship]} ${name}`);

export function tokenValues(student: { full_name: string; class_label: string | null }, words: IepStudentWords, period: string): TokenValues {
  const greeted = words.guardians.map((guardian) => ({ relationship: guardian.relationship, text: greet(guardian.relationship, guardian.name) }));
  const first = (relationship: keyof typeof GREETING) => greeted.find((item) => item.relationship === relationship)?.text ?? "";
  return {
    [NarrativeToken.STUDENT_NAME]: student.full_name,
    [NarrativeToken.NICK_NAME]: words.nick_name,
    [NarrativeToken.CLASS]: student.class_label ?? "",
    [NarrativeToken.PERIOD]: period,
    [NarrativeToken.HOMEROOM]: joinNames(words.homeroom_teachers),
    [NarrativeToken.SUPPORTING_HOMEROOM]: joinNames(words.supporting_homeroom_teachers),
    [NarrativeToken.SUBJECT_TEACHERS]: words.subject_teachers.map((item) => `${item.name} (${item.subject})`).join("\n"),
    [NarrativeToken.PRINCIPAL]: words.principal ?? "",
    [NarrativeToken.MOTHER]: first("MOTHER"),
    [NarrativeToken.FATHER]: first("FATHER"),
    [NarrativeToken.GUARDIAN]: first("GUARDIAN"),
    [NarrativeToken.PARENTS]: joinNames(greeted.map((item) => item.text)),
    subjects: Object.fromEntries(words.subject_teachers.map((item) => [item.subject.toLowerCase(), item.name])),
  };
}

export function fillTokens(text: string, values: TokenValues): string {
  const named = values[NarrativeToken.NICK_NAME] ? text.replaceAll(NICK_NAME_SHORT, values[NarrativeToken.NICK_NAME]) : text;
  const plain = Object.values(NarrativeToken).reduce((out, token) => (values[token] ? out.replaceAll(token, values[token]) : out), named);
  return plain.replace(SUBJECT_TEACHER_PATTERN, (whole, subject: string) => values.subjects[subject.trim().toLowerCase()] ?? whole);
}

// Any word between braces, known or not.
const BRACED = /\{[^{}\n]{1,80}\}/g;
const KNOWN = new Set<string>(Object.values(NarrativeToken));
const ONE_SUBJECT_TEACHER = /^\{subject_teacher:([^}]+)\}$/i;

// The words between braces a text uses that nothing fills: a misspelt word, or the teacher of a subject the class does not have.
export function unknownTokens(text: string, subjects: readonly string[]): string[] {
  const names = new Set(subjects.map((name) => name.trim().toLowerCase()));
  const found = (text.match(BRACED) ?? []).filter((word) => {
    if (KNOWN.has(word)) return false;
    const subject = ONE_SUBJECT_TEACHER.exec(word);
    return !subject || !names.has(subject[1]!.trim().toLowerCase());
  });
  return [...new Set(found)];
}

// The words a filled text still holds: those the student has nothing for.
export function leftTokens(filled: string): string[] {
  return [...new Set([...(filled.match(BRACED) ?? []), ...(filled.includes(NICK_NAME_SHORT) ? [NICK_NAME_SHORT] : [])])];
}

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
// The month of a monthly report as its texts name it, "December 2026", from "2026-12".
export const monthLabel = (month: string) => `${MONTH_NAMES[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
