<script lang="ts">
  import RevisionDialog from "#lib/components/review/RevisionDialog.svelte";
  import { IepReportFormText } from "#lib/constants/copy.ts";
  import type { IepReportState } from "#lib/stores/iep-report.svelte.ts";

  // The reason an IEP report is sent back, in the dialog every reviewed report uses.
  let { state }: { state: IepReportState } = $props();
</script>

<RevisionDialog
  id="iep-report-revision"
  title={IepReportFormText.REVISION_TITLE}
  commentLabel={IepReportFormText.COMMENT_LABEL}
  closeLabel={IepReportFormText.CLOSE}
  confirmLabel={IepReportFormText.REVISION_CONFIRM}
  open={state.asking}
  comment={state.comment}
  maxLength={state.maxComment}
  error={state.commentError}
  refusal={state.refusal}
  saving={state.saving}
  canSubmit={state.canRequestRevision}
  oncomment={(value) => state.setComment(value)}
  onsubmit={() => state.requestRevision()}
  onclose={() => state.closeRevision()}
/>
