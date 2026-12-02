import type { Content, TableCell, TDocumentDefinitions } from "pdfmake/interfaces";
import { ClassReportStatus, SCALE_LEVEL_NAMES } from "../constants/class-report";
import { SCHOOL_COLOR } from "../constants/school";
import type { ClassReportSheetResponse } from "../model/class-report-model";
import { MARGIN, MARK, grid, label, pdfmake, schoolFooter, schoolKop } from "./pdf-kit";

const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const monthName = (month: string) => `${MONTHS_LONG[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
const NOT_WRITTEN = "Not written yet.";

export const classReportTitle = (sheet: Pick<ClassReportSheetResponse, "student" | "month">) => `Monthly Report, ${sheet.student.full_name}, ${monthName(sheet.month)}`;

// The name of the file, plain letters only so every system keeps it.
export const classReportFileName = (sheet: Pick<ClassReportSheetResponse, "student" | "month">) =>
  `${sheet.student.full_name} - Monthly Report ${sheet.month}.pdf`.replace(/[^A-Za-z0-9 ._-]/g, "").replace(/\s+/g, " ").trim();

const paragraph = (text: string): Content => (text.trim() === "" ? { text: NOT_WRITTEN, italics: true, color: "#777777", margin: [0, 0, 0, 6] } : { text, alignment: "justify", margin: [0, 0, 0, 6] });
const heading = (text: string): Content => ({ text: text.toUpperCase(), bold: true, fontSize: 10.5, color: SCHOOL_COLOR, characterSpacing: 0.8, margin: [0, 8, 0, 3], headlineLevel: 1 });
const RAINBOW = ["#8e44ad", "#3f51b5", "#2196f3", "#4caf50", "#ffeb3b", "#ff9800", "#e53935"];
const CONTENT_WIDTH = 595.28 - 2 * MARGIN;

// A thin rainbow under the name of the student, as the stripes of the Mid Semester report.
const stripes = (): Content => ({ canvas: RAINBOW.map((color, index) => ({ type: "rect" as const, x: (index * CONTENT_WIDTH) / RAINBOW.length, y: 0, w: CONTENT_WIDTH / RAINBOW.length, h: 4, color })), margin: [0, 0, 0, 8] });

const said = (title: string, text: string): TableCell => ({ text: [{ text: `${title}  `, bold: true, color: SCHOOL_COLOR }, text.trim() === "" ? { text: NOT_WRITTEN, italics: true, color: "#777777" } : text], colSpan: 4, alignment: "justify" });

// A subject as a card: its name over the names of the three levels of its scale, what the class did and what the student did in two rows, then each objective with
// the level of the student marked. A subject with no objective is the name and the two rows.
function subjectCard(entry: ClassReportSheetResponse["subjects"][number]): Content {
  const names = SCALE_LEVEL_NAMES[entry.scale];
  const hasObjectives = entry.objectives.length > 0;
  const body: TableCell[][] = [
    [hasObjectives ? label(entry.subject.name, { fontSize: 11 }) : label(entry.subject.name, { colSpan: 4, fontSize: 11 }), ...(hasObjectives ? names.map((name) => label(name, { alignment: "center" })) : [{}, {}, {}])],
    [said("Learning Focus", entry.focus), {}, {}, {}],
    [said("Highlight", entry.highlight), {}, {}, {}],
    ...entry.objectives.map((objective): TableCell[] => [objective.text, ...names.map((_, index): TableCell => ({ text: entry.levels[objective.id] === index + 1 ? MARK : "", alignment: "center", bold: true }))]),
  ];
  // A card is not split between two pages.
  return { unbreakable: true, stack: [{ ...(grid(body, ["*", 62, 62, 62]) as object), margin: [0, 0, 0, 10] }] } as Content;
}

// The four words about the student after the cards, two by two in boxes with a heading each, and the closing under them.
function homeBoxes(sheet: ClassReportSheetResponse): Content {
  const box = (title: string, text: string): TableCell => ({ stack: [{ text: title, bold: true, color: SCHOOL_COLOR, margin: [0, 0, 0, 2] }, paragraph(text)] });
  return {
    unbreakable: true,
    stack: [
      { table: { widths: ["*", "*"], dontBreakRows: true, body: [[box("Areas of Growth", sheet.areas_of_growth), box("Goals for Next Month", sheet.goals_next_month)], [box("Classroom Support", sheet.classroom_support), box("Parental Support", sheet.parental_support)]] }, layout: { hLineWidth: () => 0.5, vLineWidth: () => 0.5, hLineColor: () => SCHOOL_COLOR, vLineColor: () => SCHOOL_COLOR, paddingLeft: () => 8, paddingRight: () => 8, paddingTop: () => 6, paddingBottom: () => 2 } },
      ...(sheet.closing.trim() !== "" ? [{ text: sheet.closing, bold: true, alignment: "center", margin: [0, 10, 0, 0] } as Content] : []),
    ],
  } as Content;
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
  return [{ stack: [heading("Highlights of This Month"), image(main.id, 474, [0, 2, 0, 10]), ...rows], pageBreak: "before" }];
}

export function classReportDocument(sheet: ClassReportSheetResponse, photos: ReadonlyMap<string, Uint8Array> = new Map()): TDocumentDefinitions {
  const draft = sheet.status !== ClassReportStatus.APPROVED;
  return {
    pageSize: "A4",
    pageMargins: [MARGIN, MARGIN, MARGIN, MARGIN],
    defaultStyle: { font: "Times", fontSize: 10, lineHeight: 1.2 },
    info: { title: classReportTitle(sheet) },
    // A heading is not left alone at the foot of a page.
    pageBreakBefore: (current, queries) => current.headlineLevel === 1 && queries.getFollowingNodesOnPage().length === 0,
    footer: schoolFooter(`Confidential: written for the family of ${sheet.student.full_name}.`),
    content: [
      // The Kop is at the head of the first page only.
      ...schoolKop(),
      { text: sheet.student.full_name, bold: true, fontSize: 16, alignment: "center", margin: [0, 0, 0, 2] },
      { text: `${sheet.class.name} | ${monthName(sheet.month)}${draft ? " | Draft" : ""}`, alignment: "center", color: "#555555", margin: [0, 0, 0, 8] },
      stripes(),
      ...sheet.subjects.map(subjectCard),
      homeBoxes(sheet),
      ...highlightPhotos(sheet, photos),
    ],
  };
}

export async function renderClassReportPdf(sheet: ClassReportSheetResponse, photos: ReadonlyMap<string, Uint8Array> = new Map()): Promise<Uint8Array> {
  return new Uint8Array(await pdfmake.createPdf(classReportDocument(sheet, photos)).getBuffer());
}
