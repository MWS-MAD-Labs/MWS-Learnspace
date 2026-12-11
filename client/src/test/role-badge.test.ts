import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import UserCard from "#lib/components/layout/UserCard.svelte";
import RoleBadge from "#lib/components/ui/RoleBadge.svelte";
import { BadgeTone } from "#lib/constants/ui.ts";

const sources = import.meta.glob("/src/lib/components/ui/RoleBadge.svelte", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const SOURCE = Object.values(sources)[0]!;
// Vite hands back an empty string for a stylesheet read as raw text, so the tokens are read from disk.
const TOKENS = readFileSync(resolve(process.cwd(), "src/styles/_tokens.scss"), "utf8");

// The colour of a --color-* token from _tokens.scss, as [r, g, b].
function tokenColor(name: string): [number, number, number] {
  const hex = TOKENS.match(new RegExp(`--${name}:\\s*#([0-9a-fA-F]{6})`))?.[1];
  if (!hex) throw new Error(`No hex colour for ${name}`);
  return [0, 2, 4].map((offset) => parseInt(hex.slice(offset, offset + 2), 16)) as [number, number, number];
}

// WCAG contrast ratio between two colours.
function contrast(left: [number, number, number], right: [number, number, number]) {
  const luminance = (rgb: number[]) => {
    const [r, g, b] = rgb.map((channel) => {
      const value = channel / 255;
      return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  const [lighter, darker] = [luminance(left), luminance(right)].sort((a, b) => b - a);
  return (lighter! + 0.05) / (darker! + 0.05);
}

// What a tone sets for the text and the tint behind it, read from the stylesheet itself.
function tonePair(tone: string) {
  const block = tone === "neutral" ? SOURCE.match(/\.role-badge \{([^}]*)\}/)![1]! : SOURCE.match(new RegExp(`\\.${tone} \\{([^}]*)\\}`))![1]!;
  const base = SOURCE.match(/\.role-badge \{([^}]*)\}/)![1]!;
  const read = (property: string) => (block.match(new RegExp(`--${property}:\\s*var\\(--([a-z-]+)\\)`)) ?? base.match(new RegExp(`--${property}:\\s*var\\(--([a-z-]+)\\)`)))![1]!;
  return { text: read("role-text"), soft: read("role-soft") };
}

describe("RoleBadge", () => {
  it("shows its label with a dot beside it, as one pill", () => {
    const { container } = render(RoleBadge, { label: "Super Admin", tone: BadgeTone.PRIMARY });

    const badge = screen.getByText("Super Admin").closest(".role-badge")!;
    expect(badge).toHaveClass("primary");
    expect(badge.querySelectorAll(".dot")).toHaveLength(1);
    expect(container.querySelectorAll(".role-badge")).toHaveLength(1);
  });

  it("hides the dot from a screen reader, which only needs the role", () => {
    render(RoleBadge, { label: "Teacher", tone: BadgeTone.SUCCESS });

    expect(screen.getByText("Teacher").closest(".role-badge")!.querySelector(".dot")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByText("Teacher").closest(".role-badge")).toHaveTextContent(/^Teacher$/);
  });

  it("falls back to the neutral tone", () => {
    render(RoleBadge, { label: "Guest" });

    expect(screen.getByText("Guest").closest(".role-badge")).toHaveClass("neutral");
  });

  it("is flat: no ring, no gradient, no movement, nothing clipped", () => {
    expect(SOURCE).not.toMatch(/conic-gradient|linear-gradient|radial-gradient/);
    expect(SOURCE).not.toMatch(/::before|::after/);
    expect(SOURCE).not.toMatch(/transition|animation|@keyframes|rotate|transform/);
    expect(SOURCE).not.toMatch(/:hover|:focus/);
    expect(SOURCE).not.toMatch(/overflow:\s*hidden/);
    expect(SOURCE).not.toMatch(/transparent/);
  });

  it("has a thin border made from the role colour and the card, a tint, and a dot in the role colour", () => {
    expect(SOURCE).toMatch(/border:\s*1px solid color-mix\(in srgb, var\(--role-color\) \d+%, var\(--color-surface-card\)\)/);
    expect(SOURCE).toMatch(/background:\s*var\(--role-soft\)/);
    expect(SOURCE).toMatch(/\.dot \{[^}]*background:\s*var\(--role-color\)/);
  });

  it("has a colour, a tint and a text colour for every tone", () => {
    for (const tone of [BadgeTone.PRIMARY, BadgeTone.INFO, BadgeTone.SUCCESS, BadgeTone.WARNING]) {
      expect(SOURCE).toMatch(new RegExp(`\\.${tone} \\{[^}]*--role-color:[^}]*--role-soft:[^}]*--role-text:`));
    }
  });

  it.each([BadgeTone.NEUTRAL, BadgeTone.PRIMARY, BadgeTone.INFO, BadgeTone.SUCCESS, BadgeTone.WARNING])("keeps the text of the %s tone readable on its tint", (tone) => {
    const { text, soft } = tonePair(tone);

    expect(contrast(tokenColor(text), tokenColor(soft))).toBeGreaterThanOrEqual(4.5);
  });

  it("does not use the muted grey for the neutral text, which is too faint on its tint", () => {
    expect(tonePair(BadgeTone.NEUTRAL).text).toBe("color-text");
  });
});

describe("UserCard", () => {
  it("shows the name, the role as words and the initials, without a role badge", () => {
    render(UserCard, { email: "ana@millennia21.id", fullName: "Ana Putri", role: "SUPER_ADMIN" });

    expect(screen.getByText("Ana Putri")).toBeInTheDocument();
    expect(screen.getByText("Super Admin")).toBeInTheDocument();
    expect(screen.getByText("AP")).toBeInTheDocument();
    expect(document.querySelector(".role-badge")).toBeNull();
  });

  it("shows the email as the name when there is no full name", () => {
    render(UserCard, { email: "dummystaff@millennia21.id", role: "TEACHER" });

    expect(screen.getAllByText("dummystaff@millennia21.id")).toHaveLength(1);
  });

  it("folded to the rail, keeps only the initials with the name and role as its tooltip", () => {
    const { container } = render(UserCard, { email: "ana@millennia21.id", fullName: "Ana Putri", role: "TEACHER", collapsed: true });

    expect(screen.queryByText("Ana Putri")).toBeNull();
    expect(container.querySelector(".user-card")).toHaveAttribute("title", "Ana Putri, Teacher");
  });
});
