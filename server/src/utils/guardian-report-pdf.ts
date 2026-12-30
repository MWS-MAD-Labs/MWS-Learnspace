import type { Content, TableCell, TDocumentDefinitions } from "pdfmake/interfaces";
import { IepReportType } from "../generated/prisma/client";
import type { GuardianCopy } from "../model/iep-report-model";
import { IEP_GOAL_ACHIEVEMENT_TITLE, IEP_REPORT_WORDS } from "../constants/iep";
import { groupWeeksByMonth, sheetGoals, sheetGroups, sheetMonthScore, sheetPhotos, sheetWeekNotes } from "./iep-report-sheet";
import { splitPoints } from "./iep-points";
import { SCHOOL_COLOR } from "../constants/school";
import { MARGIN, checkMark, grid, label, pdfmake, rainbowFrame, rainbowStrip, schoolBanner, schoolFooter } from "./pdf-kit";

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
  // The title of a part is the heading row of a table, as the parts under it are: one shaded row across the width, the table of the part right under it.
  const band = (title: string, extra: Record<string, unknown> = {}): Content => ({ ...(grid([[label(title)]], ["*"]) as object), margin: [0, 6, 0, -0.5], ...extra }) as Content;
  const goalTables: Content[] = groups.flatMap((group) =>
    group.sections.flatMap((section, position): Content[] => {
      const heading: Content[] =
        position === 0 && (groups.length > 1 || group.long)
          ? [grid(group.long ? [group.long.area ? [label(`Long Term Goal ${group.long.number}`), label(group.long.area)] : [label(`Long Term Goal ${group.long.number}`, { colSpan: 2 }), {}], [{ text: group.long.statement, colSpan: 2 }, {}]] : [[label("Other Goals", { colSpan: 2 }), {}]], [96, "*"], { headerRows: 1, keepWithHeaderRows: 1 })]
          : [];
      const mark = (score: number): TableCell => (section.latest.score === score ? checkMark(48) : "");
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
      const rowOf = (entry: (typeof section.earlier)[number]): TableCell[] => [{ text: weekly ? weekShort(entry.week_starting) : weekOnly(entry.week_starting), bold: true }, ...SCORES.map((_, index): TableCell => (entry.score === index + 1 ? checkMark(22) : "")), entry.response_outcome];
      // A week says its earlier weeks; a month or a semester says every week of it, month by month, the first month first.
      const progress: TableCell[][] = weekly
        ? section.earlier.map(rowOf)
        : groupWeeksByMonth([section.latest, ...section.earlier]).flatMap((group): TableCell[][] => [[{ text: monthTitle(group.month), bold: true, color: SCHOOL_COLOR, colSpan: 7 }, {}, {}, {}, {}, {}, {}], ...group.items.map(rowOf)]);
      const earlier: Content[] =
        section.earlier.length > 0
          ? [band(words.earlier), grid([[label("Period"), ...SCORES.map((_, index) => label(String(index + 1), { alignment: "center" })), label("Response/Outcome")], ...progress], [90, 22, 22, 22, 22, 22, "*"])]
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
          band("E. Documentation", { headlineLevel: 1 }),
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
      band(`A. ${words.progress}`),
      ...goalTables,
      band("Scoring Guide"),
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
  const markedAt = (score: number, at: number, width: number): TableCell => (score === at ? checkMark(width) : "");
  // Four months or more are written short ("Jul 2026"), so each fits its column in one line.
  const monthHead = (month: string) => (monthTitles.length < 4 ? monthTitle(month) : `${monthTitle(month).slice(0, 3)} ${month.slice(0, 4)}`);
  const monthTitles = [...new Set(snapshot.entries.map((entry) => entry.week_starting.slice(0, 7)))].sort();
  const midBody: Content[] = [
    band("A. Goals"),
    grid(sections.map((section): TableCell[] => [{ text: `Goal ${section.number}`, bold: true }, { stack: lines(section.goal.goal_text).map((text): Content => ({ text })) }]), [52, "*"]),
    band(`B. ${words.progress}`),
    grid(
      [[label("Goal", { colSpan: 2 }), {}, ...SCORES.map((score, index) => label(`${index + 1} (${score.name})`, { alignment: "center", fontSize: 7.5 }))], ...sections.map((section): TableCell[] => [{ text: `Goal ${section.number}`, bold: true, color: SCHOOL_COLOR }, { text: lines(section.goal.goal_text)[0] ?? "" }, ...SCORES.map((_, index) => markedAt(section.latest.score, index + 1, 48))])],
      [50, "*", 48, 48, 48, 48, 48],
    ),
    ...(monthTitles.length > 0
      ? [
          band("Scores by Month"),
          grid(
            [[label("Goal"), ...monthTitles.map((month) => label(monthHead(month), { alignment: "center", fontSize: 8 }))], ...sections.map((section): TableCell[] => [{ text: `Goal ${section.number}`, bold: true, color: SCHOOL_COLOR }, ...monthTitles.map((month) => ({ text: String(sheetMonthScore(snapshot, section.goal.goal_id, month) ?? "-"), alignment: "center" as const }))])],
            [60, ...monthTitles.map(() => "*")],
          ),
        ]
      : []),
    band(`C. ${IEP_GOAL_ACHIEVEMENT_TITLE}`, { headlineLevel: 1 }),
    ...sections.map((section): Content => {
      const said = snapshot.goal_notes?.find((note) => note.goal_id === section.goal.goal_id)?.text.trim();
      return grid([[label(`Goal ${section.number}`), label(lines(section.goal.goal_text)[0] ?? "")], [{ colSpan: 2, stack: said ? lines(said).map((text): Content => ({ text, margin: [0, 0, 0, 3] })) : [{ text: "-" } as Content] }, {}]], [60, "*"], { headerRows: 1, keepWithHeaderRows: 1 });
    }),
    ...(snapshot.recommendations?.length ? [band(`D. ${words.recommendations}`, { headlineLevel: 1 }), grid([[{ ul: snapshot.recommendations }]], ["*"])] : []),
    band("Scoring Guide"),
    grid(SCORES.map((score, index): TableCell[] => [label(`${index + 1} = ${score.name}`), { text: score.meaning, fontSize: 8.5 }]), [110, "*"]),
  ];
  return {
    pageSize: "A4",
    pageMargins: [MARGIN, MARGIN, MARGIN, MARGIN],
    defaultStyle: { font: "Times", fontSize: 10, lineHeight: 1.2 },
    background: rainbowFrame,
    info: { title: `${guardianReportTitle(copy.report_type)}, ${copy.student.full_name}` },
    // A heading is not left alone at the foot of a page.
    pageBreakBefore: (current, queries) => current.headlineLevel === 1 && queries.getFollowingNodesOnPage().length === 0,
    footer: schoolFooter(`Confidential: written for the family of ${copy.student.full_name}.`),
    content: [
      schoolBanner(`${TYPE_LABEL[copy.report_type]} IEP Progress Report`),
      rainbowStrip(),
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
