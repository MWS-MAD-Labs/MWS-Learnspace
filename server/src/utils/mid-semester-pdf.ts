import type { Content, TDocumentDefinitions } from "pdfmake/interfaces";
import { REPORT_PILLAR_ORDER } from "../constants/class-report";
import { SCHOOL_COLOR, SCHOOL_LETTERHEAD } from "../constants/school";
import type { MidSemesterSheetResponse } from "../model/mid-semester-report-model";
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

export type PageKind = { kind: "cover" } | { kind: "philosophy" } | { kind: "activity"; title: string; subtitle: string } | { kind: "gallery"; title: string; subtitle: string };

export const midSemesterTitle = (sheet: Pick<MidSemesterSheetResponse, "student" | "semester">) => `Mid Semester ${sheet.semester.position} Report, ${sheet.student.full_name}`;

// The name of the file, plain letters only so every system keeps it.
export const midSemesterFileName = (sheet: Pick<MidSemesterSheetResponse, "student" | "semester">) =>
  `${sheet.student.full_name} - Mid Semester ${sheet.semester.position}.pdf`.replace(/[^A-Za-z0-9 ._-]/g, "").replace(/\s+/g, " ").trim();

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
const inBox = (text: string, x: number, y: number, width: number, extra: Record<string, unknown>, alignment: "left" | "center" = "center"): Content => ({ columns: [{ width, text, alignment, ...extra }], absolutePosition: { x, y } }) as Content;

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
const PROFILE_HEIGHTS = [30, 30, 30, 30, 30, 48];

function cover(sheet: MidSemesterSheetResponse): Content[] {
  const rows: [string, string][] = [
    ["Name:", sheet.student.full_name],
    ["Date of Birth", dateLabel(sheet.profile.birth_date)],
    ["Father's Name:", sheet.profile.father ?? ""],
    ["Mother's Name:", sheet.profile.mother ?? ""],
    ["Contact Number:", sheet.profile.phone ?? ""],
    ["Address:", sheet.profile.address ?? ""],
  ];
  return [
    { canvas: [{ type: "rect", x: 20, y: 20, w: W - 40, h: 190, r: 16, color: SCHOOL_COLOR }, ...[110, 250, 390, 530, 670].map((x) => ({ type: "ellipse" as const, x, y: 214, r1: 70, r2: 26, color: "#f1f1f1" })), { type: "rect", x: 20, y: 214, w: W - 40, h: 30, color: "#f1f1f1" }] },
    { svg: schoolLogoSvg(), width: 74, absolutePosition: { x: 52, y: 52 } } as Content,
    { text: SCHOOL_LETTERHEAD.NAME.toUpperCase(), absolutePosition: { x: 140, y: 46 }, bold: true, fontSize: 32, color: "#ffffff", characterSpacing: 1 } as Content,
    { text: "KINDERGARTEN  |  ELEMENTARY  |  JUNIOR HIGH", absolutePosition: { x: 140, y: 96 }, bold: true, fontSize: 15, color: "#ffffff", characterSpacing: 1 } as Content,
    { text: `Mid Semester ${sheet.semester.position}  |  ${sheet.class.label}${sheet.status === "APPROVED" ? "" : "  |  Draft"}`, absolutePosition: { x: 140, y: 140 }, bold: true, fontSize: 22, color: "#ffffff" } as Content,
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
    inBox(sheet.student.full_name.split(/\s+/).slice(0, 2).map((word) => word.slice(0, 1).toUpperCase()).join(""), 540, 358, 200, { bold: true, fontSize: 60, color: "#d9d9d9" }),
    { canvas: [{ type: "rect", x: 20, y: H - 64, w: W - 40, h: 44, r: 16, color: "#ff9800" }, { type: "rect", x: 20, y: H - 64, w: W - 40, h: 20, color: "#ff9800" }] },
    { text: `${SCHOOL_LETTERHEAD.ADDRESS_LINES.join(", ")}   |   ${SCHOOL_LETTERHEAD.PHONE}   |   ${SCHOOL_LETTERHEAD.WEBSITE}`, absolutePosition: { x: 0, y: H - 46 }, width: W, alignment: "center", fontSize: 9, color: "#ffffff" } as Content,
  ];
}

function philosophy(): Content[] {
  return [
    ...head("Our Philosophy", null),
    { canvas: [{ type: "ellipse", x: 200, y: 340, r1: 120, r2: 120, color: SCHOOL_COLOR }, { type: "ellipse", x: 200, y: 340, r1: 100, r2: 100, color: "#ffffff", fillOpacity: 0.12 }] },
    inBox("PHILOSOPHY", 80, 328, 240, { bold: true, fontSize: 24, color: "#ffffff", characterSpacing: 2 }),
    ...PHILOSOPHY.flatMap((name, index): Content[] => [
      { canvas: [{ type: "rect", x: 360, y: 150 + index * 38, w: 360, h: 30, r: 15, color: RAINBOW[index % RAINBOW.length]!, fillOpacity: 0.9 }] },
      // White does not read on the yellow stripe.
      { text: name.toUpperCase(), absolutePosition: { x: 380, y: 157 + index * 38 }, bold: true, fontSize: 15, color: RAINBOW[index % RAINBOW.length] === "#ffeb3b" ? SCHOOL_COLOR : "#ffffff" } as Content,
    ]),
    inBox("The student report is based on the philosophy of the school. Each aspect of learning is seamlessly integrated with our philosophy.", 60, 520, W - 120, { fontSize: 12, color: SCHOOL_COLOR }),
  ];
}

// The photos of a gallery, one to four, laid out to fill the frame: one large, two side by side, three with two stacked, four in a grid.
function galleryLayout(ids: readonly string[], photos: ReadonlyMap<string, Uint8Array>): Content {
  const image = (id: string, fit: [number, number]): Content => ({ image: `data:image/jpeg;base64,${Buffer.from(photos.get(id)!).toString("base64")}`, fit, alignment: "center" });
  const shown = ids.filter((id) => photos.has(id));
  if (shown.length === 0) return { text: "No photo.", italics: true, color: "#777777" };
  if (shown.length === 1) return { stack: [image(shown[0]!, [690, 380])], alignment: "center" };
  if (shown.length === 2) return { columns: shown.map((id) => image(id, [340, 380])), columnGap: 10 };
  if (shown.length === 3) return { columns: [{ stack: [image(shown[0]!, [340, 184]), { text: " ", fontSize: 8 }, image(shown[1]!, [340, 184])], width: 345 }, { stack: [image(shown[2]!, [340, 376])], width: "*" }], columnGap: 10 };
  return { stack: [{ columns: [image(shown[0]!, [340, 184]), image(shown[1]!, [340, 184])], columnGap: 10 }, { text: " ", fontSize: 8 }, { columns: [image(shown[2]!, [340, 184]), image(shown[3]!, [340, 184])], columnGap: 10 }] };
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
  const kindList: PageKind[] = [];
  const keyed = (_key: string, kind: PageKind, node: Content): Content => {
    let at = kindList.indexOf(kind);
    if (at < 0) at = kindList.push(kind) - 1;
    return { ...(node as object), headlineLevel: at + 1 } as unknown as Content;
  };
  const content: Content[] = [keyed("cover", { kind: "cover" }, { text: " ", fontSize: 1, pageBreak: "after" }), keyed("philosophy", { kind: "philosophy" }, { text: " ", fontSize: 1, pageBreak: "after" })];
  sheet.pillars.forEach((group) =>
    group.activities.forEach((activity, index) => {
      const key = `activity-${activity.subject.id}`;
      const kind: PageKind = { kind: "activity", title: PILLAR_NAME[group.pillar], subtitle: activity.subject.name };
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
    background: (page) => {
      const kind = pageKind.get(page) ?? ({ kind: "activity", title: "", subtitle: "" } as PageKind);
      return { stack: pinned([rainbow(), panel(), ...(kind.kind === "cover" ? cover(sheet) : kind.kind === "philosophy" ? philosophy() : head(kind.title, kind.subtitle))]) } as Content;
    },
    content,
  };
}

export async function renderMidSemesterPdf(sheet: MidSemesterSheetResponse, photos: ReadonlyMap<string, Uint8Array> = new Map()): Promise<Uint8Array> {
  const pageKind = new Map<number, PageKind>();
  await pdfmake.createPdf(midSemesterDocument(sheet, photos, pageKind)).getBuffer();
  return new Uint8Array(await pdfmake.createPdf(midSemesterDocument(sheet, photos, pageKind)).getBuffer());
}
