import type { Content, TableCell, TDocumentDefinitions } from "pdfmake/interfaces";
import { ClassReportStatus, ReportScale, SCALE_LEVEL_NAMES } from "../constants/class-report";
import { SCHOOL_COLOR } from "../constants/school";
import type { ClassReportSheetResponse } from "../model/class-report-model";
import { MARGIN, checkMark, grid, label, pdfmake, rainbowFrame, rainbowStrip, schoolBanner, schoolFooter } from "./pdf-kit";

const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const monthName = (month: string) => `${MONTHS_LONG[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
const NOT_WRITTEN = "Not written yet.";
const SUBJECT_FILL = "#f7f1ec";

export const classReportTitle = (sheet: Pick<ClassReportSheetResponse, "student" | "month">) => `Monthly Report, ${sheet.student.full_name}, ${monthName(sheet.month)}`;

// The name of the file, plain letters only so every system keeps it.
export const classReportFileName = (sheet: Pick<ClassReportSheetResponse, "student" | "month">) =>
  `${sheet.student.full_name} - Monthly Report ${sheet.month}.pdf`.replace(/[^A-Za-z0-9 ._-]/g, "").replace(/\s+/g, " ").trim();

// A text pasted from a document breaks at the end of each of its lines: those breaks are dropped so the words fill the width, and a blank line still starts
// a new paragraph, as on the page.
const flowing = (text: string) => text.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean).map((part) => part.replace(/\s*\n\s*/g, " "));
const paragraph = (text: string): Content[] =>
  text.trim() === "" ? [{ text: NOT_WRITTEN, italics: true, color: "#777777", margin: [0, 0, 0, 6] }] : flowing(text).map((part): Content => ({ text: part, alignment: "justify", margin: [0, 0, 0, 6] }));
// The title of a part of the words (Learning Focus, Areas of Growth and the rest), larger than the words as on the page.
const partTitle = (text: string): Content => ({ text, bold: true, fontSize: 12.5, color: SCHOOL_COLOR, margin: [0, 10, 0, 3], headlineLevel: 1 });

const GOLD = "#c9a24a";
// The ring of the initials is 60 points high; the initials are lifted into it so the middle of the letters is the middle of the ring.
const RING = 30;
const INITIALS_LIFT = 38;
const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((word) => word.slice(0, 1).toUpperCase()).join("");

// The student in the Kop on the left, as on the page: the initials in a gold ring, the name in gold under it.
const student = (sheet: ClassReportSheetResponse): Content => ({
  stack: [
    { canvas: [{ type: "ellipse", x: 44, y: RING + 2, r1: RING, r2: RING, color: "#ffffff", lineColor: GOLD, lineWidth: 3 }] },
    { text: initials(sheet.student.full_name), alignment: "center", fontSize: 18, bold: true, color: SCHOOL_COLOR, margin: [0, -INITIALS_LIFT, 0, 0] },
    { text: sheet.student.full_name, alignment: "center", fontSize: 10, bold: true, color: GOLD, margin: [0, 21, 0, 0] },
  ],
});

// What the class did (one text when the month has a general focus, else a row for each subject), and under it the highlights of the student: one text across the subjects (the copies kept before that, and the
// Passion activities, have one for each subject, which are set down under the subject name).
function focusTable(sheet: ClassReportSheetResponse): Content {
  const said = (text: string): TableCell => (text.trim() === "" ? { text: NOT_WRITTEN, italics: true, color: "#777777" } : { text: flowing(text).join(" "), alignment: "justify" });
  const own = sheet.subjects.filter((entry) => entry.highlight.trim() !== "");
  const highlights: Content[] = [
    partTitle("Highlights"),
    ...paragraph(sheet.highlights ?? ""),
    ...own.map((entry): Content => ({ text: [{ text: `${entry.subject.name}: `, bold: true }, flowing(entry.highlight).join(" ")], alignment: "justify", margin: [0, 2, 0, 0] })),
  ];
  // A month written with a general focus reads as one text, as the school writes it: the general paragraph, then a paragraph for each subject.
  if ((sheet.focus_general ?? "").trim() !== "") {
    const subjects = sheet.subjects.filter((entry) => entry.focus.trim() !== "").flatMap((entry) => paragraph(entry.focus.trim()));
    return { stack: [partTitle("Learning Focus"), ...paragraph(sheet.focus_general!.trim()), ...subjects, ...highlights] } as Content;
  }
  return { stack: [partTitle("Learning Focus"), grid([[label("Subject"), label("Learning Focus")], ...sheet.subjects.map((entry): TableCell[] => [{ text: entry.subject.name, bold: true, color: SCHOOL_COLOR }, said(entry.focus)])], [84, "*"], { headerRows: 1 }), ...highlights] } as Content;
}

// The four words about the student, a titled paragraph each as the learning focus reads, and the closing under them.
function homeParts(sheet: ClassReportSheetResponse): Content {
  const part = (title: string, text: string): Content[] => [partTitle(title), ...paragraph(text)];
  return {
    stack: [
      ...part("Areas of Growth", sheet.areas_of_growth),
      ...part("Goals for Next Month", sheet.goals_next_month),
      ...part("Classroom Support", sheet.classroom_support),
      ...part("Parental Support", sheet.parental_support),
      ...(sheet.closing.trim() !== "" ? [{ text: sheet.closing, bold: true, alignment: "center", margin: [0, 10, 0, 0] } as Content] : []),
    ],
  } as Content;
}

// The tables of objectives, one for each scale: a heading row with the names of its levels, then each subject in a row of its own and under it
// its objectives with the level of the student marked. The scale of the first levels comes first, as the school has it.
const LEVEL_COLUMNS_WIDTH = 186;

function objectiveTables(sheet: ClassReportSheetResponse): Content[] {
  const lines = (heavyTop: boolean) => ({ hLineWidth: (line: number) => (line === 0 && heavyTop ? 2 : 0.5), vLineWidth: () => 0.5, hLineColor: (line: number) => (line === 0 && heavyTop ? SCHOOL_COLOR : "#000000"), vLineColor: () => "#000000", paddingLeft: () => 5, paddingRight: () => 5, paddingTop: () => 3, paddingBottom: () => 3 });
  const bare = { hLineWidth: () => 0, vLineWidth: () => 0, paddingLeft: () => 0, paddingRight: () => 0, paddingTop: () => 0, paddingBottom: () => 0 };
  return [ReportScale.EXPLORING, ReportScale.BEGINNER].flatMap((scale): Content[] => {
    const subjects = sheet.subjects.filter((entry) => entry.scale === scale && entry.objectives.length > 0);
    if (subjects.length === 0) return [];
    // The names the report was made with; a copy kept before a unit could name them has the default ones. The level columns share the width three had.
    const names = subjects[0]!.level_names ?? SCALE_LEVEL_NAMES[scale];
    const column = Math.floor(LEVEL_COLUMNS_WIDTH / names.length);
    const widths = ["*", ...names.map(() => column)];
    const head: TableCell = { table: { widths, body: [[label("Learning Objectives"), ...names.map((name) => label(name, { alignment: "center" }))]] }, layout: lines(false) } as TableCell;
    // Each subject is one block that is never split, so its name stays with its objectives; it opens on a shaded row under a heavy line, so its objectives
    // are not read as those of the one before. The heading row comes again at the top of each page the table goes on to.
    const block = (entry: ClassReportSheetResponse["subjects"][number], index: number): TableCell =>
      ({
        table: {
          widths,
          body: [
            [{ text: entry.subject.name, bold: true, colSpan: names.length + 1, color: SCHOOL_COLOR, fillColor: SUBJECT_FILL }, ...names.map(() => ({}))],
            ...entry.objectives.map((objective): TableCell[] => [objective.text, ...names.map((_, level): TableCell => (entry.levels[objective.id] === level + 1 ? checkMark(column) : ""))]),
          ],
        },
        layout: lines(index > 0),
      }) as TableCell;
    return [{ table: { widths: ["*"], body: [[head], ...subjects.map((entry, index) => [block(entry, index)])], headerRows: 1, keepWithHeaderRows: 1, dontBreakRows: true }, layout: bare, margin: [0, 0, 0, 8] } as Content];
  });
}

// The report of the month for one student, as the school lays it out: the words of the teachers first, then the objectives with the level marked.
// The photos of the highlights of the month, laid out as the documentation of the IEP: the main one across the page, twice as wide as the others, then the
// rest two to a row. A photo whose bytes are not given is left out.
function highlightPhotos(sheet: ClassReportSheetResponse, photos: ReadonlyMap<string, Uint8Array>): Content[] {
  const shown = sheet.photos.filter((photo) => photos.has(photo.id));
  if (shown.length === 0) return [];
  const image = (id: string, width: number, margin: [number, number, number, number] = [0, 0, 0, 0]): Content => ({ image: `data:image/jpeg;base64,${Buffer.from(photos.get(id)!).toString("base64")}`, width, margin });
  const main = shown.find((photo) => photo.is_main) ?? shown[0]!;
  const rest = shown.filter((photo) => photo.id !== main.id);
  const rows: Content[] = [];
  for (let at = 0; at < rest.length; at += 2) {
    rows.push({ columns: rest.slice(at, at + 2).map((photo) => image(photo.id, 230)), columnGap: 14, unbreakable: true, margin: [0, 0, 0, 10] });
  }
  return [{ stack: [partTitle("Highlights of This Month"), image(main.id, 474, [0, 2, 0, 10]), ...rows], pageBreak: "before" }];
}

export function classReportDocument(sheet: ClassReportSheetResponse, photos: ReadonlyMap<string, Uint8Array> = new Map()): TDocumentDefinitions {
  const tables = objectiveTables(sheet);
  const draft = sheet.status !== ClassReportStatus.APPROVED;
  return {
    pageSize: "A4",
    pageMargins: [MARGIN, MARGIN, MARGIN, MARGIN],
    defaultStyle: { font: "Times", fontSize: 10, lineHeight: 1.2 },
    info: { title: classReportTitle(sheet) },
    background: rainbowFrame,
    // A heading is not left alone at the foot of a page.
    pageBreakBefore: (current, queries) => current.headlineLevel === 1 && queries.getFollowingNodesOnPage().length === 0,
    footer: schoolFooter(""),
    content: [
      schoolBanner(`Monthly Report | ${sheet.class.name} | ${monthName(sheet.month)}${draft ? " | Draft" : ""}`, student(sheet)),
      rainbowStrip(),
      focusTable(sheet),
      homeParts(sheet),
      // The objectives follow the words on the same page when there is room, so no page is left with a few lines only.
      ...tables.map((table, index): Content => (index === 0 ? { stack: [table], margin: [0, 12, 0, 0] } : table)),
      ...highlightPhotos(sheet, photos),
    ],
  };
}

export async function renderClassReportPdf(sheet: ClassReportSheetResponse, photos: ReadonlyMap<string, Uint8Array> = new Map()): Promise<Uint8Array> {
  return new Uint8Array(await pdfmake.createPdf(classReportDocument(sheet, photos)).getBuffer());
}
