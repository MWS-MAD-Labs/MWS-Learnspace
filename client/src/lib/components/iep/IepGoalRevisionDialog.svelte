<script lang="ts">
  import { Button, Dialog, Textarea } from "#lib/components/ui/index.ts";
  import { IepFormText, IepGoalListText } from "#lib/constants/copy.ts";
  import { ButtonType, ButtonVariant } from "#lib/constants/ui.ts";
  import type { IepDesignState } from "#lib/stores/iep-design.svelte.ts";

  // The coordinator sends a goal back to the teacher with the reason.
  let { state }: { state: IepDesignState } = $props();

  const goal = $derived(state.revising);
</script>

<Dialog id="iep-revision" title={IepGoalListText.REVISION_TITLE} open={goal !== null} onclose={() => state.closeRevision()}>
  {#if goal}
    <form
      id="iep-revision-fields"
      class="fields"
      onsubmit={(event) => {
        event.preventDefault();
        state.confirmRevision();
      }}
    >
      <p class="summary">{goal.current.goal_points[0]}</p>
      <Textarea id="iep-revision-reason" label={IepFormText.REASON_LABEL} maxlength={state.maxReason} value={state.reason} error={state.reasonError} oninput={(value) => state.setReason(value)} />
      {#if state.refusal}
        <p class="refusal" role="alert">{state.refusal}</p>
      {/if}
    </form>
  {/if}
  {#snippet footer()}
    <Button label={IepFormText.KEEP} variant={ButtonVariant.GHOST} onclick={() => state.closeRevision()} />
    <Button label={IepGoalListText.REVISION_CONFIRM} type={ButtonType.SUBMIT} form="iep-revision-fields" loading={state.saving} disabled={!state.canReopen} />
  {/snippet}
</Dialog>

<style lang="scss">
  .fields {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .summary {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    overflow-wrap: anywhere;
  }

  .refusal {
    margin: var(--space-1) 0 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
