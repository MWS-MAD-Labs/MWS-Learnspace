import { render, screen } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import RoleBadge from "#lib/components/ui/RoleBadge.svelte";
import UserCard from "#lib/components/layout/UserCard.svelte";
import { BadgeTone } from "#lib/constants/ui.ts";

const sources = import.meta.glob("/src/lib/components/ui/RoleBadge.svelte", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const SOURCE = Object.values(sources)[0]!;
const gradient = SOURCE.match(/conic-gradient\([^;]*\);/)![0];

describe("RoleBadge", () => {
  it("shows its label and takes the class of its tone", () => {
    render(RoleBadge, { label: "Super Admin", tone: BadgeTone.PRIMARY });

    expect(screen.getByText("Super Admin").closest(".role-badge")).toHaveClass("primary");
  });

  it("falls back to the neutral tone", () => {
    render(RoleBadge, { label: "Guest" });

    expect(screen.getByText("Guest").closest(".role-badge")).toHaveClass("neutral");
  });

  it("has a ring of solid colours, so the page behind it never shows through", () => {
    expect(gradient).not.toMatch(/transparent|rgba?\(|#[0-9a-f]{3,8}\b/i);
    expect(gradient).toContain("var(--role-color)");
    expect(gradient).toContain("var(--role-ring)");
  });

  it("makes the second colour of the ring from the role colour and the card, not from white", () => {
    expect(SOURCE).toMatch(/--role-ring:\s*color-mix\(in srgb, var\(--role-color\) \d+%, var\(--color-surface-card\)\)/);
  });

  it("turns the ring on hover and focus, and stops when motion is reduced", () => {
    expect(SOURCE).toMatch(/&:hover::before,\s*&:focus-within::before\s*\{\s*rotate: 180deg;/);
    expect(SOURCE).toMatch(/prefers-reduced-motion: reduce[\s\S]*transition: none/);
  });

  it("has a colour for every tone except neutral", () => {
    for (const tone of [BadgeTone.PRIMARY, BadgeTone.INFO, BadgeTone.SUCCESS, BadgeTone.WARNING]) {
      expect(SOURCE).toMatch(new RegExp(`\\.${tone}\\s*\\{[^}]*--role-color:[^}]*--role-soft:`));
    }
  });
});

describe("UserCard", () => {
  it("shows the name, the email and the initials, and no role", () => {
    render(UserCard, { email: "ana@millennia21.id", fullName: "Ana Putri" });

    expect(screen.getByText("Ana Putri")).toBeInTheDocument();
    expect(screen.getByText("ana@millennia21.id")).toBeInTheDocument();
    expect(screen.getByText("AP")).toBeInTheDocument();
    expect(document.querySelector(".role-badge")).toBeNull();
  });

  it("shows the email alone when there is no full name", () => {
    render(UserCard, { email: "dummystaff@millennia21.id" });

    expect(screen.getAllByText("dummystaff@millennia21.id")).toHaveLength(1);
  });
});
