<script lang="ts">
  import RevisionDialog from "#lib/components/review/RevisionDialog.svelte";
  import { Button } from "#lib/components/ui/index.ts";
  import { ButtonLabel, IepWeekSendText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonSize, ButtonVariant } from "#lib/constants/ui.ts";
  import type { IepWeekDecisionState } from "#lib/stores/iep-week-decision.svelte.ts";
  import type { Evidence } from "#lib/validation/iep-evidence.ts";

  // Request Revision and Approve of a week in review, for whoever reviews it; the page draws it only for them.
  let { decision, evidence }: { decision: IepWeekDecisionState; evidence: Evidence } = $props();
</script>

<div class="decision">
  <Button label={IepWeekSendText.REQUEST_REVISION} variant={ButtonVariant.OUTLINE} size={ButtonSize.COMPACT} disabled={decision.deciding} onclick={() => decision.openRevise()} />
  <Button label={IepWeekSendText.APPROVE} size={ButtonSize.COMPACT} loading={decision.deciding} onclick={() => void decision.approve(evidence)} />
</div>

<RevisionDialog
  id="iep-week-decision"
  title={IepWeekSendText.REVISE_TITLE}
  commentLabel={IepWeekSendText.REVISE_NOTE}
  closeLabel={ButtonLabel.CANCEL}
  confirmLabel={IepWeekSendText.REVISE_SEND}
  open={decision.asking}
  comment={decision.note}
  maxLength={LIMITS.IEP_REASON_MAX}
  refusal={decision.refusal}
  saving={decision.deciding}
  canSubmit={decision.canSendBack}
  oncomment={(value) => (decision.note = value)}
  onsubmit={() => void decision.sendBack(evidence)}
  onclose={() => decision.closeRevise()}
/>

<style lang="scss">
  .decision {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: var(--space-2);
  }
</style>
