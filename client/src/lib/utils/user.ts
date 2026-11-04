import { BadgeTone } from "#lib/constants/ui.ts";

export const displayRole = (role: string) =>
  role
    .trim()
    .toLowerCase()
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((word) => word[0]!.toUpperCase() + word.slice(1))
    .join(" ");

export function roleTone(role: string): BadgeTone {
  const normalized = role.toUpperCase();
  if (normalized.includes("SUPER") || normalized.includes("ADMIN")) return BadgeTone.PRIMARY;
  if (normalized.includes("PRINCIPAL") || normalized.includes("HEAD")) return BadgeTone.INFO;
  if (normalized.includes("TEACHER")) return BadgeTone.SUCCESS;
  if (normalized.includes("COORDINATOR")) return BadgeTone.WARNING;
  return BadgeTone.NEUTRAL;
}

export const displayName = (user: { full_name: string | null; email: string }) => user.full_name ?? user.email.split("@")[0]!;
