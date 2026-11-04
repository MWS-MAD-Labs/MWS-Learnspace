import { Permission } from "#lib/constants/permissions.ts";
import { BadgeTone } from "#lib/constants/ui.ts";

export const displayRole = (role: string) =>
  role
    .trim()
    .toLowerCase()
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((word) => word[0]!.toUpperCase() + word.slice(1))
    .join(" ");

// How much a person can do in Learnspace, from the highest down. Role names are free text in Central,
// so the colour of a role badge follows what the permissions allow, never the name.
export enum RoleTier {
  ORGANIZATION = "organization",
  MANAGER = "manager",
  RECORDER = "recorder",
  READER = "reader",
  NONE = "none",
}

type TierRule = { tier: RoleTier; tone: BadgeTone; permissions: readonly Permission[] };

// Bordeaux for the whole organization, amber for who manages, green for who records, blue for who only reads.
export const ROLE_TIERS: readonly TierRule[] = [
  { tier: RoleTier.ORGANIZATION, tone: BadgeTone.PRIMARY, permissions: [Permission.SCOPE_ORGANIZATION] },
  { tier: RoleTier.MANAGER, tone: BadgeTone.WARNING, permissions: [Permission.ATTENDANCE_MANAGE, Permission.OBSERVATION_MANAGE, Permission.AUDIT_READ] },
  { tier: RoleTier.RECORDER, tone: BadgeTone.SUCCESS, permissions: [Permission.ATTENDANCE_RECORD, Permission.OBSERVATION_RECORD] },
  { tier: RoleTier.READER, tone: BadgeTone.INFO, permissions: [Permission.ATTENDANCE_READ, Permission.STUDENTS_READ_ALL, Permission.OBSERVATION_READ] },
];

const matching = (permissions: readonly string[]) => ROLE_TIERS.find((rule) => rule.permissions.some((permission) => permissions.includes(permission)));

export const roleTier = (permissions: readonly string[]): RoleTier => matching(permissions)?.tier ?? RoleTier.NONE;

export const roleTone = (permissions: readonly string[]): BadgeTone => matching(permissions)?.tone ?? BadgeTone.NEUTRAL;

export const displayName = (user: { full_name: string | null; email: string }) => user.full_name ?? user.email.split("@")[0]!;
