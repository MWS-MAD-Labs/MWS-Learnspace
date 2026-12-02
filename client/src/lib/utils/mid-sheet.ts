import { MONTH_NAMES } from "#lib/utils/class-report.ts";

// "12 March 2014": the date of birth on the cover, as the PDF writes it.
export const sheetDate = (value: string | null): string => (value ? `${Number(value.slice(8, 10))} ${MONTH_NAMES[Number(value.slice(5, 7)) - 1] ?? ""} ${value.slice(0, 4)}` : "");

// How a gallery of one to four photos is laid out, as in the PDF: one large, two side by side, three with two stacked beside a tall one, four in a grid.
export type GalleryLayout = "none" | "one" | "two" | "three" | "four";
export const galleryLayout = (count: number): GalleryLayout => (count <= 0 ? "none" : count === 1 ? "one" : count === 2 ? "two" : count === 3 ? "three" : "four");

// The two letters of the name when there is no photo.
export const nameInitials = (name: string): string =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.slice(0, 1).toUpperCase())
    .join("");

// The page of the PDF is 792 by 612 points and every part of the sheet stands where the PDF draws it. These are the shapes the PDF draws (the same numbers as
// `server/src/utils/mid-semester-pdf.ts`), so the page and the file are one design; a part is placed by `at`, in the points of the PDF, and the sheet scales them.
export const SHEET_WIDTH = 792;
export const STRIPES = ["purple", "indigo", "blue", "green", "yellow", "orange", "red"] as const;
const STRIPE_WIDTH = 150;
const STRIPE_SLANT = 160;

// One slanted stripe of the rainbow behind a page, as the corners of a polygon in points.
export const stripePolygon = (index: number): string => {
  const point = (x: number, y: string) => `calc(var(--u) * ${x}) ${y}`;
  const left = index * STRIPE_WIDTH;
  const right = left + STRIPE_WIDTH;
  return `polygon(${point(left, "0")}, ${point(right, "0")}, ${point(right - STRIPE_SLANT, "100%")}, ${point(left - STRIPE_SLANT, "100%")})`;
};

// The cloud bank at the foot of the maroon head of the cover: [x, y of the centre, radius].
export const CLOUDS: readonly (readonly [number, number, number])[] = [
  [52, 214, 28], [94, 208, 36], [132, 214, 26],
  [190, 210, 24], [232, 204, 40], [282, 212, 26],
  [340, 214, 22], [380, 208, 32], [424, 214, 22],
  [486, 206, 44], [540, 212, 28], [590, 214, 20],
  [640, 208, 34], [690, 214, 24], [732, 206, 36],
];

// The height of each row of the profile on the cover, and where each row starts.
export const PROFILE_HEIGHTS = [28, 28, 28, 28, 28, 28, 46] as const;
export const profileTop = (index: number): number => 300 + PROFILE_HEIGHTS.slice(0, index).reduce((sum, height) => sum + height, 0);

// Where a part stands, in points: the left, the top, the width, the height and the size of the letters. Only what is given is set.
export const at = (x: number, y: number, w?: number, h?: number, fs?: number): string =>
  `--x:${x};--y:${y}${w === undefined ? "" : `;--w:${w}`}${h === undefined ? "" : `;--h:${h}`}${fs === undefined ? "" : `;--fs:${fs}`}`;

// The vaccines of the checklist are two tables of six; the second takes the rest.
export const VACCINES_PER_TABLE = 6;
