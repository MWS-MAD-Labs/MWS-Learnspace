import { describe, expect, it } from "vitest";

const routes = import.meta.glob("/src/routes/**/*.svelte", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

const ALLOWED_DYNAMIC_METADATA = new Set([
  "/src/routes/(app)/classes/[id]/+layout.svelte",
  "/src/routes/(app)/observations/[id]/+page.svelte",
  // The year, how many holidays and how many school days off, as in the mockup.
  "/src/routes/(app)/holidays/+page.svelte",
  // How many units and schedules, and how many are dated.
  "/src/routes/(app)/school-hours/+page.svelte",
  // Whether the portal is open, and the period open now or next.
  "/src/routes/(app)/family-portal/+page.svelte",
]);

export function subtitleViolations(files: Record<string, string>): string[] {
  return Object.entries(files).flatMap(([path, source]) => {
    const usesSubtitle = /<PageHeader\b[^>]*\b(eyebrow|meta)=/.test(source);
    if (!usesSubtitle || ALLOWED_DYNAMIC_METADATA.has(path)) return [];
    return [`${path}: static/decorative PageHeader subtitle`];
  });
}

describe("page subtitle rules", () => {
  it("keeps route headers free of decorative subtitles", () => {
    expect(subtitleViolations(routes)).toEqual([]);
  });

  it("catches a static subtitle", () => {
    expect(subtitleViolations({ "/src/routes/demo/+page.svelte": '<PageHeader title="Demo" meta="Helpful text" />' })).toEqual([
      "/src/routes/demo/+page.svelte: static/decorative PageHeader subtitle",
    ]);
  });

  it("allows the explicitly reviewed dynamic metadata routes", () => {
    expect(subtitleViolations({ "/src/routes/(app)/classes/[id]/+layout.svelte": '<PageHeader title={name} eyebrow={meta} />' })).toEqual([]);
  });
});
