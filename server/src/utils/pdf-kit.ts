import { readFileSync } from "node:fs";
import pdfmake from "pdfmake";
import type { Content, TableCell } from "pdfmake/interfaces";
import { SCHOOL_COLOR, SCHOOL_COLOR_SOFT, SCHOOL_LETTERHEAD } from "../constants/school";

// What every sheet of the school shares: the standard serif of PDF, the Kop at the head, the footer, and the cells and tables of a sheet.
// Nothing here reaches for a file or an address: the fonts are inside the library and the logo is read once from the assets.
const FONT = { normal: "Times-Roman", bold: "Times-Bold", italics: "Times-Italic", bolditalics: "Times-BoldItalic" };
pdfmake.setUrlAccessPolicy(() => false);
// Only the names of the four standard fonts may be asked for, which are inside the library.
pdfmake.setLocalAccessPolicy((path) => Object.values(FONT).includes(path));
pdfmake.setFonts({ Times: FONT });

export { pdfmake };

export const MARGIN = 45.35; // 16 mm, as the sheet on screen
export const PAGE_WIDTH = 595.28;
const LOGO = readFileSync(new URL("../assets/millennia-logo.svg", import.meta.url), "utf8");
// The standard fonts of PDF have no check mark, so the score is marked with a cross.
export const MARK = "X";

export const label = (text: string, extra: Record<string, unknown> = {}): TableCell => ({ text, bold: true, fillColor: SCHOOL_COLOR_SOFT, color: SCHOOL_COLOR, ...extra });

const GRID = { hLineWidth: () => 0.5, vLineWidth: () => 0.5, hLineColor: () => "#000000", vLineColor: () => "#000000", paddingLeft: () => 5, paddingRight: () => 5, paddingTop: () => 3, paddingBottom: () => 3 };
export const grid = (body: TableCell[][], widths: (number | string)[], extra: Record<string, unknown> = {}): Content => ({ table: { widths, body, dontBreakRows: true, ...extra }, layout: GRID, margin: [0, 0, 0, 8] });

// The logo of the school as the SVG that is drawn on the covers.
export const schoolLogoSvg = (): string => LOGO;

// The Kop: the logo, the name of the school with its address and ways to reach it, and a line under it.
export function schoolKop(): Content[] {
  return [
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
    { canvas: [{ type: "line", x1: 0, y1: 0, x2: PAGE_WIDTH - MARGIN * 2, y2: 0, lineWidth: 2, lineColor: SCHOOL_COLOR }], margin: [0, 0, 0, 12] },
  ];
}

// On every page: the school and the site on the left, the note in the middle, and the page on the right.
export const schoolFooter = (note: string) => (page: number, pages: number): Content => ({
  margin: [MARGIN, 8, MARGIN, 0],
  fontSize: 8,
  color: "#555555",
  columns: [
    { text: `${SCHOOL_LETTERHEAD.NAME} | ${SCHOOL_LETTERHEAD.WEBSITE}`, width: "*" },
    { text: note, width: "auto", alignment: "center" },
    { text: `Page ${page} of ${pages}`, width: "*", alignment: "right" },
  ],
});

// The headers of the downloads of a PDF: only a file to keep, never shown in a page, and kept by no cache.
// `inline` is for the page that shows the file before it is kept; the file name stays for when it is saved from there.
export const pdfHeaders = (name: string, inline = false): Record<string, string> => ({
  "Content-Type": "application/pdf",
  "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${name}"; filename*=UTF-8''${encodeURIComponent(name)}`,
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "private, no-store",
});
