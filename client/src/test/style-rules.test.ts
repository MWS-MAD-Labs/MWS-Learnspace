import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// docs/client/design.md: what a component may not do. Only <style> blocks are read.
const sources = import.meta.glob("/src/**/*.svelte", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

// Round shapes that are meant to be round: avatars, spinners, the dot of a toast, and the round choice box of a table.
const ROUND_ALLOWED = ["/src/lib/components/ui/Avatar.svelte", "/src/lib/components/ui/Switch.svelte", "/src/lib/components/ui/Spinner.svelte", "/src/lib/components/ui/Toaster.svelte", "/src/lib/components/ui/RoleBadge.svelte", "/src/lib/components/ui/Checkbox.svelte", "/src/lib/components/dashboard/ObservationSummary.svelte"
];

// Where the gold of the brand may be seen: a mark of something reached, new, or the identity itself.
const GOLD_ALLOWED = [
  "/src/lib/components/ui/Badge.svelte",
  "/src/lib/components/ui/Tabs.svelte",
  "/src/lib/components/ui/TabList.svelte",
  "/src/lib/components/ui/PageHeader.svelte",
  "/src/lib/components/ui/ScoreMeter.svelte",
  "/src/lib/components/guardian/GuardianReportList.svelte",
  "/src/lib/components/guardian/GuardianReportView.svelte",
  "/src/lib/components/iep/IepGoalCard.svelte",
];

type Rule = { name: string; pattern: RegExp; allowedIn?: string[] };

const RULES: Rule[] = [
  { name: "a hex color (use a variable from _tokens.scss)", pattern: /#[0-9a-fA-F]{3,8}\b/ },
  { name: "upper case text", pattern: /text-transform:\s*uppercase/ },
  { name: "letter spacing", pattern: /letter-spacing:/ },
  { name: "a heavy font weight (800 or 900)", pattern: /font-weight:\s*(800|900)/ },
  { name: "the gold brand color (it is not for hover or focus)", pattern: /var\(--color-secondary/, allowedIn: GOLD_ALLOWED },
  { name: "a fully round shape", pattern: /var\(--radius-full\)|border-radius:\s*999px/, allowedIn: ROUND_ALLOWED },
];

const styleOf = (source: string) => source.match(/<style[\s\S]*?<\/style>/)?.[0] ?? "";

export function violations(files: Record<string, string>): string[] {
  return Object.entries(files).flatMap(([path, source]) =>
    RULES.filter((rule) => !rule.allowedIn?.includes(path) && rule.pattern.test(styleOf(source))).map((rule) => `${path}: ${rule.name}`),
  );
}

describe("component style rules", () => {
  it("finds the components to check", () => {
    expect(Object.keys(sources).length).toBeGreaterThan(30);
  });

  it("holds for every component", () => {
    expect(violations(sources)).toEqual([]);
  });

  describe("the check itself", () => {
    const style = (css: string, path = "/src/lib/components/ui/Demo.svelte") => violations({ [path]: `<p>#fff</p>\n<style lang="scss">\n${css}\n</style>` });

    it.each([
      ["color: #7e1518;", "a hex color"],
      ["background: #fff;", "a hex color"],
      ["text-transform: uppercase;", "upper case text"],
      ["letter-spacing: 0.04em;", "letter spacing"],
      ["font-weight: 800;", "a heavy font weight"],
      ["color: var(--color-secondary);", "the gold brand color"],
      ["border-radius: var(--radius-full);", "a fully round shape"],
      ["border-radius: 999px;", "a fully round shape"],
    ])("catches %s", (css, rule) => {
      expect(style(css).join()).toContain(rule);
    });

    it("lets the gold stay where it marks something reached or new, and nowhere else", () => {
      expect(style("background: var(--color-secondary);", "/src/lib/components/ui/Badge.svelte")).toEqual([]);
      expect(style("background: var(--color-secondary);", "/src/lib/components/ui/Button.svelte").join()).toContain("the gold brand color");
    });

    it("lets round shapes stay round where they belong", () => {
      expect(style("border-radius: var(--radius-full);", "/src/lib/components/ui/Avatar.svelte")).toEqual([]);
    });

    it("reads only the style block, so markup and imports are not flagged", () => {
      expect(style("color: var(--color-text);")).toEqual([]);
    });

    it("accepts the normal tokens", () => {
      expect(style("border-radius: var(--radius-md); font-weight: 600; box-shadow: var(--shadow-xs);")).toEqual([]);
    });
  });
});

// The base styles, read as text: the corner of the app and the spacing of headings.
const baseStyle = (name: string) => readFileSync(resolve(process.cwd(), "src/styles", name), "utf8");

describe("base styles", () => {
  const tokens = baseStyle("_tokens.scss");
  const global = baseStyle("global.scss");

  it("give every corner the same 4px radius", () => {
    for (const name of ["sm", "md", "lg"]) {
      expect(tokens).toMatch(new RegExp(`--radius-${name}: 0\\.25rem;`));
    }
  });

  it("never tighten the letters of a heading", () => {
    expect(global).toContain("h1");
    expect(global).not.toMatch(/letter-spacing:\s*-/);
  });
});

describe("select labels", () => {
  it("never wrap the label, the value or an option", () => {
    const style = styleOf(sources["/src/lib/components/ui/Select.svelte"] ?? "");
    for (const selector of [".label", ".value", ".option"]) {
      const block = style.slice(style.indexOf(`${selector} {`));
      expect(block.slice(0, block.indexOf("}"))).toContain("white-space: nowrap");
    }
  });
});
