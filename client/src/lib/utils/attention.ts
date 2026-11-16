import type { AttentionKey } from "#lib/constants/attention.ts";
import type { NavItem } from "#lib/constants/navigation.ts";

export type AttentionSource = {
  // Who has this to wait for; the rest never ask for it.
  permissions: readonly string[];
  // True when something waits, false when nothing does, null when it could not be told.
  load: () => Promise<boolean | null>;
};

export type AttentionFlags = Partial<Record<AttentionKey, boolean>>;

// The sources a person has: those for which they hold one of the permissions.
export const sourcesFor = (permissions: readonly string[], sources: Partial<Record<AttentionKey, AttentionSource>>): AttentionKey[] =>
  (Object.keys(sources) as AttentionKey[]).filter((key) => sources[key]!.permissions.some((permission) => permissions.includes(permission)));

// A menu item shows the dot when its source says something waits.
export const showsDot = (item: Pick<NavItem, "attention">, flags: AttentionFlags): boolean => {
  const keys: readonly AttentionKey[] = item.attention === undefined ? [] : typeof item.attention === "string" ? [item.attention] : item.attention;
  return keys.some((key) => flags[key] === true);
};
