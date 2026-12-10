import type { NavLabel, NavSectionLabel } from "#lib/constants/copy.ts";
import { NAV_SECTIONS, type NavItem, type NavSection } from "#lib/constants/navigation.ts";
import { Route } from "#lib/constants/routes.ts";

const mayOpen = (granted: readonly string[], needed: NavItem["permission"]) =>
  typeof needed === "string" ? granted.includes(needed) : needed.some((permission) => granted.includes(permission));

// Drops items the user may not open, then sections left empty.
export function visibleNavSections(permissions: readonly string[], sections: readonly NavSection[] = NAV_SECTIONS) {
  return sections
    .map((section) => ({ ...section, items: section.items.filter((item) => mayOpen(permissions, item.permission)) }))
    .filter((section) => section.items.length > 0);
}

// Home is active only on itself; other items also cover their sub pages.
export function isActivePath(current: string, href: string) {
  if (href === Route.HOME) return current === Route.HOME;
  return current === href || current.startsWith(`${href}/`);
}

export type Breadcrumb = { section: NavSectionLabel | null; page: NavLabel };

// Where the person is, for the header: the menu group and the menu item that cover the page. The longest match wins.
export function breadcrumbFor(current: string, sections: readonly NavSection[] = NAV_SECTIONS): Breadcrumb | null {
  const matches = sections.flatMap((section) => section.items.filter((item) => isActivePath(current, item.href)).map((item) => ({ section, item })));
  const best = matches.sort((left, right) => right.item.href.length - left.item.href.length)[0];
  return best ? { section: best.section.label ?? null, page: best.item.label } : null;
}

// "SUPER_ADMIN" -> "Super Admin", the role from the Hub as words.
export function roleLabel(role: string): string {
  return role
    .toLowerCase()
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((word) => word[0]!.toUpperCase() + word.slice(1))
    .join(" ");
}

const INITIALS_LENGTH = 2;

// "ana.putri@x" -> "AP", "dummystaff@x" -> "DU".
export function initials(email: string) {
  const parts = (email.split("@")[0] ?? "").split(/[._\s-]+/).filter(Boolean);
  const letters = parts.length > 1 ? parts.map((part) => part[0]).join("") : (parts[0] ?? "");
  return letters.slice(0, INITIALS_LENGTH).toUpperCase();
}
