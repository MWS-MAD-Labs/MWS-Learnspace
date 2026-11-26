import {
  IepNarrativeText,
  IepTokenGroupText,
  IepTokenLabel,
} from "#lib/constants/copy.ts";
import type { StudentWords } from "#lib/validation/iep-report.ts";

// What a text of the teacher may say about the student, written as a word between braces and put in when the text is used.
export enum NarrativeToken {
  STUDENT_NAME = "{student_name}",
  NICK_NAME = "{nick_name}",
  CLASS = "{class}",
  PERIOD = "{period}",
  SE_TEACHER = "{teacher}",
  HOMEROOM = "{homeroom_teacher}",
  SUPPORTING_HOMEROOM = "{supporting_homeroom_teacher}",
  SUBJECT_TEACHERS = "{subject_teachers}",
  PRINCIPAL = "{principal}",
  SE_HEAD = "{se_head}",
  MOTHER = "{mother}",
  FATHER = "{father}",
  GUARDIAN = "{guardian}",
  PARENTS = "{parents}",
}

// One teacher of one subject: written {subject_teacher:Math}, whatever the case of the subject.
export const SUBJECT_TEACHER_PATTERN = /\{subject_teacher:([^}]+)\}/gi;
export const SUBJECT_TEACHER_EXAMPLE = "{subject_teacher:Math}";

export type NarrativeValues = Record<NarrativeToken, string> & {
  subjects: Record<string, string>;
};

export const NARRATIVE_TOKEN_GROUPS: {
  title: IepTokenGroupText;
  tokens: {
    token: NarrativeToken;
    label: IepTokenLabel;
  }[];
}[] = [
  {
    title: IepTokenGroupText.STUDENT,
    tokens: [
      {
        token: NarrativeToken.STUDENT_NAME,
        label: IepTokenLabel.STUDENT_NAME,
      },
      {
        token: NarrativeToken.NICK_NAME,
        label: IepTokenLabel.NICK_NAME,
      },
      {
        token: NarrativeToken.CLASS,
        label: IepTokenLabel.CLASS,
      },
      {
        token: NarrativeToken.PERIOD,
        label: IepTokenLabel.PERIOD,
      },
    ],
  },
  {
    title: IepTokenGroupText.SCHOOL,
    tokens: [
      {
        token: NarrativeToken.HOMEROOM,
        label: IepTokenLabel.HOMEROOM,
      },
      {
        token: NarrativeToken.SUPPORTING_HOMEROOM,
        label: IepTokenLabel.SUPPORTING_HOMEROOM,
      },
      {
        token: NarrativeToken.SUBJECT_TEACHERS,
        label: IepTokenLabel.SUBJECT_TEACHERS,
      },
      {
        token: NarrativeToken.SE_TEACHER,
        label: IepTokenLabel.SE_TEACHER,
      },
      {
        token: NarrativeToken.PRINCIPAL,
        label: IepTokenLabel.PRINCIPAL,
      },
      {
        token: NarrativeToken.SE_HEAD,
        label: IepTokenLabel.SE_HEAD,
      },
    ],
  },
  {
    title: IepTokenGroupText.FAMILY,
    tokens: [
      {
        token: NarrativeToken.MOTHER,
        label: IepTokenLabel.MOTHER,
      },
      {
        token: NarrativeToken.FATHER,
        label: IepTokenLabel.FATHER,
      },
      {
        token: NarrativeToken.GUARDIAN,
        label: IepTokenLabel.GUARDIAN,
      },
      {
        token: NarrativeToken.PARENTS,
        label: IepTokenLabel.PARENTS,
      },
    ],
  },
];

const GREETING = {
  FATHER: IepNarrativeText.GREETING_FATHER,
  MOTHER: IepNarrativeText.GREETING_MOTHER,
  GUARDIAN: IepNarrativeText.GREETING_GUARDIAN,
} as const;

// The name with its greeting before it, unless the name already begins with it.
const greet = (relationship: keyof typeof GREETING, name: string): string =>
  name.toLowerCase().startsWith(`${GREETING[relationship].toLowerCase()} `)
    ? name
    : `${GREETING[relationship]} ${name}`;

const ROLE_OF = {
  FATHER: IepTokenLabel.FATHER,
  MOTHER: IepTokenLabel.MOTHER,
  GUARDIAN: IepTokenLabel.GUARDIAN,
} as const;

// "Ibu A, Ibu B dan Bapak C": the names told one after the other, the last joined with the word for and.
const joinNames = (names: readonly string[]): string =>
  names.length <= 1
    ? (names[0] ?? "")
    : `${names.slice(0, -1).join(", ")} ${IepNarrativeText.AND} ${names[names.length - 1]}`;

// The words of the student in the order of the tokens. A token with nothing to say is empty, and stays in the text.
export function narrativeValues(
  report: {
    student: { full_name: string };
    class_label: string | null;
    se_teachers: readonly string[];
    student_words: StudentWords;
  },
  period: string,
): NarrativeValues {
  const words = report.student_words;
  const greeted = words.guardians.map((guardian) => ({
    relationship: guardian.relationship,
    text: greet(guardian.relationship, guardian.name),
  }));
  const first = (relationship: keyof typeof GREETING) =>
    greeted.find((item) => item.relationship === relationship)?.text ?? "";
  return {
    [NarrativeToken.STUDENT_NAME]: report.student.full_name,
    [NarrativeToken.NICK_NAME]: words.nick_name,
    [NarrativeToken.CLASS]: report.class_label ?? "",
    [NarrativeToken.PERIOD]: period,
    [NarrativeToken.SE_TEACHER]: report.se_teachers.join(", "),
    [NarrativeToken.HOMEROOM]: joinNames(words.homeroom_teachers),
    [NarrativeToken.SUPPORTING_HOMEROOM]: joinNames(
      words.supporting_homeroom_teachers,
    ),
    [NarrativeToken.SUBJECT_TEACHERS]: words.subject_teachers
      .map((item) => `${item.name} (${item.subject})`)
      .join("\n"),
    [NarrativeToken.PRINCIPAL]: words.principal ?? "",
    [NarrativeToken.SE_HEAD]: words.se_head ?? "",
    [NarrativeToken.MOTHER]: first("MOTHER"),
    [NarrativeToken.FATHER]: first("FATHER"),
    [NarrativeToken.GUARDIAN]: first("GUARDIAN"),
    [NarrativeToken.PARENTS]: joinNames(greeted.map((item) => item.text)),
    subjects: Object.fromEntries(
      words.subject_teachers.map((item) => [
        item.subject.toLowerCase(),
        item.name,
      ]),
    ),
  };
}

// Puts the words of the student in place of the tokens; a token with nothing to put stays, so the teacher sees what is missing.
export function fillTokens(
  text: string,
  values: Partial<NarrativeValues>,
): string {
  const plain = Object.values(NarrativeToken).reduce(
    (out, token) =>
      values[token] ? out.replaceAll(token, values[token]) : out,
    text,
  );
  return plain.replace(
    SUBJECT_TEACHER_PATTERN,
    (whole, subject: string) =>
      values.subjects?.[subject.trim().toLowerCase()] ?? whole,
  );
}

// What is known of this student one by one, each with the words as they are written and what they are, so the teacher can choose the one to put
// in: the nickname, one of several subject teachers, the principal, a parent. Only what the system knows is listed.
export function studentFacts(
  report: {
    student: { full_name: string };
    class_label: string | null;
    student_words: StudentWords;
  },
  period: string,
): { label: string; value: string }[] {
  const words = report.student_words;
  const facts = [
    { value: report.student.full_name, kind: IepTokenLabel.STUDENT_NAME },
    { value: words.nick_name, kind: IepTokenLabel.NICK_NAME },
    { value: report.class_label ?? "", kind: IepTokenLabel.CLASS },
    { value: period, kind: IepTokenLabel.PERIOD },
    ...words.homeroom_teachers.map((value) => ({
      value,
      kind: IepTokenLabel.HOMEROOM,
    })),
    ...words.supporting_homeroom_teachers.map((value) => ({
      value,
      kind: IepTokenLabel.SUPPORTING_HOMEROOM,
    })),
    ...words.subject_teachers.map((item) => ({
      value: item.name,
      kind: item.subject,
    })),
    { value: words.principal ?? "", kind: IepTokenLabel.PRINCIPAL },
    { value: words.se_head ?? "", kind: IepTokenLabel.SE_HEAD },
    ...words.guardians.map((guardian) => ({
      value: greet(guardian.relationship, guardian.name),
      kind: ROLE_OF[guardian.relationship],
    })),
  ];
  const seen = new Set<string>();
  return facts.flatMap((fact) => {
    const label = `${fact.value} (${fact.kind})`;
    if (fact.value.trim() === "" || seen.has(label)) return [];
    seen.add(label);
    return [{ label, value: fact.value }];
  });
}
