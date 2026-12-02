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
