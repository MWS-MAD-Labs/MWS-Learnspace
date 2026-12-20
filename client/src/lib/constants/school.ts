import { appPath } from "#lib/utils/app-path.ts";

// The school as its letterhead names it, on the sheets of the reports and in the PDF.
export const SCHOOL_LETTERHEAD = {
  NAME: "Millennia World School",
  ADDRESS_LINES: ["Jl. Merpati Raya 103A Sawah Lama", "Ciputat, Tangerang Selatan 15411"],
  PHONE: "0821 1150 7100",
  WEBSITE: "www.millenniaws.sch.id",
  EMAIL: "information@millennia21.id",
} as const;

export const SCHOOL_LOGO_PATH = appPath("/brand/millennia-logo.svg");
