import { PERIOD_KIND } from "../constants/class-report";
import type { Content, TDocumentDefinitions } from "pdfmake/interfaces";
import { REPORT_PILLAR_ORDER, VACCINE_LABEL, VACCINES } from "../constants/class-report";
import { SCHOOL_COLOR, SCHOOL_LETTERHEAD } from "../constants/school";
import type { MidHealthHistoryRow, MidSemesterSheetResponse } from "../model/mid-semester-report-model";
import { pdfmake, schoolLogoSvg } from "./pdf-kit";

// The Mid Semester report on paper: landscape, on a rainbow ground, each page a panel with a grey head and a frame in the colour of the school, as the report of
// the school has always been made. Everything is drawn here (stripes, panels, frames), so the file stays small and sharp when it is printed.
const W = 792;
const H = 612;
const RAINBOW = ["#8e44ad", "#3f51b5", "#2196f3", "#4caf50", "#ffeb3b", "#ff9800", "#e53935"];
const NOT_WRITTEN = "Not written yet.";
const PILLAR_NAME: Record<(typeof REPORT_PILLAR_ORDER)[number], string> = {
  ARTISTIC_ABILITY: "Artistic Ability",
  PRACTICAL_SKILLS: "Practical Skills",
  PASSION: "Passion",
  INTELLECT: "Intellect",
  NATURALISTIC_ABILITY: "Naturalistic Ability",
  EXCELLENCE: "Excellence",
  SOCIAL_RESPONSIBILITY: "Social Responsibility",
  SPIRITUAL_WELL_BEING: "Spiritual Well-Being",
};
const PHILOSOPHY = ["Health", ...REPORT_PILLAR_ORDER.map((pillar) => PILLAR_NAME[pillar])];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const dateLabel = (value: string | null) => (value ? `${Number(value.slice(8, 10))} ${MONTHS[Number(value.slice(5, 7)) - 1]} ${value.slice(0, 4)}` : "");

export type PageKind = { kind: "cover" } | { kind: "life" } | { kind: "health" } | { kind: "growth" } | { kind: "mtss" } | { kind: "philosophy" } | { kind: "activity"; title: string; subtitle: string } | { kind: "gallery"; title: string; subtitle: string };

// "Mid Semester" or "Semester": the copies kept before the Semester report was have no kind and are Mid Semester ones.
const periodTitle = (sheet: Pick<MidSemesterSheetResponse, "semester">) => PERIOD_KIND[sheet.semester.kind ?? "MID_SEMESTER"].title;

export const midSemesterTitle = (sheet: Pick<MidSemesterSheetResponse, "student" | "semester">) => `${periodTitle(sheet)} ${sheet.semester.position} Report, ${sheet.student.full_name}`;

// The name of the file, plain letters only so every system keeps it.
export const midSemesterFileName = (sheet: Pick<MidSemesterSheetResponse, "student" | "semester">) =>
  `${sheet.student.full_name} - ${periodTitle(sheet)} ${sheet.semester.position}.pdf`.replace(/[^A-Za-z0-9 ._-]/g, "").replace(/\s+/g, " ").trim();

// The rainbow behind every page, slanted, with a panel on it that leaves the stripes at the edge.
const STRIPE = 150;
const SLANT = 160;
const rainbow = (): Content => ({
  canvas: RAINBOW.map((color, index) => ({
    type: "polyline" as const,
    closePath: true,
    color,
    points: [{ x: index * STRIPE, y: 0 }, { x: (index + 1) * STRIPE, y: 0 }, { x: (index + 1) * STRIPE - SLANT, y: H }, { x: index * STRIPE - SLANT, y: H }],
  })),
});

// What is drawn behind a page is laid on the page itself: each drawing is pinned to its corner, so the ones after the first do not slide down.
const pinned = (nodes: Content[]): Content[] => nodes.map((node) => ("canvas" in (node as object) && !("absolutePosition" in (node as object)) ? ({ ...(node as object), absolutePosition: { x: 0, y: 0 } } as unknown as Content) : node));

// A text in a box of its own on the page, centred or not: the width of a text placed at a point is not a box, so the box is a column of the width asked.
const inBox = (text: string, x: number, y: number, width: number, extra: Record<string, unknown>, alignment: "left" | "center" | "justify" = "center"): Content => ({ columns: [{ width, text, alignment, ...extra }], absolutePosition: { x, y } }) as Content;

const panel = (): Content => ({ canvas: [{ type: "rect", x: 20, y: 20, w: W - 40, h: H - 40, r: 16, color: "#f1f1f1", lineColor: "#c9c9c9", lineWidth: 1.5 }] });

// The head of a page of a pillar: the grey band, the title in the colour of the school with a shadow, the activity under it, the logo, and the frame.
const head = (title: string, subtitle: string | null): Content[] => [
  { canvas: [{ type: "rect", x: 20, y: 20, w: W - 40, h: 100, r: 16, color: "#d9d9d9" }, { type: "rect", x: 20, y: 80, w: W - 40, h: 40, color: "#d9d9d9" }, { type: "rect", x: 32, y: 128, w: W - 64, h: H - 160, r: 4, color: "#ffffff", fillOpacity: 0.86, lineColor: SCHOOL_COLOR, lineWidth: 3 }] },
  { text: title, absolutePosition: { x: 2, y: subtitle ? 35 : 52 }, alignment: "center", width: W, bold: true, fontSize: 32, color: "#999999" } as Content,
  { text: title, absolutePosition: { x: 0, y: subtitle ? 33 : 50 }, alignment: "center", width: W, bold: true, fontSize: 32, color: SCHOOL_COLOR } as Content,
  ...(subtitle ? [{ text: subtitle, absolutePosition: { x: 0, y: 76 }, alignment: "center", width: W, bold: true, fontSize: 20, color: SCHOOL_COLOR } as Content] : []),
  { svg: schoolLogoSvg(), width: 54, absolutePosition: { x: W - 92, y: 34 } } as Content,
];

// The height of each row of the profile on the cover; the address has room for two lines.
const PROFILE_HEIGHTS = [28, 28, 28, 28, 28, 28, 46];

// The cloud bank at the foot of the maroon head: groups of overlapping circles of different sizes, light like the page under them, so the white is the cloud.
// Each is [x, y of the centre, radius]; the same every time.
// No circle goes past the edge of the panel (x 20 to 772).
const CLOUDS: [number, number, number][] = [
  [52, 214, 28], [94, 208, 36], [132, 214, 26],
  [190, 210, 24], [232, 204, 40], [282, 212, 26],
  [340, 214, 22], [380, 208, 32], [424, 214, 22],
  [486, 206, 44], [540, 212, 28], [590, 214, 20],
  [640, 208, 34], [690, 214, 24], [732, 206, 36],
];

function cover(sheet: MidSemesterSheetResponse, circle: Uint8Array | null): Content[] {
  const rows: [string, string][] = [
    ["Name:", sheet.student.full_name],
    ["Date of Birth", dateLabel(sheet.profile.birth_date)],
    ["Father's Name:", sheet.profile.father ?? ""],
    ["Mother's Name:", sheet.profile.mother ?? ""],
    ["Father's Contact:", sheet.profile.father_phone ?? ""],
    ["Mother's Contact:", sheet.profile.mother_phone ?? ""],
    ["Address:", sheet.profile.address ?? ""],
  ];
  return [
    { canvas: [{ type: "rect", x: 20, y: 20, w: W - 40, h: 190, r: 16, color: SCHOOL_COLOR }, ...CLOUDS.map(([x, y, r]) => ({ type: "ellipse" as const, x, y, r1: r, r2: r, color: "#f1f1f1" })), { type: "rect", x: 20, y: 214, w: W - 40, h: 30, color: "#f1f1f1" }] },
    { svg: schoolLogoSvg(), width: 104, absolutePosition: { x: 44, y: 38 } } as Content,
    inBox(SCHOOL_LETTERHEAD.NAME.toUpperCase(), 0, 40, W, { bold: true, fontSize: 32, color: "#ffffff", characterSpacing: 1 }),
    inBox("KINDERGARTEN  |  ELEMENTARY  |  JUNIOR HIGH", 0, 88, W, { bold: true, fontSize: 15, color: "#ffffff", characterSpacing: 1 }),
    inBox(`${periodTitle(sheet)} ${sheet.semester.position}  |  ${sheet.class.label}${sheet.status === "APPROVED" ? "" : "  |  Draft"}`, 0, 122, W, { bold: true, fontSize: 22, color: "#ffffff" }),
    { text: "STUDENT PROFILE", absolutePosition: { x: 56, y: 262 }, bold: true, fontSize: 22, color: SCHOOL_COLOR, decoration: "underline" } as Content,
    { canvas: [{ type: "rect", x: 56, y: 300, w: 130, h: PROFILE_HEIGHTS.reduce((sum, height) => sum + height, 0), color: "#8b0000" }] },
    ...rows.flatMap(([name, value], index): Content[] => {
      const top = 300 + PROFILE_HEIGHTS.slice(0, index).reduce((sum, height) => sum + height, 0);
      return [
        { text: name, absolutePosition: { x: 64, y: top + 9 }, color: "#ffffff", fontSize: 11 } as Content,
        inBox(value, 200, top + 7, 340, { bold: true, color: SCHOOL_COLOR, fontSize: 13 }, "left"),
      ];
    }),
    { canvas: [{ type: "ellipse", x: 640, y: 390, r1: 112, r2: 112, color: "#ffffff", lineColor: "#c9a24a", lineWidth: 7 }] },
    ...(circle
      ? [{ image: `data:image/png;base64,${Buffer.from(circle).toString("base64")}`, width: 216, absolutePosition: { x: 532, y: 282 } } as Content]
      : [inBox(sheet.student.full_name.split(/\s+/).slice(0, 2).map((word) => word.slice(0, 1).toUpperCase()).join(""), 540, 358, 200, { bold: true, fontSize: 60, color: "#d9d9d9" })]),
    { canvas: [{ type: "rect", x: 20, y: H - 64, w: W - 40, h: 44, r: 16, color: "#ff9800" }, { type: "rect", x: 20, y: H - 64, w: W - 40, h: 20, color: "#ff9800" }] },
    { text: `${SCHOOL_LETTERHEAD.ADDRESS_LINES.join(", ")}   |   ${SCHOOL_LETTERHEAD.PHONE}   |   ${SCHOOL_LETTERHEAD.WEBSITE}`, absolutePosition: { x: 0, y: H - 46 }, width: W, alignment: "center", fontSize: 9, color: "#ffffff" } as Content,
  ];
}

function philosophy(): Content[] {
  return [
    ...head("Our Philosophy", null),
    { canvas: [{ type: "ellipse", x: 200, y: 340, r1: 120, r2: 120, color: SCHOOL_COLOR }, { type: "ellipse", x: 200, y: 340, r1: 100, r2: 100, color: "#ffffff", fillOpacity: 0.12 }] },
    inBox("PHILOSOPHY", 80, 331, 240, { bold: true, fontSize: 24, color: "#ffffff", characterSpacing: 2 }),
    ...PHILOSOPHY.flatMap((name, index): Content[] => [
      { canvas: [{ type: "rect", x: 360, y: 150 + index * 38, w: 360, h: 30, r: 15, color: RAINBOW[index % RAINBOW.length]!, fillOpacity: 0.9 }] },
      // White does not read on the yellow stripe.
      inBox(name.toUpperCase(), 360, 159.5 + index * 38, 360, { bold: true, fontSize: 15, color: RAINBOW[index % RAINBOW.length] === "#ffeb3b" ? SCHOOL_COLOR : "#ffffff" }),
    ]),
    inBox("The student report is based on the philosophy of the school. Each aspect of learning is seamlessly integrated with our philosophy.", 60, 520, W - 120, { fontSize: 12, color: SCHOOL_COLOR }),
  ];
}

// Life @ Millennia WS: the main photo of the student, large.
function life(sheet: MidSemesterSheetResponse, photos: ReadonlyMap<string, Uint8Array>): Content[] {
  const bytes = sheet.main_photo ? photos.get(sheet.main_photo.id) : undefined;
  return [
    ...head("Life @ Millennia WS", null),
    ...(bytes ? [{ image: `data:image/jpeg;base64,${Buffer.from(bytes).toString("base64")}`, fit: [690, 410], absolutePosition: { x: 122, y: 140 } } as Content] : [inBox("No photo yet.", 60, 320, W - 120, { italics: true, color: "#777777", fontSize: 14 })]),
  ];
}

const measure = (value: number | null, unit: string, known: boolean) => (value === null ? (known ? "" : "Not known") : `${value} ${unit}`);

// A tick drawn in a box of 28 by 24: the standard fonts of a PDF have no tick, so it is a line.
const tick = (x: number, y: number): Content => ({ canvas: [{ type: "polyline", lineWidth: 2.2, lineColor: SCHOOL_COLOR, lineCap: "round", lineJoin: "round", points: [{ x: x + 7, y: y + 12.5 }, { x: x + 12, y: y + 17.5 }, { x: x + 21, y: y + 6.5 }] }], absolutePosition: { x: 0, y: 0 } }) as Content;

// Health, drawn in two columns inside the frame: what is said of the health and of the diet on the left; the measures, the days away and the vaccines on the right.
function health(sheet: MidSemesterSheetResponse): Content[] {
  const h = sheet.health;
  const box = (x: number, y: number, w: number, height: number): Content => ({ canvas: [{ type: "rect", x, y, w, h: height, color: "#ffffff", lineColor: SCHOOL_COLOR, lineWidth: 1.2 }] });
  const row = (label: string, value: string, y: number): Content[] => [{ text: label, absolutePosition: { x: 396, y: y + 6 }, bold: true, fontSize: 12, color: SCHOOL_COLOR } as Content, box(560, y, 188, 26), inBox(value, 560, y + 7, 188, { bold: true, fontSize: 11, color: SCHOOL_COLOR })];
  const vaccine = (type: (typeof VACCINES)[number]) => h.vaccines.find((entry) => entry.vaccine_type === type)?.received ?? false;
  const left = VACCINES.slice(0, 6);
  const right = VACCINES.slice(6);
  const checklist = (types: readonly (typeof VACCINES)[number][], x: number): Content[] =>
    types.flatMap((type, index): Content[] => {
      const y = 396 + index * 24;
      return [box(x, y, 100, 24), box(x + 100, y, 28, 24), box(x + 128, y, 28, 24), { text: VACCINE_LABEL[type], absolutePosition: { x: x + 5, y: y + 7 }, fontSize: 10 } as Content, tick(vaccine(type) ? x + 100 : x + 128, y)];
    });
  const heading = (text: string, x: number): Content[] => [box(x, 372, 100, 24), box(x + 100, 372, 28, 24), box(x + 128, 372, 28, 24), { text, absolutePosition: { x: x + 5, y: 379 }, bold: true, fontSize: 10 } as Content, inBox("Yes", x + 100, 379, 28, { bold: true, fontSize: 9 }), inBox("No", x + 128, 379, 28, { bold: true, fontSize: 9 })];
  return [
    ...head("Health", null),
    { text: "Info related to health", absolutePosition: { x: 44, y: 136 }, bold: true, fontSize: 13, color: SCHOOL_COLOR } as Content,
    box(44, 156, 336, 176),
    inBox(h.health_info || NOT_WRITTEN, 52, 163, 320, { fontSize: 10.5, ...(h.health_info ? {} : { italics: true, color: "#777777" }) }, h.health_info ? "justify" : "left"),
    { text: "Dietary habits and our concerns", absolutePosition: { x: 44, y: 342 }, bold: true, fontSize: 13, color: SCHOOL_COLOR } as Content,
    box(44, 362, 336, 176),
    inBox(h.dietary_habits || NOT_WRITTEN, 52, 369, 320, { fontSize: 10.5, ...(h.dietary_habits ? {} : { italics: true, color: "#777777" }) }, h.dietary_habits ? "justify" : "left"),
    ...row("Height", measure(h.height_cm, "cm", h.measures_known), 138),
    ...row("Weight", measure(h.weight_kg, "kg", h.measures_known), 168),
    ...row("BMI", h.bmi === null ? "" : String(h.bmi), 198),
    { text: "Attendance:", absolutePosition: { x: 396, y: 238 }, bold: true, fontSize: 14, color: SCHOOL_COLOR } as Content,
    ...row("With Permission", String(h.attendance.with_permission), 262),
    ...row("Without Permission", String(h.attendance.without_permission), 292),
    ...row("Sick", String(h.attendance.sick), 322),
    { text: "Vaccination checklist", absolutePosition: { x: 396, y: 352 }, bold: true, fontSize: 13, color: SCHOOL_COLOR } as Content,
    ...heading("Vaccines", 396),
    ...checklist(left, 396),
    ...heading("Vaccines", 570),
    ...checklist(right, 570),
  ];
}

// The height and weight of every Mid Semester and Semester report of the school year, this one marked, and the change from the report before: a table of
// boxes like the rest of the health, a cell for each value, "-" where a report kept none.
export function growthRows(history: readonly MidHealthHistoryRow[]): { label: string; cells: string[] }[] {
  const one = (value: number) => (Math.round(value * 10) / 10).toString();
  const change = (index: number, pick: (row: MidHealthHistoryRow) => number | null, unit: string) => {
    const value = pick(history[index]!);
    if (value === null) return "-";
    for (let at = index - 1; at >= 0; at -= 1) {
      const before = pick(history[at]!);
      if (before !== null) return `${value - before > 0 ? "+" : ""}${one(value - before)} ${unit}`;
    }
    return "-";
  };
  return [
    { label: "Height", cells: history.map((row) => (row.height_cm === null ? "-" : `${one(row.height_cm)} cm`)) },
    { label: "Weight", cells: history.map((row) => (row.weight_kg === null ? "-" : `${one(row.weight_kg)} kg`)) },
    { label: "BMI", cells: history.map((row) => (row.bmi === null ? "-" : one(row.bmi))) },
    { label: "Height Change", cells: history.map((_row, index) => change(index, (row) => row.height_cm, "cm")) },
    { label: "Weight Change", cells: history.map((_row, index) => change(index, (row) => row.weight_kg, "kg")) },
  ];
}

export const growthColumn = (row: MidHealthHistoryRow) => `${row.kind === "MID_SEMESTER" ? "Mid Semester" : "Semester"} ${row.position}`;

function growth(sheet: MidSemesterSheetResponse): Content[] {
  const history = sheet.health.history ?? [];
  const labelWidth = 150;
  const width = (W - 88 - labelWidth) / Math.max(history.length, 1);
  const box = (x: number, y: number, w: number, fill: string): Content => ({ canvas: [{ type: "rect", x, y, w, h: 34, color: fill, lineColor: SCHOOL_COLOR, lineWidth: 1.2 }] });
  const header = history.flatMap((row, index): Content[] => {
    const x = 44 + labelWidth + index * width;
    return [box(x, 160, width, row.current ? "#fde9e4" : "#ffffff"), inBox(row.current ? `${growthColumn(row)} (This Report)` : growthColumn(row), x, 172, width, { bold: true, fontSize: 10.5, color: SCHOOL_COLOR })];
  });
  const body = growthRows(history).flatMap((row, line): Content[] => {
    const y = 194 + line * 34;
    return [
      box(44, y, labelWidth, "#ffffff"),
      { text: row.label, absolutePosition: { x: 52, y: y + 11 }, bold: true, fontSize: 11, color: SCHOOL_COLOR } as Content,
      ...row.cells.flatMap((cell, index): Content[] => {
        const x = 44 + labelWidth + index * width;
        return [box(x, y, width, history[index]!.current ? "#fde9e4" : "#ffffff"), inBox(cell, x, y + 11, width, { fontSize: 11 })];
      }),
    ];
  });
  return [...head("Health", "This School Year"), { text: "Height and weight in every report of the school year", absolutePosition: { x: 44, y: 136 }, bold: true, fontSize: 13, color: SCHOOL_COLOR } as Content, box(44, 160, labelWidth, "#ffffff"), ...header, ...body];
}

// The photos of a gallery, one to four, laid out to fill the frame: one large, two side by side, three with two stacked, four in a grid.
function galleryLayout(ids: readonly string[], photos: ReadonlyMap<string, Uint8Array>): Content {
  const image = (id: string, fit: [number, number]): Content => ({ image: `data:image/jpeg;base64,${Buffer.from(photos.get(id)!).toString("base64")}`, fit, alignment: "center" });
  const shown = ids.filter((id) => photos.has(id));
  if (shown.length === 0) return { text: "No photo.", italics: true, color: "#777777" };
  if (shown.length === 1) return { stack: [image(shown[0]!, [690, 380])], alignment: "center" };
  if (shown.length === 2) return { columns: shown.map((id) => image(id, [340, 380])), columnGap: 10 };
  // The big photo at the right is as tall as the two at the left together would leave it; it stands in the middle of their height, not at the top.
  if (shown.length === 3) return { columns: [{ stack: [image(shown[0]!, [340, 184]), { text: " ", fontSize: 8 }, image(shown[1]!, [340, 184])], width: 345 }, { stack: [image(shown[2]!, [340, 376])], width: "*", margin: [0, (376 - Math.min(376, (340 * 3) / 4)) / 2, 0, 0] }], columnGap: 10 };
  return { stack: [{ columns: [image(shown[0]!, [340, 184]), image(shown[1]!, [340, 184])], columnGap: 10 }, { text: " ", fontSize: 8 }, { columns: [image(shown[2]!, [340, 184]), image(shown[3]!, [340, 184])], columnGap: 10 }] };
}

// The key of the main photo of the cover, cut to a circle, among the photos handed to the PDF.
export const CIRCLE = "main-circle";

// The tables of the MTSS Snapshot: where the student stands in each area, and what is planned for the areas of a plan, as flowing tables inside the frame.
const SALMON = "#e0826e";
const mtssGrid = { hLineWidth: () => 1.5, vLineWidth: () => 1.5, hLineColor: () => SCHOOL_COLOR, vLineColor: () => SCHOOL_COLOR, paddingLeft: () => 5, paddingRight: () => 5, paddingTop: () => 6, paddingBottom: () => 6 };
const mtssCell = (text: string, extra: Record<string, unknown> = {}) => ({ text, ...extra });
const mtssHead = (text: string) => mtssCell(text, { bold: true, alignment: "center", fillColor: SALMON, color: SCHOOL_COLOR, fontSize: 11 });

function mtssPages(sheet: MidSemesterSheetResponse, keyed: (key: string, kind: PageKind, node: Content) => Content): Content[] {
  const kind: PageKind = { kind: "mtss" };
  const first = sheet.student.nick_name || sheet.student.full_name.split(/\s+/)[0]!;
  const { foundational, plan, next_check_in } = sheet.mtss;
  return [
    keyed("mtss", kind, { text: "Summary of Baseline & Support Plan", bold: true, alignment: "center", fontSize: 14, margin: [0, 0, 0, 8], pageBreak: "before" }),
    keyed("mtss", kind, {
      table: { widths: [110, 90, 45, "*", 80], headerRows: 1, body: [[mtssHead("Foundational Skills"), mtssHead("Band"), mtssHead("MTSS Tier"), mtssHead("Focus Skill (Gaps)"), mtssHead("Progress Check")], ...foundational.map((row) => [mtssCell(row.area), mtssCell(row.band), mtssCell(row.tier, { alignment: "center" }), mtssCell(row.focus_skill), mtssCell(row.progress_check)])] },
      layout: mtssGrid,
      fontSize: 10,
    } as Content),
    keyed("mtss", kind, { text: `Given below is the MTSS Support Plan for ${first}`, margin: [0, 8, 0, 0], fontSize: 10.5 }),
    keyed("mtss", kind, { text: "MTSS Plan for this period", bold: true, alignment: "center", fontSize: 14, margin: [0, 0, 0, 8], pageBreak: "before" }),
    keyed("mtss", kind, {
      table: { widths: [110, 45, "*", "*"], headerRows: 1, body: [[mtssHead("Foundational Skills"), mtssHead("MTSS Tier"), mtssHead("Plan"), mtssHead("Short term goal")], ...(plan.length > 0 ? plan.map((row) => [mtssCell(row.area), mtssCell(row.tier, { alignment: "center" }), mtssCell(row.strategies), mtssCell(row.short_term_goal)]) : [[mtssCell("No plan for this period.", { colSpan: 4, italics: true, color: "#777777" }), {}, {}, {}]])] },
      layout: mtssGrid,
      fontSize: 10,
    } as Content),
    keyed("mtss", kind, { text: [{ text: "Next Check-In Meeting", bold: true }, { text: `   : ${next_check_in ? dateLabel(next_check_in) : "Not set"} | Homeroom Teacher & MTSS Coordinator will contact you.` }], margin: [0, 14, 0, 0], fontSize: 11 }),
  ];
}

const SECTIONS = [
  ["Learning Focus", "learning_focus"],
  ["Accomplishments", "accomplishments"],
  ["Areas of Growth", "areas_of_growth"],
  ["Classroom Support", "classroom_support"],
  ["Parental Support", "parental_support"],
  ["", "closing"],
] as const;

// `pageKind` is what each page is. It is found by laying the pages out once (every node says what it belongs to, in its headline level, which the layout keeps),
// and the ground is drawn the second time, when the pages are known.
export function midSemesterDocument(sheet: MidSemesterSheetResponse, photos: ReadonlyMap<string, Uint8Array> = new Map(), pageKind: Map<number, PageKind> = new Map()): TDocumentDefinitions {
  const circle = photos.get(CIRCLE) ?? null;
  const kindList: PageKind[] = [];
  const keyed = (_key: string, kind: PageKind, node: Content): Content => {
    let at = kindList.indexOf(kind);
    if (at < 0) at = kindList.push(kind) - 1;
    return { ...(node as object), headlineLevel: at + 1 } as unknown as Content;
  };
  const page = (kind: PageKind): Content => keyed(kind.kind, kind, { text: " ", fontSize: 1, pageBreak: "after" });
  // The cover, then the main photo, the philosophy and the health, each a page drawn behind the page; the activities follow, and the MTSS ends the report.
  const content: Content[] = [page({ kind: "cover" }), ...(sheet.main_photo && photos.has(sheet.main_photo.id) ? [page({ kind: "life" })] : []), page({ kind: "philosophy" }), page({ kind: "health" }), ...((sheet.health.history ?? []).some((row) => row.height_cm !== null || row.weight_kg !== null) ? [page({ kind: "growth" })] : [])];
  sheet.pillars.forEach((group) =>
    group.activities.forEach((activity, index) => {
      const key = `activity-${activity.subject.id}`;
      const kind: PageKind = { kind: "activity", title: group.pillar === null ? "Subjects" : PILLAR_NAME[group.pillar], subtitle: activity.subject.name };
      const blocks: Content[] = SECTIONS.flatMap(([name, field]): Content[] => {
        const text = activity[field].trim();
        if (field === "closing" && text === "") return [];
        const shown: Content = text === "" ? { text: NOT_WRITTEN, italics: true, color: "#777777" } : { text, alignment: "justify" };
        return [...(name ? [{ text: name, bold: true, margin: [0, 6, 0, 1] } as Content] : [{ text: "", margin: [0, 6, 0, 0] } as Content]), { ...shown, margin: [0, 0, 0, 4] } as Content];
      });
      const lastOfLast = index === group.activities.length - 1 && group === sheet.pillars[sheet.pillars.length - 1];
      for (const block of blocks) content.push(keyed(key, kind, block));
      const ids = activity.photos.map((photo) => photo.id).filter((id) => photos.has(id));
      if (ids.length > 0) {
        const galleryKey = `gallery-${activity.subject.id}`;
        const galleryKind: PageKind = { kind: "gallery", title: "Gallery", subtitle: activity.subject.name };
        content.push(keyed(galleryKey, galleryKind, { text: " ", fontSize: 1, pageBreak: "before" }));
        content.push(keyed(galleryKey, galleryKind, galleryLayout(ids, photos)));
      }
      if (!lastOfLast) content.push({ text: " ", fontSize: 1, pageBreak: "after" } as Content);
    }),
  );
  // Excellence: each event of the narrative on its own page, then the Gallery of the student in it.
  (sheet.events ?? []).forEach((event, index) => {
    const kind: PageKind = { kind: "activity", title: PILLAR_NAME.EXCELLENCE, subtitle: event.title };
    if (index > 0 || sheet.pillars.length > 0) content.push({ text: " ", fontSize: 1, pageBreak: "after" } as Content);
    const text = event.text.trim();
    content.push(keyed(`event-${event.id}`, kind, text === "" ? { text: NOT_WRITTEN, italics: true, color: "#777777", margin: [0, 6, 0, 4] } : { text, alignment: "justify", margin: [0, 6, 0, 4] }));
    const ids = event.photos.map((photo) => photo.id).filter((id) => photos.has(id));
    if (ids.length > 0) {
      const galleryKind: PageKind = { kind: "gallery", title: "Gallery", subtitle: event.title };
      content.push(keyed(`gallery-event-${event.id}`, galleryKind, { text: " ", fontSize: 1, pageBreak: "before" }));
      content.push(keyed(`gallery-event-${event.id}`, galleryKind, galleryLayout(ids, photos)));
    }
  });
  content.push(...mtssPages(sheet, keyed));
  return {
    pageSize: { width: W, height: H },
    pageMargins: [48, 136, 48, 48],
    defaultStyle: { font: "Times", fontSize: 11, lineHeight: 1.2 },
    info: { title: midSemesterTitle(sheet) },
    // The pages of an activity are known when its nodes are placed: each node says which one it belongs to.
    pageBreakBefore: (current) => {
      const kind = current.headlineLevel ? kindList[current.headlineLevel - 1] : undefined;
      if (kind) for (const page of current.pageNumbers ?? []) pageKind.set(page, kind);
      return false;
    },
    background: (pageNumber) => {
      const kind = pageKind.get(pageNumber) ?? ({ kind: "activity", title: "", subtitle: "" } as PageKind);
      const drawn = kind.kind === "cover" ? cover(sheet, circle) : kind.kind === "life" ? life(sheet, photos) : kind.kind === "philosophy" ? philosophy() : kind.kind === "health" ? health(sheet) : kind.kind === "growth" ? growth(sheet) : kind.kind === "mtss" ? head("Baseline Diagnostic", "And MTSS Snapshot") : head(kind.title, kind.subtitle);
      return { stack: pinned([rainbow(), panel(), ...drawn]) } as Content;
    },
    content,
  };
}

export async function renderMidSemesterPdf(sheet: MidSemesterSheetResponse, photos: ReadonlyMap<string, Uint8Array> = new Map()): Promise<Uint8Array> {
  const pageKind = new Map<number, PageKind>();
  await pdfmake.createPdf(midSemesterDocument(sheet, photos, pageKind)).getBuffer();
  return new Uint8Array(await pdfmake.createPdf(midSemesterDocument(sheet, photos, pageKind)).getBuffer());
}
