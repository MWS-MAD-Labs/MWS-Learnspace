<script lang="ts">
  import RevisionDialog from "#lib/components/review/RevisionDialog.svelte";
  import { ClassNarrativeText } from "#lib/constants/class-narrative.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";

  // Back to Draft: why an approved narrative goes back to its writers, opened from where Revise stands before it is approved.
  let { state }: { state: ClassNarrativeState } = $props();
</script>

<RevisionDialog
  id="narrative-return"
  title={ClassNarrativeText.BACK_TO_DRAFT}
  message={ClassNarrativeText.RETURN_MESSAGE}
  commentLabel={ClassNarrativeText.RETURN_REASON}
  closeLabel={ClassNarrativeText.CLOSE}
  confirmLabel={ClassNarrativeText.BACK_TO_DRAFT}
  open={state.returning}
  comment={state.returnReason}
  maxLength={LIMITS.NARRATIVE_RETURN_REASON_MAX}
  saving={state.working}
  canSubmit={state.canSubmitReturn}
  oncomment={(value) => (state.returnReason = value)}
  onsubmit={() => void state.returnToDraft()}
  onclose={() => state.closeReturn()}
/>
