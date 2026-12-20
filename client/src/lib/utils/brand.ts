import { appPath } from "#lib/utils/app-path.ts";

export enum BrandMark {
  ICON = "icon",
  LOGO = "logo",
}

export const BRAND_IMAGE: Record<BrandMark, string> = {
  [BrandMark.ICON]: appPath("/brand/learnspace-icon-192.png"),
  [BrandMark.LOGO]: appPath("/brand/learnspace-logo.png"),
};

// Smallest widths the brand guide allows, in pixels.
export const BRAND_MIN_WIDTH: Record<BrandMark, number> = {
  [BrandMark.ICON]: 24,
  [BrandMark.LOGO]: 180,
};

// Clear space is a quarter of the icon width on each side. In the full logo the icon is about 28% of the width.
const ICON_SHARE: Record<BrandMark, number> = {
  [BrandMark.ICON]: 1,
  [BrandMark.LOGO]: 0.28,
};

export function brandWidth(mark: BrandMark, wanted: number): number {
  return Math.max(wanted, BRAND_MIN_WIDTH[mark]);
}

export function brandClearSpace(mark: BrandMark, width: number): number {
  return Math.round(width * ICON_SHARE[mark] * 0.25);
}
