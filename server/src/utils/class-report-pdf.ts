import type { Content, TableCell, TDocumentDefinitions } from "pdfmake/interfaces";
import { ClassReportStatus, ReportScale, SCALE_LEVEL_NAMES } from "../constants/class-report";
import { SCHOOL_COLOR, SCHOOL_LETTERHEAD } from "../constants/school";
import type { ClassReportSheetResponse } from "../model/class-report-model";
import { MARGIN, MARK, grid, label, pdfmake, schoolFooter, schoolLogoSvg } from "./pdf-kit";

const RAINBOW = ["#8e44ad", "#3f51b5", "#2196f3", "#4caf50", "#ffeb3b", "#ff9800", "#e53935"];
const CONTENT_WIDTH = 595.28 - 2 * MARGIN;
// A thin rainbow under the name of the student, as the stripes of the Mid Semester report.
const stripes = (): Content => ({ canvas: RAINBOW.map((color, index) => ({ type: "rect" as const, x: (index * CONTENT_WIDTH) / RAINBOW.length, y: 0, w: CONTENT_WIDTH / RAINBOW.length, h: 4, color })), margin: [0, 0, 0, 4] });

const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const monthName = (month: string) => `${MONTHS_LONG[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
const NOT_WRITTEN = "Not written yet.";

export const classReportTitle = (sheet: Pick<ClassReportSheetResponse, "student" | "month">) => `Monthly Report, ${sheet.student.full_name}, ${monthName(sheet.month)}`;

// The name of the file, plain letters only so every system keeps it.
export const classReportFileName = (sheet: Pick<ClassReportSheetResponse, "student" | "month">) =>
  `${sheet.student.full_name} - Monthly Report ${sheet.month}.pdf`.replace(/[^A-Za-z0-9 ._-]/g, "").replace(/\s+/g, " ").trim();

const paragraph = (text: string): Content => (text.trim() === "" ? { text: NOT_WRITTEN, italics: true, color: "#777777", margin: [0, 0, 0, 6] } : { text, alignment: "justify", margin: [0, 0, 0, 6] });
const heading = (text: string): Content => ({ text: text.toUpperCase(), bold: true, fontSize: 10.5, color: SCHOOL_COLOR, characterSpacing: 0.8, margin: [0, 8, 0, 3], headlineLevel: 1 });

// The head of the report as the Mid Semester one has it: the maroon band with the logo, the name of the school and what this is.
function banner(sheet: ClassReportSheetResponse, draft: boolean): Content {
  const white = { color: "#ffffff", alignment: "center" as const };
  return {
    table: {
      widths: [70, "*", 70],
      body: [[
        { svg: schoolLogoSvg(), width: 54, margin: [8, 8, 0, 8] },
        { stack: [{ text: SCHOOL_LETTERHEAD.NAME.toUpperCase(), bold: true, fontSize: 17, characterSpacing: 0.6, ...white }, { text: "KINDERGARTEN | ELEMENTARY | JUNIOR HIGH", fontSize: 8, margin: [0, 2, 0, 3], ...white }, { text: `Monthly Report | ${sheet.class.name} | ${monthName(sheet.month)}${draft ? " | Draft" : ""}`, bold: true, fontSize: 11.5, ...white }], margin: [0, 10, 0, 8] },
        { text: "" },
      ]],
    },
    layout: { hLineWidth: () => 0, vLineWidth: () => 0, fillColor: () => SCHOOL_COLOR, paddingLeft: () => 0, paddingRight: () => 0, paddingTop: () => 0, paddingBottom: () => 0 },
    margin: [0, 0, 0, 0],
  } as Content;
}

const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((word) => word.slice(0, 1).toUpperCase()).join("");
const birthLabel = (value: string | null) => (value ? `${Number(value.slice(8, 10))} ${MONTHS_LONG[Number(value.slice(5, 7)) - 1]} ${value.slice(0, 4)}` : "");

// The profile of the student, as on the cover of the Mid Semester report: the facts in rows with the label in a dark red box, and the initials in a gold ring.
function profile(sheet: ClassReportSheetResponse): Content {
  const p = sheet.profile;
  if (!p) return { text: "", margin: [0, 0, 0, 4] };
  const rows: [string, string][] = [
    ["Name:", sheet.student.full_name],
    ["Date of Birth", birthLabel(p.birth_date)],
    ["Father's Name:", p.father ?? ""],
    ["Mother's Name:", p.mother ?? ""],
    ["Father's Contact:", p.father_phone ?? ""],
    ["Mother's Contact:", p.mother_phone ?? ""],
    ["Address:", p.address ?? ""],
  ];
  return {
    margin: [0, 10, 0, 6],
    columns: [
      {
        width: "*",
        stack: [
          { text: "STUDENT PROFILE", bold: true, fontSize: 13, color: SCHOOL_COLOR, decoration: "underline", margin: [0, 0, 0, 6] },
          { table: { widths: [96, "*"], body: rows.map(([name, value]) => [{ text: name, color: "#ffffff", fillColor: "#8b0000", fontSize: 9.5, margin: [2, 3, 0, 3] }, { text: value, bold: true, color: SCHOOL_COLOR, fontSize: 10.5, margin: [6, 3, 0, 3] }]) }, layout: { hLineWidth: () => 1, vLineWidth: () => 0, hLineColor: () => "#ffffff", paddingLeft: () => 0, paddingRight: () => 0, paddingTop: () => 0, paddingBottom: () => 0 } },
        ],
      },
      { width: 120, stack: [{ canvas: [{ type: "ellipse", x: 60, y: 56, r1: 52, r2: 52, color: "#ffffff", lineColor: "#c9a24a", lineWidth: 4 }] }, { text: initials(sheet.student.full_name), alignment: "center", fontSize: 32, bold: true, color: "#d9d9d9", margin: [0, -80, 0, 0] }] },
    ],
  } as Content;
}

// What the class did and what the student did, a row for each subject: one table to read down instead of two lists.
function focusTable(sheet: ClassReportSheetResponse): Content {
  const said = (text: string): TableCell => (text.trim() === "" ? { text: NOT_WRITTEN, italics: true, color: "#777777" } : { text, alignment: "justify" });
  return grid([[label("Subject"), label("Learning Focus"), label("Highlight")], ...sheet.subjects.map((entry): TableCell[] => [{ text: entry.subject.name, bold: true, color: SCHOOL_COLOR }, said(entry.focus), said(entry.highlight)])], [84, "*", "*"], { headerRows: 1 });
}

// The four words about the student, two by two in boxes with a heading each, and the closing under them.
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

// The tables of objectives, one for each scale: a heading row with the names of its three levels, then each subject in a row of its own and under it
// its objectives with the level of the student marked. The scale of the first levels comes first, as the school has it.
function objectiveTables(sheet: ClassReportSheetResponse): Content[] {
  return [ReportScale.EXPLORING, ReportScale.BEGINNER].flatMap((scale): Content[] => {
    const subjects = sheet.subjects.filter((entry) => entry.scale === scale && entry.objectives.length > 0);
    if (subjects.length === 0) return [];
    const names = SCALE_LEVEL_NAMES[scale];
    const body: TableCell[][] = [[label("Learning Objectives"), ...names.map((name) => label(name, { alignment: "center" }))]];
    for (const entry of subjects) {
      body.push([{ text: entry.subject.name, bold: true, colSpan: 4, color: SCHOOL_COLOR }, {}, {}, {}]);
      for (const objective of entry.objectives) body.push([objective.text, ...names.map((_, index): TableCell => ({ text: entry.levels[objective.id] === index + 1 ? MARK : "", alignment: "center", bold: true }))]);
    }
    return [grid(body, ["*", 62, 62, 62], { headerRows: 1 })];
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
  return [{ stack: [heading("Highlights of This Month"), image(main.id, 474, [0, 2, 0, 10]), ...rows], pageBreak: "before" }];
}

export function classReportDocument(sheet: ClassReportSheetResponse, photos: ReadonlyMap<string, Uint8Array> = new Map()): TDocumentDefinitions {
  const tables = objectiveTables(sheet);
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
      banner(sheet, draft),
      stripes(),
      profile(sheet),
      focusTable(sheet),
      homeBoxes(sheet),
      ...tables.map((table, index): Content => (index === 0 ? { stack: [table], pageBreak: "before" } : table)),
      ...highlightPhotos(sheet, photos),
    ],
  };
}

export async function renderClassReportPdf(sheet: ClassReportSheetResponse, photos: ReadonlyMap<string, Uint8Array> = new Map()): Promise<Uint8Array> {
  return new Uint8Array(await pdfmake.createPdf(classReportDocument(sheet, photos)).getBuffer());
}
