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
export const RAINBOW = ["#8e44ad", "#3f51b5", "#2196f3", "#4caf50", "#ffeb3b", "#ff9800", "#e53935"];
const CONTENT_WIDTH = PAGE_WIDTH - 2 * MARGIN;

// The standard fonts of PDF have no check mark, so it is drawn: the same tick as the page shows, in the colour of the school, in the middle of a cell of the width given.
export const checkMark = (columnWidth: number): TableCell => ({
  canvas: [{ type: "polyline", lineWidth: 1.6, lineColor: SCHOOL_COLOR, lineCap: "round", lineJoin: "round", points: [{ x: 0.8, y: 6.4 }, { x: 4.4, y: 10 }, { x: 11.2, y: 1.2 }] }],
  margin: [(columnWidth - 10 - 12) / 2, 1, 0, 0],
});

// A thin rainbow across the page, under the head of a sheet.
export const rainbowStrip = (): Content => ({ canvas: RAINBOW.map((color, index) => ({ type: "rect" as const, x: (index * CONTENT_WIDTH) / RAINBOW.length, y: 0, w: CONTENT_WIDTH / RAINBOW.length, h: 4, color })), margin: [0, 0, 0, 4] });

// The ground of a sheet, on every page: the rainbow slanted over the whole page with a white panel on it that leaves the stripes at the edge, as the Mid Semester
// report and the sheet on screen are.
const FRAME_INSET = 18;
export const rainbowFrame = (_page: number, size: { width: number; height: number }): Content => {
  const stripe = (size.width + size.height * 0.25) / RAINBOW.length;
  const slant = size.height * 0.25;
  return {
    canvas: [
      ...RAINBOW.map((color, index) => ({
        type: "polyline" as const,
        closePath: true,
        color,
        points: [{ x: index * stripe, y: 0 }, { x: (index + 1) * stripe, y: 0 }, { x: (index + 1) * stripe - slant, y: size.height }, { x: index * stripe - slant, y: size.height }],
      })),
      { type: "rect" as const, x: FRAME_INSET, y: FRAME_INSET, w: size.width - 2 * FRAME_INSET, h: size.height - 2 * FRAME_INSET, r: 10, color: "#ffffff", lineColor: SCHOOL_COLOR, lineWidth: 1.5 },
    ],
    absolutePosition: { x: 0, y: 0 },
  } as Content;
};

// The head of a report: the maroon band with the logo, the name of the school and what the report is.
// `side` sets something on the left of the band, as the student on the monthly report; the logo then goes to the right.
// The logo beside the student is as high as the ring of the initials with its line (63 points; the logo is a little wider than high), its middle as far from the
// right as the ring's is from the left, so the Kop reads the same each side.
const SIDE_LOGO = 67;
const SIDE_MIDDLE = 52;

export function schoolBanner(title: string, side?: Content): Content {
  const white = { color: "#ffffff", alignment: "center" as const };
  const words: Content = { stack: [{ text: SCHOOL_LETTERHEAD.NAME.toUpperCase(), bold: true, fontSize: 17, characterSpacing: 0.6, ...white }, { text: "KINDERGARTEN | ELEMENTARY | JUNIOR HIGH", fontSize: 8, margin: [0, 2, 0, 3], ...white }, { text: title, bold: true, fontSize: 11.5, ...white }], margin: [0, 10, 0, 8] };
  return {
    table: {
      // With the student on the left the logo is on the right, the same width each side, so the words are in the very middle.
      widths: side ? [96, "*", 96] : [70, "*", 70],
      body: [side ? [{ stack: [side], margin: [8, 8, 0, 8] }, words, { svg: LOGO, width: SIDE_LOGO, margin: [96 - SIDE_MIDDLE - SIDE_LOGO / 2, 8, 0, 8] }] : [{ svg: LOGO, width: 54, margin: [8, 8, 0, 8] }, words, { text: "" }]],
    },
    layout: { hLineWidth: () => 0, vLineWidth: () => 0, fillColor: () => SCHOOL_COLOR, paddingLeft: () => 0, paddingRight: () => 0, paddingTop: () => 0, paddingBottom: () => 0 },
  } as Content;
}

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
