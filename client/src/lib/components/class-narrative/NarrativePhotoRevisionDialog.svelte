<script lang="ts">
  import RevisionDialog from "#lib/components/review/RevisionDialog.svelte";
  import { ClassNarrativeText } from "#lib/constants/class-narrative.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";

  // Revise Photo: a point about the photos of one student, kept with the other points of the revision and sent from the Narrative view.
  let { state }: { state: ClassNarrativeState } = $props();
</script>

<RevisionDialog
  id="narrative-photo-revision"
  title={ClassNarrativeText.REVISE_PHOTO}
  message={ClassNarrativeText.REVISE_PHOTO_MESSAGE}
  commentLabel={ClassNarrativeText.REVISE_PHOTO_COMMENT}
  closeLabel={ClassNarrativeText.CLOSE}
  confirmLabel={ClassNarrativeText.ADD_POINT}
  open={state.askingPhoto}
  comment={state.comment}
  maxLength={state.maxComment}
  saving={state.working}
  canSubmit={state.canRequestRevision}
  oncomment={(value) => state.setComment(value)}
  onsubmit={() => state.saveRevisionDraft()}
  onclose={() => state.closeRevision()}
/>
