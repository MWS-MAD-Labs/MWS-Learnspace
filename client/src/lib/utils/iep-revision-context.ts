import { getContext, setContext } from "svelte";
import type { IepEvidenceWeekState } from "#lib/stores/iep-evidence.svelte.ts";
import type { IepRevisionDraftState } from "#lib/stores/iep-revision-draft.svelte.ts";

// The week as it is looked at for a revision: the coordinator's flags while the week is a review, and the week the teacher puts right. The fields of
// the week read it, so each can show its own flag or its own point of the revision without being handed either.
export type RevisionContext = { readonly draft: IepRevisionDraftState | null; readonly ws: IepEvidenceWeekState | null };

const KEY = Symbol("iep-revision");
export const provideRevision = (context: RevisionContext) => setContext(KEY, context);
export const useRevision = () => getContext<RevisionContext | undefined>(KEY);
