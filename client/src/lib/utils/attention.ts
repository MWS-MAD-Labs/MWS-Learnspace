import type { AttentionKey } from "#lib/constants/attention.ts";
import type { NavItem } from "#lib/constants/navigation.ts";

// A number is shown as a number, true as a red dot.
export type Attention = number | boolean;

export type AttentionSource = {
  // Who has this to wait for; the rest never ask for it.
  permissions: readonly string[];
  // How many wait for the person, or only whether something does; null when it could not be told.
  load: () => Promise<Attention | null>;
};

export type AttentionFlags = Partial<Record<AttentionKey, Attention>>;

// The sources a person has: those for which they hold one of the permissions.
export const sourcesFor = (permissions: readonly string[], sources: Partial<Record<AttentionKey, AttentionSource>>): AttentionKey[] =>
  (Object.keys(sources) as AttentionKey[]).filter((key) => sources[key]!.permissions.some((permission) => permissions.includes(permission)));

const keysOf = (item: Pick<NavItem, "attention">): readonly AttentionKey[] => (item.attention === undefined ? [] : typeof item.attention === "string" ? [item.attention] : item.attention);

// How many wait behind a menu item, of all its sources.
export const waitingCount = (item: Pick<NavItem, "attention">, flags: AttentionFlags): number =>
  keysOf(item).reduce((total, key) => total + (typeof flags[key] === "number" ? flags[key] : 0), 0);

// The dot is for what waits without a number, so never next to one.
export const showsDot = (item: Pick<NavItem, "attention">, flags: AttentionFlags): boolean => waitingCount(item, flags) === 0 && keysOf(item).some((key) => flags[key] === true);

const COUNT_SHOWN_MAX = 99;
export const countLabel = (count: number) => (count > COUNT_SHOWN_MAX ? `${COUNT_SHOWN_MAX}+` : String(count));

// An SE teacher sees what was sent back to them as a number; with none, a dot for the weeks still to write.
export const workAttention = (work: { revisions: number; attention: boolean }): Attention => (work.revisions > 0 ? work.revisions : work.attention);
