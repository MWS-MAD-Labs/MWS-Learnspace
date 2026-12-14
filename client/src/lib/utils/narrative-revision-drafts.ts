import type { NarrativeKind } from "#lib/constants/class-narrative.ts";
import { revisionDraftsSchema, type RevisionDrafts } from "#lib/validation/class-narrative.ts";

// Saved revision points live in localStorage until they are sent, so a reload keeps them. One entry per narrative.
const keyOf = (classId: string, kind: NarrativeKind, period: string) => `narrative-revision:${classId}:${kind}:${period}`;
const storage = () => (typeof localStorage === "undefined" ? null : localStorage);

// `dropped`: points were kept for another version of the narrative, one that changed since, so they are cleared and the editor is told.
export function readRevisionDrafts(classId: string, kind: NarrativeKind, period: string, version: number): { items: RevisionDrafts["items"]; dropped: boolean } {
  const store = storage();
  const raw = store?.getItem(keyOf(classId, kind, period));
  if (!store || !raw) return { items: [], dropped: false };
  let dropped = false;
  try {
    const parsed = revisionDraftsSchema.safeParse(JSON.parse(raw));
    if (parsed.success && parsed.data.version === version) return { items: parsed.data.items, dropped: false };
    dropped = parsed.success && parsed.data.items.length > 0;
  } catch {
    // Unreadable data is dropped below, without a word.
  }
  store.removeItem(keyOf(classId, kind, period));
  return { items: [], dropped };
}

export function writeRevisionDrafts(classId: string, kind: NarrativeKind, period: string, version: number, items: RevisionDrafts["items"]) {
  const store = storage();
  if (!store) return;
  if (items.length === 0) store.removeItem(keyOf(classId, kind, period));
  else store.setItem(keyOf(classId, kind, period), JSON.stringify({ version, items }));
}
