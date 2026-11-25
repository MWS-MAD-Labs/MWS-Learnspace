import pdfmake from "pdfmake";
import type { Content, TableCell, TDocumentDefinitions } from "pdfmake/interfaces";
import { IepReportType } from "../generated/prisma/client";
import type { ParentSafeReport } from "../model/iep-report-model";

// Nothing in the sheet reaches for a file or an address: it is made from the words of the report alone, in the standard serif of PDF.
pdfmake.setUrlAccessPolicy(() => false);
const FONT = { normal: "Times-Roman", bold: "Times-Bold", italics: "Times-Italic", bolditalics: "Times-BoldItalic" };
// Only the names of the four standard fonts may be asked for, which are inside the library.
pdfmake.setLocalAccessPolicy((path) => Object.values(FONT).includes(path));
pdfmake.setFonts({ Times: FONT });

const TYPE_LABEL: Record<IepReportType, string> = {
  [IepReportType.WEEKLY]: "Weekly",
  [IepReportType.MONTHLY]: "Monthly",
  [IepReportType.MID_SEMESTER]: "Mid Semester",
  [IepReportType.SEMESTER]: "Semester",
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MARGIN = 45.35; // 16 mm, as the sheet on screen
const LABEL = "#f4f1ec";

// "16 Nov", "16 Nov 2026".
const dayLabel = (iso: string, withYear: boolean) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}${withYear ? ` ${iso.slice(0, 4)}` : ""}`;
const periodLabel = (start: string, end: string) => `${dayLabel(start, false)} to ${dayLabel(end, true)}`;
const lines = (text: string) => text.split(/\r?\n/).map((line) => line.trim()).filter((line) => line !== "");
const paragraphs = (items: readonly string[]): Content => ({ stack: items.map((text) => ({ text, margin: [0, 0, 0, 2] })) });

const label = (text: string): TableCell => ({ text, bold: true, fillColor: LABEL });

const grid = (body: TableCell[][], widths: (number | string)[]): Content => ({
  table: { widths, body, dontBreakRows: true },
  layout: { hLineWidth: () => 0.5, vLineWidth: () => 0.5, hLineColor: () => "#000000", vLineColor: () => "#000000", paddingLeft: () => 6, paddingRight: () => 6, paddingTop: () => 4, paddingBottom: () => 4 },
  margin: [0, 0, 0, 10],
});

export const guardianReportTitle = (type: IepReportType) => `${TYPE_LABEL[type]} Report`;

// The name of the file, plain letters only so every system keeps it.
export const guardianReportFileName = (report: Pick<ParentSafeReport, "student" | "report_type" | "period_start" | "period_end">) =>
  `${report.student.full_name} - ${guardianReportTitle(report.report_type)} ${report.period_start} to ${report.period_end}.pdf`.replace(/[^A-Za-z0-9 ._-]/g, "").replace(/\s+/g, " ").trim();

// The sheet a guardian keeps, from the copy made for the family: the student and the days, each goal with how it went, and the notes. It holds no
// score, strategy, comment, photo or name of who wrote, because the copy holds none.
export function guardianReportDocument(report: ParentSafeReport): TDocumentDefinitions {
  const notes = [
    { title: "Strengths", items: lines(report.strengths) },
    { title: "What helps", items: lines(report.challenges) },
    { title: "Home and school", items: report.home_school_points },
  ].filter((note) => note.items.length > 0);
  return {
    pageSize: "A4",
    pageMargins: [MARGIN, MARGIN, MARGIN, MARGIN],
    defaultStyle: { font: "Times", fontSize: 10.5, lineHeight: 1.25 },
    info: { title: `${guardianReportTitle(report.report_type)}, ${report.student.full_name}` },
    content: [
      { text: guardianReportTitle(report.report_type).toUpperCase(), bold: true, fontSize: 14, alignment: "center", margin: [0, 0, 0, 16] },
      grid(
        [
          [label("Student"), report.student.full_name],
          [label("Period"), periodLabel(report.period_start, report.period_end)],
          [label("Shared"), dayLabel(report.published_at.slice(0, 10), true)],
        ],
        [90, "*"],
      ),
      ...report.goals.map((goal) =>
        grid([[label("Goal"), paragraphs(lines(goal.goal_text))], [label("How it went"), goal.progress]], [90, "*"]),
      ),
      ...(notes.length > 0 ? [grid(notes.flatMap((note) => [[label(note.title)], [paragraphs(note.items)]]), ["*"])] : []),
      { text: "Written by the special education team for the family of the student.", italics: true, fontSize: 9, color: "#555555", margin: [0, 8, 0, 0] },
    ],
  };
}

export async function renderGuardianPdf(report: ParentSafeReport): Promise<Uint8Array> {
  return new Uint8Array(await pdfmake.createPdf(guardianReportDocument(report)).getBuffer());
}

// The download that goes out for a copy: only a file to keep, never shown in a page, and kept by no cache.
export async function guardianPdfResponse(report: ParentSafeReport): Promise<{ bytes: Uint8Array; headers: Record<string, string> }> {
  return {
    bytes: await renderGuardianPdf(report),
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${guardianReportFileName(report)}"; filename*=UTF-8''${encodeURIComponent(guardianReportFileName(report))}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  };
}
