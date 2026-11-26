<script lang="ts">
  import RevisionMark from "#lib/components/iep/RevisionMark.svelte";
  import type { IepRevisionTarget } from "#lib/constants/iep.ts";
  import type { IepEvidenceWeekState } from "#lib/stores/iep-evidence.svelte.ts";
  import type { IepRevisionDraftState } from "#lib/stores/iep-revision-draft.svelte.ts";
  import { provideRevision } from "#lib/utils/iep-revision-context.ts";

  // A field of the week with what a revision says about it, given the state a page would give: the flags of a review, or the week to put right.
  let { draft = null, ws = null, field, refId = null, label }: { draft?: IepRevisionDraftState | null; ws?: IepEvidenceWeekState | null; field: IepRevisionTarget; refId?: string | null; label: string } = $props();

  provideRevision({
    get draft() {
      return draft;
    },
    get ws() {
      return ws;
    },
  });
</script>

<RevisionMark target={field} {refId} {label} />
