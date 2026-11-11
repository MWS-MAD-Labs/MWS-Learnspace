import { render, screen } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import BrandLogo from "#lib/components/ui/BrandLogo.svelte";
import { BRAND_MIN_WIDTH, BrandMark, brandClearSpace, brandWidth } from "#lib/utils/brand.ts";

describe("brand sizes", () => {
  it("never goes under the smallest widths of the guide", () => {
    expect(brandWidth(BrandMark.ICON, 10)).toBe(BRAND_MIN_WIDTH[BrandMark.ICON]);
    expect(brandWidth(BrandMark.LOGO, 100)).toBe(180);
    expect(brandWidth(BrandMark.LOGO, 240)).toBe(240);
  });

  it("keeps a quarter of the icon width free on each side", () => {
    expect(brandClearSpace(BrandMark.ICON, 48)).toBe(12);
    expect(brandClearSpace(BrandMark.LOGO, 250)).toBe(18);
  });
});

describe("BrandLogo", () => {
  it("shows the logo with the name as its text and at least the smallest width", () => {
    render(BrandLogo, { label: "Learnspace", width: 120 });
    const image = screen.getByAltText("Learnspace");
    expect(image).toHaveAttribute("src", "/brand/learnspace-logo.png");
    expect(image).toHaveAttribute("width", "180");
  });

  it("shows the icon alone", () => {
    render(BrandLogo, { label: "Learnspace", mark: BrandMark.ICON, width: 32 });
    expect(screen.getByAltText("Learnspace")).toHaveAttribute("src", "/brand/learnspace-icon-192.png");
  });
});
