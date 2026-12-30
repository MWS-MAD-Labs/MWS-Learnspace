import type { Content, TableCell, TDocumentDefinitions } from "pdfmake/interfaces";
import { SCHOOL_COLOR } from "../constants/school";
import {
  IEP_PROGRAM_CONSENT_LABEL,
  IEP_PROGRAM_NEED_BASIS_LABEL,
  IEP_PROGRAM_PERIOD_WORDS,
  IEP_PROGRAM_GENDER_LABEL,
  IEP_PROGRAM_RELATION_LABEL,
  IEP_PROGRAM_SECTION_TITLE,
  IEP_PROGRAM_STATUS_LABEL,
  IEP_PROGRAM_TEAM_ROLE_LABEL,
  IEP_PROGRAM_UNIT_WORDS,
  IEP_PROGRAM_WEEKDAY_LABEL,
  IepProgramPdfText as Text,
} from "../constants/iep-program-pdf";
import { IepAdaptation, IepByTimetable, IepProgramSection, IepWeekday } from "../constants/iep-program";
import type { IepProgramResponse } from "../model/iep-program-model";
import { MARGIN, checkMark, grid, label, pdfmake, rainbowFrame, rainbowStrip, schoolBanner, schoolFooter } from "./pdf-kit";

type Program = IepProgramResponse;
type Amount = { from: number; to: number | null; unit: keyof typeof IEP_PROGRAM_UNIT_WORDS };
type Rate = { times_from: number; times_to: number | null; every: number; per: keyof typeof IEP_PROGRAM_PERIOD_WORDS };

const WEEKDAYS = Object.values(IepWeekday);
const SECTIONS = Object.values(IepProgramSection);

const amountLabel = (amount: Amount | IepByTimetable | null): string => {
  if (!amount) return "";
  if (amount === IepByTimetable.TIMETABLE) return Text.AS_TIMETABLE;
  const last = amount.to ?? amount.from;
  const range = amount.to === null ? `${amount.from}` : `${amount.from} to ${amount.to}`;
  return `${range} ${IEP_PROGRAM_UNIT_WORDS[amount.unit][last === 1 ? 0 : 1]}`;
};

const rateLabel = (rate: Rate | IepByTimetable | null): string => {
  if (!rate) return "";
  if (rate === IepByTimetable.TIMETABLE) return Text.AS_TIMETABLE;
  const last = rate.times_to ?? rate.times_from;
  const times = rate.times_to === null ? `${rate.times_from}` : `${rate.times_from} to ${rate.times_to}`;
  const period = rate.every === 1 ? IEP_PROGRAM_PERIOD_WORDS[rate.per][0] : `${rate.every} ${IEP_PROGRAM_PERIOD_WORDS[rate.per][1]}`;
  return `${times} ${last === 1 ? "time" : "times"} per ${period}`;
};

const daysLabel = (days: readonly IepWeekday[]): string => {
  const chosen = WEEKDAYS.filter((day) => days.includes(day));
  if (chosen.length === 0) return "";
  if (chosen.length === 1) return `Every ${IEP_PROGRAM_WEEKDAY_LABEL[chosen[0]!]}`;
  const first = WEEKDAYS.indexOf(chosen[0]!);
  const inARow = chosen.every((day, index) => WEEKDAYS.indexOf(day) === first + index);
  if (inARow && chosen.length >= 3) return `${IEP_PROGRAM_WEEKDAY_LABEL[chosen[0]!]} to ${IEP_PROGRAM_WEEKDAY_LABEL[chosen.at(-1)!]}`;
  return chosen.map((day) => IEP_PROGRAM_WEEKDAY_LABEL[day]).join(", ");
};

const lines = (text: string) => text.split(/\r?\n/).map((line) => line.trim()).filter((line) => line !== "");

export const iepProgramFileName = (program: Pick<Program, "student" | "semester">) =>
  `${program.student.full_name} - IEP ${program.semester.name}.pdf`.replace(/[^A-Za-z0-9 ._-]/g, "").replace(/\s+/g, " ").trim();

// The title of a part is the heading row of a table, as the parts under it are.
const band = (title: string): Content => ({ ...(grid([[label(title)]], ["*"]) as object), margin: [0, 6, 0, -0.5], headlineLevel: 1 }) as Content;

// A table of labels and what they say.
const facts = (rows: [string, string | Content][], widths: (number | string)[] = [130, "*"]): Content => grid(rows.map(([name, value]): TableCell[] => [label(name), typeof value === "string" ? value : (value as TableCell)]), widths);

// A table with a title row over its rows of labels and what they say.
const titled = (title: string, rows: [string, string | Content][]): Content => grid([[label(title, { colSpan: 2 }), {}], ...rows.map(([name, value]): TableCell[] => [{ text: name, bold: true, color: SCHOOL_COLOR }, value as TableCell])], [130, "*"], { headerRows: 1, keepWithHeaderRows: 1 });

const mark = (on: boolean): TableCell => (on ? checkMark(70) : "");

// The services table of the paper: a row for each choice with its mark in the column of Modification, Accommodation or Option.
// `title` is a row of its own over the heading row.
const adaptations = (column: string, rows: { name: string; adaptation: IepAdaptation | null }[], title?: string): Content =>
  grid(
    [
      ...(title ? [[label(title, { colSpan: 4 }), {}, {}, {}] as TableCell[]] : []),
      [label(column), label(Text.MODIFICATION, { alignment: "center" }), label(Text.ACCOMMODATION, { alignment: "center" }), label(Text.OPTION, { alignment: "center" })],
      ...rows.map((row): TableCell[] => [row.name, mark(row.adaptation === IepAdaptation.MODIFICATION), mark(row.adaptation === IepAdaptation.ACCOMMODATION), mark(row.adaptation === IepAdaptation.OPTION)]),
    ],
    ["*", 70, 70, 70],
    { headerRows: title ? 2 : 1 },
  );

// What is expected of the student over the semester, how it is taught, and how it is assessed.
const learningTable = (rows: Program["content"]["GOALS"]["learning"]): Content =>
  grid(
    [
      [label(Text.LEARNING), label(Text.LEARNING_STRATEGIES), label(Text.ASSESSMENT_METHODS)],
      ...rows.map((row): TableCell[] => [row.expectation, row.strategies.length > 0 ? { ul: row.strategies } : "", row.assessments.length > 0 ? { ul: row.assessments } : ""]),
    ],
    ["*", 150, 150],
    { headerRows: 1, keepWithHeaderRows: 1, dontBreakRows: false },
  );

const heading = (section: IepProgramSection): Content => band(`${SECTIONS.indexOf(section) + 1}. ${IEP_PROGRAM_SECTION_TITLE[section]}`);

export function iepProgramDocument(program: Program): TDocumentDefinitions {
  const content = program.content;
  const profile = program.profile;
  const identity: [string, string][] = [
    [Text.GENDER, IEP_PROGRAM_GENDER_LABEL[profile.gender]],
    [Text.BIRTH_DATE, `${profile.birth_date ?? ""}${profile.age ? ` (${profile.age.years} years ${profile.age.months} months)` : ""}`],
    [Text.ADDRESS, profile.address ?? ""],
    [Text.PARENTS, profile.parents.map((parent) => `${parent.name}${parent.relationship ? ` (${IEP_PROGRAM_RELATION_LABEL[parent.relationship]})` : ""}`).join(", ")],
    [Text.PHONE, profile.phone ?? ""],
    [Text.NEED_BASIS, content.IDENTITY.need_basis ? IEP_PROGRAM_NEED_BASIS_LABEL[content.IDENTITY.need_basis] : ""],
    [Text.PLACEMENT, content.IDENTITY.placement ?? ""],
  ];
  const nonAcademic = content.SERVICES.non_academic;
  const nonAcademicRows = ([[Text.DURATION, amountLabel(nonAcademic.duration)], [Text.FREQUENCY, rateLabel(nonAcademic.frequency)], [Text.LOCATION, nonAcademic.location ?? ""]] as [string, string][]).filter(([, value]) => value !== "");
  const accommodations = ([
    [Text.INSTRUCTIONAL, content.SERVICES.accommodations.instructional],
    [Text.ENVIRONMENT, content.SERVICES.accommodations.environment],
    [Text.ASSESSMENT, content.SERVICES.accommodations.assessment],
  ] as [string, string[]][]).filter(([, items]) => items.length > 0);
  const consent = content.CONSENT;
  // Other evidence is one of the ways progress is measured, under the methods chosen.
  const evidence: Content[] = [
    ...(content.MEASURES.methods.length > 0 ? [{ ul: content.MEASURES.methods }] : []),
    ...(content.MEASURES.other ? [{ text: [{ text: `${Text.OTHER}\n`, bold: true }, content.MEASURES.other] }] : []),
  ];

  const body: Content[] = [
    facts([
      [Text.STUDENT_NAME, program.student.full_name],
      [Text.NIS, program.student.nis ?? ""],
      [Text.SEMESTER, program.semester.name],
      ...(profile.unit ? ([[Text.UNIT, profile.unit]] as [string, string][]) : []),
      [Text.PERIOD, `${program.semester.start_date} to ${program.semester.end_date}`],
      [Text.STATUS, IEP_PROGRAM_STATUS_LABEL[program.status]],
      ...(program.approved_by ? ([[Text.APPROVED_BY, `${program.approved_by}${program.approved_at ? ` on ${program.approved_at.slice(0, 10)}` : ""}`]] as [string, string][]) : []),
    ]),
    heading(IepProgramSection.IDENTITY),
    facts(identity),
    heading(IepProgramSection.TEAM),
    grid(
      [[label(Text.ROLE), label(Text.NAME)], ...profile.team.map((member): TableCell[] => [IEP_PROGRAM_TEAM_ROLE_LABEL[member.role], `${member.name ?? ""}${member.name && member.relationship ? ` (${IEP_PROGRAM_RELATION_LABEL[member.relationship]})` : ""}`])],
      [160, "*"],
      { headerRows: 1 },
    ),
    heading(IepProgramSection.PERFORMANCE),
    ...(content.PERFORMANCE.assessments ? [facts([[Text.ASSESSMENTS, content.PERFORMANCE.assessments]])] : []),
    ...(content.PERFORMANCE.strengths.length > 0 ? [titled(Text.STRENGTHS, content.PERFORMANCE.strengths.map((item): [string, string] => [item.area, item.text]))] : []),
    ...(content.PERFORMANCE.needs.length > 0 ? [titled(Text.NEEDS, content.PERFORMANCE.needs.map((item): [string, string] => [item.area, item.text]))] : []),
    ...(content.PERFORMANCE.impacts.length > 0 ? [titled(Text.IMPACT, content.PERFORMANCE.impacts.map((item): [string, string] => [item.area, item.text]))] : []),
    heading(IepProgramSection.SERVICES),
    adaptations(Text.SUBJECT, content.SERVICES.subjects.map((entry) => ({ name: entry.subject, adaptation: entry.adaptation })), Text.ACADEMIC),
    ...(nonAcademicRows.length > 0 ? [titled(Text.NON_ACADEMIC, nonAcademicRows)] : []),
    ...(nonAcademic.items.length > 0 ? [adaptations(Text.SERVICE, nonAcademic.items.map((entry) => ({ name: entry.item, adaptation: entry.adaptation })), nonAcademicRows.length > 0 ? undefined : Text.NON_ACADEMIC)] : []),
    ...(accommodations.length > 0 ? [titled(Text.ACCOMMODATIONS, accommodations.map(([title, items]): [string, Content] => [title, { ul: items }]))] : []),
    heading(IepProgramSection.GOALS),
    ...content.GOALS.goals.map((goal) =>
      grid(
        [
          [label(`${Text.LONG_GOAL} ${goal.number}`, { colSpan: 2 }), {}],
          [{ text: goal.statement, colSpan: 2 }, {}],
          ...goal.short_goals.map((short): TableCell[] => [
            { text: short.number, bold: true, color: SCHOOL_COLOR },
            { stack: [{ text: short.statement }, ...short.strategies.map((strategy): Content => ({ text: [{ text: `${strategy.title}\n`, bold: true }, strategy.description], margin: [0, 3, 0, 0] }))] },
          ]),
        ],
        [96, "*"],
        { headerRows: 1, keepWithHeaderRows: 1 },
      ),
    ),
    ...(content.GOALS.learning.length > 0 ? [learningTable(content.GOALS.learning)] : []),
    heading(IepProgramSection.SCHEDULE),
    ...content.SCHEDULE.services.map((service) =>
      titled(
        service.name,
        ([
          [Text.DAYS, daysLabel(service.days)],
          [Text.MODIFICATION, service.modification ? Text.AS_STATED : ""],
          [Text.ACCOMMODATION, service.accommodation ? Text.AS_STATED : ""],
          [Text.DURATION, amountLabel(service.duration)],
          [Text.FREQUENCY, rateLabel(service.frequency)],
          [Text.LOCATION, service.location],
          [Text.FOCUS, service.focus],
        ] as [string, string][]).filter(([, value]) => value !== ""),
      ),
    ),
    heading(IepProgramSection.MEASURES),
    facts([
      [Text.METHODS, evidence.length > 0 ? ({ stack: evidence } as Content) : Text.NONE],
      [Text.COMMUNICATION, content.MEASURES.communication.length > 0 ? ({ ul: content.MEASURES.communication } as unknown as Content) : Text.NONE],
    ]),
    heading(IepProgramSection.HOME),
    ...(content.HOME.items.length > 0 ? [grid(content.HOME.items.map((item): TableCell[] => [{ text: item.title ?? "", bold: true, color: SCHOOL_COLOR }, { stack: lines(item.text).map((text): Content => ({ text })) }]), [130, "*"])] : []),
    // Short enough to stand on one page whole, the signatures with the decision they are for.
    { unbreakable: true, stack: [
      heading(IepProgramSection.CONSENT),
      ...(consent.decision ? [facts([[Text.DECISION, IEP_PROGRAM_CONSENT_LABEL[consent.decision]], [Text.FULL_NAME, consent.name], [Text.DATE, consent.date ?? ""]])] : []),
    grid([[label(Text.PARENT, { alignment: "center" }), label(Text.COORDINATOR, { alignment: "center" })], [{ text: "", margin: [0, 28, 0, 28] }, ""]], ["*", "*"]),
    ] },
  ];

  return {
    pageSize: "A4",
    pageMargins: [MARGIN, MARGIN, MARGIN, MARGIN],
    defaultStyle: { font: "Times", fontSize: 10, lineHeight: 1.2 },
    background: rainbowFrame,
    info: { title: `${Text.TITLE}, ${program.student.full_name}` },
    // A heading is not left alone at the foot of a page: the first node after its table is its own title.
    pageBreakBefore: (current, queries) => current.headlineLevel === 1 && queries.getFollowingNodesOnPage().length <= 1,
    footer: schoolFooter(`${Text.FOOTER} ${program.student.full_name}.`),
    content: [schoolBanner(Text.TITLE), rainbowStrip(), ...body],
  };
}

export async function renderIepProgramPdf(program: Program): Promise<Uint8Array> {
  return new Uint8Array(await pdfmake.createPdf(iepProgramDocument(program)).getBuffer());
}
