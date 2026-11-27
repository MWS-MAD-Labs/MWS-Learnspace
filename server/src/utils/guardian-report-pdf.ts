import { readFileSync } from "node:fs";
import pdfmake from "pdfmake";
import { SCHOOL_COLOR, SCHOOL_COLOR_SOFT, SCHOOL_LETTERHEAD } from "../constants/school";
import type { Content, TableCell, TDocumentDefinitions } from "pdfmake/interfaces";
import { IepReportType } from "../generated/prisma/client";
import type { GuardianCopy } from "../model/iep-report-model";
import { IEP_GOAL_ACHIEVEMENT_TITLE, IEP_REPORT_WORDS } from "../constants/iep";
import { groupWeeksByMonth, sheetGoals, sheetGroups, sheetMonthScore, sheetPhotos, sheetWeekNotes } from "./iep-report-sheet";
import { splitPoints } from "./iep-points";

// Nothing in the sheet reaches for a file or an address: it is made from the report and the photos given, in the standard serif of PDF.
const FONT = { normal: "Times-Roman", bold: "Times-Bold", italics: "Times-Italic", bolditalics: "Times-BoldItalic" };
pdfmake.setUrlAccessPolicy(() => false);
// Only the names of the four standard fonts may be asked for, which are inside the library.
pdfmake.setLocalAccessPolicy((path) => Object.values(FONT).includes(path));
pdfmake.setFonts({ Times: FONT });

const TYPE_LABEL: Record<IepReportType, string> = {
  [IepReportType.WEEKLY]: "Weekly",
  [IepReportType.MONTHLY]: "Monthly",
  [IepReportType.MID_SEMESTER]: "Mid Semester",
  [IepReportType.SEMESTER]: "Semester",
};

// The scoring guide of the sheet, as the school wrote it.
const SCORES = [
  { name: "Not Yet Observed", meaning: "Ananda belum menunjukkan kemampuan tersebut dalam konteks yang diamati. Perilaku atau skill belum muncul meskipun sudah diberikan kesempatan, dukungan, atau contoh. Ananda masih sangat membutuhkan penyesuaian lingkungan dan intervensi awal." },
  { name: "Emerging", meaning: "Ananda mulai menunjukkan kemampuan, namun kemampuan ini muncul sesekali dan masih memerlukan bantuan yang cukup intens." },
  { name: "Developing", meaning: "Ananda menunjukkan kemampuan lebih sering, namun masih membutuhkan dukungan atau pengingat pada situasi tertentu. Skill sudah mulai terbentuk, tetapi belum stabil di berbagai konteks atau ketika tuntutan meningkat." },
  { name: "Consistent", meaning: "Ananda menunjukkan kemampuan secara konsisten dalam sebagian besar situasi. Dukungan masih dibutuhkan, namun bersifat minimal atau preventif. Anak mampu mempertahankan kemampuan tersebut." },
  { name: "Independent", meaning: "Ananda menunjukkan kemampuan secara mandiri dan stabil di berbagai situasi tanpa bantuan langsung. Anak mampu menginisiasi, mempertahankan, dan menggeneralisasi skill tersebut secara fungsional dalam lingkungan sekolah." },
] as const;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MARGIN = 45.35; // 16 mm, as the sheet on screen
const LABEL = SCHOOL_COLOR_SOFT;
const LOGO = readFileSync(new URL("../assets/millennia-logo.svg", import.meta.url), "utf8");
// The standard fonts of PDF have no check mark, so the score is marked with a cross.
const MARK = "X";

const dayLabel = (iso: string) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;
const periodLabel = (start: string, end: string) => `${dayLabel(start)} to ${dayLabel(end)} ${end.slice(0, 4)}`;
// "Week 2, Nov": the week of the month, four at most, as the sheet says it before the school calendar is known.
const weekShort = (week: string) => `Week ${Math.min(4, Math.floor((Number(week.slice(8, 10)) - 1) / 7) + 1)}, ${MONTHS[Number(week.slice(5, 7)) - 1]}`;
// "Week 2": under its month, which the heading above already says.
const weekOnly = (week: string) => `Week ${Math.min(4, Math.floor((Number(week.slice(8, 10)) - 1) / 7) + 1)}`;
const weekName = (week: string) => `Week ${Math.min(4, Math.floor((Number(week.slice(8, 10)) - 1) / 7) + 1)}, ${MONTHS_LONG[Number(week.slice(5, 7)) - 1]} ${week.slice(0, 4)}`;
const lines = (text: string) => splitPoints(text);
// "July 2026", the month a group of weeks is under.
const monthTitle = (month: string) => `${MONTHS_LONG[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;

const label = (text: string, extra: Record<string, unknown> = {}): TableCell => ({ text, bold: true, fillColor: LABEL, color: SCHOOL_COLOR, ...extra });

const GRID = { hLineWidth: () => 0.5, vLineWidth: () => 0.5, hLineColor: () => "#000000", vLineColor: () => "#000000", paddingLeft: () => 5, paddingRight: () => 5, paddingTop: () => 3, paddingBottom: () => 3 };
const grid = (body: TableCell[][], widths: (number | string)[], extra: Record<string, unknown> = {}): Content => ({ table: { widths, body, dontBreakRows: true, ...extra }, layout: GRID, margin: [0, 0, 0, 8] });

export const guardianReportTitle = (type: IepReportType) => `${TYPE_LABEL[type]} Report`;

// The name of the file, plain letters only so every system keeps it.
export const guardianReportFileName = (report: Pick<GuardianCopy, "student" | "report_type" | "period_start" | "period_end">) =>
  `${report.student.full_name} - ${guardianReportTitle(report.report_type)} ${report.period_start} to ${report.period_end}.pdf`.replace(/[^A-Za-z0-9 ._-]/g, "").replace(/\s+/g, " ").trim();

// The sheet a guardian keeps, laid out as the sheet that is printed for the staff: the facts, each goal with its score marked, the strategy
// and the outcome, the scoring guide, the notes of the weeks, the photos, and the room for the signatures. `photos` holds the bytes (JPEG or
// PNG) of the photos by attachment.
export function guardianReportDocument(copy: GuardianCopy, photos: ReadonlyMap<string, Uint8Array> = new Map()): TDocumentDefinitions {
  const snapshot = copy.snapshot;
  const groups = sheetGroups(sheetGoals(snapshot));
  const notes = [...sheetWeekNotes(snapshot)].reverse();
  const words = IEP_REPORT_WORDS[copy.report_type];
  const weekly = copy.report_type === IepReportType.WEEKLY;
  const mid = copy.report_type === IepReportType.MID_SEMESTER;
  const when = weekly ? weekName(copy.period_start) : periodLabel(copy.period_start, copy.period_end);
  // The notes of the weeks in a table of their own under a heading: each week in a row with its name in a narrow column, under its month, the first
  // month first; a week with nothing to say is left out. A weekly report has the one week, so the rows have no name.
  const noteTable = (title: string, pick: (note: (typeof notes)[number]) => string[]): Content[] => {
    const groups = (weekly ? [{ month: "", items: notes }] : groupWeeksByMonth(notes)).map((group) => ({ ...group, items: group.items.filter((week) => pick(week).length > 0) })).filter((group) => group.items.length > 0);
    if (groups.length === 0) return [];
    const many = notes.length > 1;
    const width = many ? 2 : 1;
    const body: TableCell[][] = [[label(title, { colSpan: width }), ...(many ? [{}] : [])]];
    for (const group of groups) {
      if (!weekly) body.push([{ text: monthTitle(group.month), bold: true, color: SCHOOL_COLOR, colSpan: width }, ...(many ? [{}] : [])]);
      for (const week of group.items) {
        const stack: Content = { stack: pick(week).map((text): Content => ({ text, margin: [0, 0, 0, 2] })) };
        body.push(many ? [{ text: weekly ? weekShort(week.week_starting) : weekOnly(week.week_starting), bold: true, color: "#555555" }, stack] : [stack]);
      }
    }
    return [grid(body, many ? [70, "*"] : ["*"], { dontBreakRows: true })];
  };
  const goalTables: Content[] = groups.flatMap((group) =>
    group.sections.flatMap((section, position): Content[] => {
      const heading: Content[] =
        position === 0 && (groups.length > 1 || group.long)
          ? [{ stack: [{ text: group.long ? `Long Term Goal ${group.long.number}: ${group.long.area}` : "Other Goals", bold: true }, ...(group.long ? [{ text: group.long.statement, italics: true }] : [])], margin: [0, 4, 0, 4] }]
          : [];
      const mark = (score: number) => ({ text: section.latest.score === score ? MARK : "", bold: true, alignment: "center" as const });
      const goalWords: Content[] = [...lines(section.goal.goal_text).map((text): Content => ({ text, margin: [0, 0, 0, 2] })), ...(section.goal.short_goal ? [{ text: `from ${section.goal.short_goal.number}`, italics: true, fontSize: 9 } as Content] : [])];
      const goal: Content = grid(
        [
          [label(words.addressed), ...SCORES.map((score, index) => label(`${index + 1} (${score.name})`, { alignment: "center", fontSize: 7.5 }))],
          [{ stack: goalWords }, ...SCORES.map((_, index) => mark(index + 1))],
          [label("Support Provided/Strategy Used", { colSpan: 6 }), {}, {}, {}, {}, {}],
          [{ text: section.latest.strategy_support, colSpan: 6 }, {}, {}, {}, {}, {}],
          [label("Response/Outcome", { colSpan: 6 }), {}, {}, {}, {}, {}],
          [{ text: section.latest.response_outcome, colSpan: 6 }, {}, {}, {}, {}, {}],
        ],
        ["*", 48, 48, 48, 48, 48],
      );
      // The score of a week is marked under its number, as it is in the table of the goal above.
      const rowOf = (entry: (typeof section.earlier)[number]): TableCell[] => [{ text: weekly ? weekShort(entry.week_starting) : weekOnly(entry.week_starting), bold: true }, ...SCORES.map((_, index) => ({ text: entry.score === index + 1 ? MARK : "", bold: true, alignment: "center" as const })), entry.response_outcome];
      // A week says its earlier weeks; a month or a semester says every week of it, month by month, the first month first.
      const progress: TableCell[][] = weekly
        ? section.earlier.map(rowOf)
        : groupWeeksByMonth([section.latest, ...section.earlier]).flatMap((group): TableCell[][] => [[{ text: monthTitle(group.month), bold: true, color: SCHOOL_COLOR, colSpan: 7 }, {}, {}, {}, {}, {}, {}], ...group.items.map(rowOf)]);
      const earlier: Content[] =
        section.earlier.length > 0
          ? [{ text: words.earlier, bold: true, margin: [0, 0, 0, 2] }, grid([[label("Period"), ...SCORES.map((_, index) => label(String(index + 1), { alignment: "center" })), label("Response/Outcome")], ...progress], [90, 22, 22, 22, 22, 22, "*"])]
          : [];
      // The middle of the semester says of each goal how it began, what was done and where it stands.
      const said = copy.report_type === IepReportType.MID_SEMESTER ? snapshot.goal_notes?.find((note) => note.goal_id === section.goal.goal_id)?.text.trim() : undefined;
      const achievement: Content[] = said ? [grid([[label(IEP_GOAL_ACHIEVEMENT_TITLE)], [{ stack: lines(said).map((text): Content => ({ text, margin: [0, 0, 0, 2] })) }]], ["*"])] : [];
      return [...heading, goal, ...earlier, ...achievement];
    }),
  );
  const pictures = sheetPhotos(snapshot).flatMap((photo) => {
    const bytes = photos.get(photo.attachment_id);
    return bytes ? [{ photo, bytes }] : [];
  });
  const documentation: Content[] =
    pictures.length > 0
      ? [
          { text: "E. Documentation", bold: true, margin: [0, 6, 0, 4], headlineLevel: 1 },
          {
            columns: [0, 1].map((column) => ({
              width: "*",
              stack: pictures.filter((_, index) => index % 2 === column).map(({ photo, bytes }) => ({ stack: [{ image: `data:image/jpeg;base64,${Buffer.from(bytes).toString("base64")}`, width: 230 }, { text: weekShort(photo.week_starting), fontSize: 9, margin: [0, 2, 0, 8] }], unbreakable: true })),
            })),
            columnGap: 12,
          },
        ]
      : [];
  const generalBody: Content[] = [
      { text: `A. ${words.progress}`, bold: true, margin: [0, 4, 0, 4] },
      ...goalTables,
      { text: "Scoring Guide", bold: true, margin: [0, 2, 0, 2] },
      grid(SCORES.map((score, index): TableCell[] => [label(`${index + 1} = ${score.name}`), { text: score.meaning, fontSize: 8.5 }]), [110, "*"]),
      // What the teacher made of the period and what the parents are asked to do, after the scores they stand on.
      ...(snapshot.narrative?.trim() ? [grid([[label(words.observation)], [{ stack: lines(snapshot.narrative).map((text): Content => ({ text, margin: [0, 0, 0, 2] })) }]], ["*"])] : []),
      ...(snapshot.recommendations?.length ? [grid([[label(words.recommendations)], [{ ul: snapshot.recommendations, margin: [0, 0, 0, 2] }]], ["*"])] : []),
      ...noteTable(`B. ${words.strengths}`, (week) => lines(week.strengths)),
      ...noteTable(`C. ${words.challenges}`, (week) => lines(week.challenges)),
      ...noteTable("Special Note", (week) => (week.special_note ? lines(week.special_note) : [])),
      ...noteTable("D. Home-School Connection", (week) => week.home_school_points),
      ...documentation,
  ];
  // The middle of the semester as the school writes it: the goals, a table of scores with the score marked, what was said of each goal, and what the
  // parents are asked to do. The weeks and the photos are in the monthly reports.
  const sections = sheetGoals(snapshot);
  const markedAt = (score: number, at: number) => ({ text: score === at ? MARK : "", bold: true, alignment: "center" as const });
  const monthTitles = [...new Set(snapshot.entries.map((entry) => entry.week_starting.slice(0, 7)))].sort();
  const midBody: Content[] = [
    { text: "A. Goals", bold: true, margin: [0, 4, 0, 4] },
    grid(sections.map((section): TableCell[] => [{ text: `Goal ${section.number}`, bold: true }, { stack: lines(section.goal.goal_text).map((text): Content => ({ text })) }]), [52, "*"]),
    { text: `B. ${words.progress}`, bold: true, margin: [0, 4, 0, 4] },
    grid(
      [[label("Goal"), ...SCORES.map((score, index) => label(`${index + 1} (${score.name})`, { alignment: "center", fontSize: 7.5 }))], ...sections.map((section): TableCell[] => [{ text: `Goal ${section.number}: ${lines(section.goal.goal_text)[0] ?? ""}` }, ...SCORES.map((_, index) => markedAt(section.latest.score, index + 1))])],
      ["*", 48, 48, 48, 48, 48],
    ),
    ...(monthTitles.length > 0
      ? [
          { text: "Scores by Month", bold: true, margin: [0, 2, 0, 2] } as Content,
          grid(
            [[label("Goal"), ...monthTitles.map((month) => label(monthTitle(month), { alignment: "center", fontSize: 8 }))], ...sections.map((section): TableCell[] => [{ text: `Goal ${section.number}` }, ...monthTitles.map((month) => ({ text: String(sheetMonthScore(snapshot, section.goal.goal_id, month) ?? "-"), alignment: "center" as const }))])],
            ["*", ...monthTitles.map(() => 62)],
          ),
        ]
      : []),
    { text: `C. ${IEP_GOAL_ACHIEVEMENT_TITLE}`, bold: true, margin: [0, 4, 0, 4], headlineLevel: 1 },
    ...sections.map((section): Content => {
      const said = snapshot.goal_notes?.find((note) => note.goal_id === section.goal.goal_id)?.text.trim();
      return {
        stack: [{ text: `Goal ${section.number}: ${lines(section.goal.goal_text)[0] ?? ""}`, bold: true, margin: [0, 0, 0, 2] }, ...(said ? lines(said).map((text): Content => ({ text, margin: [0, 0, 0, 3] })) : [{ text: "-" } as Content])],
        margin: [0, 0, 0, 8],
      };
    }),
    ...(snapshot.recommendations?.length ? [{ text: `D. ${words.recommendations}`, bold: true, margin: [0, 4, 0, 4], headlineLevel: 1 } as Content, { ul: snapshot.recommendations, margin: [0, 0, 0, 8] } as Content] : []),
    { text: "Scoring Guide", bold: true, margin: [0, 2, 0, 2] },
    grid(SCORES.map((score, index): TableCell[] => [label(`${index + 1} = ${score.name}`), { text: score.meaning, fontSize: 8.5 }]), [110, "*"]),
  ];
  return {
    pageSize: "A4",
    pageMargins: [MARGIN, MARGIN, MARGIN, MARGIN],
    defaultStyle: { font: "Times", fontSize: 10, lineHeight: 1.2 },
    info: { title: `${guardianReportTitle(copy.report_type)}, ${copy.student.full_name}` },
    // A heading is not left alone at the foot of a page.
    pageBreakBefore: (current, queries) => current.headlineLevel === 1 && queries.getFollowingNodesOnPage().length === 0,
    // On every page: the school and the site on the left, that it is confidential in the middle, and the page on the right.
    footer: (page: number, pages: number) => ({
      margin: [MARGIN, 8, MARGIN, 0],
      fontSize: 8,
      color: "#555555",
      columns: [
        { text: `${SCHOOL_LETTERHEAD.NAME} | ${SCHOOL_LETTERHEAD.WEBSITE}`, width: "*" },
        { text: `Confidential: written for the family of ${copy.student.full_name}.`, width: "auto", alignment: "center" },
        { text: `Page ${page} of ${pages}`, width: "*", alignment: "right" },
      ],
    }),
    content: [
      {
        columns: [
          { svg: LOGO, width: 62 },
          {
            width: "*",
            alignment: "center",
            stack: [
              { text: SCHOOL_LETTERHEAD.NAME.toUpperCase(), bold: true, fontSize: 14, color: SCHOOL_COLOR, characterSpacing: 0.6, margin: [0, 0, 0, 1] },
              ...SCHOOL_LETTERHEAD.ADDRESS_LINES.map((text): Content => ({ text, fontSize: 8.5 })),
              { text: `${SCHOOL_LETTERHEAD.PHONE} | ${SCHOOL_LETTERHEAD.WEBSITE} | ${SCHOOL_LETTERHEAD.EMAIL}`, fontSize: 8.5 },
            ],
          },
          { text: "", width: 62 },
        ],
        columnGap: 8,
        margin: [0, 0, 0, 4],
      },
      { canvas: [{ type: "line", x1: 0, y1: 0, x2: 595.28 - MARGIN * 2, y2: 0, lineWidth: 2, lineColor: SCHOOL_COLOR }], margin: [0, 0, 0, 12] },
      { text: `${TYPE_LABEL[copy.report_type].toUpperCase()} IEP PROGRESS REPORT`, bold: true, fontSize: 14, alignment: "center", margin: [0, 0, 0, 12] },
      grid(
        [
          [label("Student's Name"), copy.student.full_name],
          [label("Grade/Class"), copy.class_label ?? ""],
          [label(words.when), when],
          [label("Special Ed. Teacher"), copy.se_teachers.join(", ")],
        ],
        [110, "*"],
      ),
      ...(mid ? midBody : generalBody),
      grid(
        [
          [label("SE Teacher", { alignment: "center" }), label("Coordinator SE", { alignment: "center" })],
          [{ text: "", margin: [0, 28, 0, 28] }, ""],
        ],
        ["*", "*"],
        { unbreakable: true },
      ),
    ],
  };
}

export async function renderGuardianPdf(copy: GuardianCopy, photos: ReadonlyMap<string, Uint8Array> = new Map()): Promise<Uint8Array> {
  return new Uint8Array(await pdfmake.createPdf(guardianReportDocument(copy, photos)).getBuffer());
}
