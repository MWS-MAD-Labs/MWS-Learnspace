<script lang="ts">
  import { Button, Checkbox, Dialog, Select, Textarea } from "#lib/components/ui/index.ts";
  import { ButtonLabel, IepPlanBoardText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { IepPlanBoardState } from "#lib/stores/iep-plan-board.svelte.ts";
  import { NOTE_FIELD_OPTIONS } from "#lib/utils/iep-plan-board.ts";

  // What a coordinator asks to revise when sending a plan back: for each goal chosen, the part to change and what to change.
  let { board }: { board: IepPlanBoardState } = $props();
  const row = $derived(board.revising);
</script>

<Dialog id="iep-revision" title={IepPlanBoardText.REVISION_TITLE} open={row !== null} onclose={() => board.closeRevision()}>
  {#if row}
    <p class="hint">{row.student.full_name}. {IepPlanBoardText.REVISION_HINT}</p>
    {#if row.week_goals.length === 0}
      <p class="hint">{IepPlanBoardText.REVISION_NO_GOALS}</p>
    {/if}
    {#each row.week_goals as goal, index (goal.id)}
      {@const item = board.revision[goal.id]}
      {#if item}
        <div class="goal">
          <Checkbox id="revise-{goal.id}" label="{index + 1}. {goal.goal_text}" checked={item.selected} onchange={(checked) => board.setRevision(goal.id, { selected: checked })} />
          {#if item.selected}
            <Select id="revise-part-{goal.id}" label={IepPlanBoardText.REVISION_PART} options={NOTE_FIELD_OPTIONS} value={item.field} onchange={(field) => board.setRevision(goal.id, { field })} />
            <Textarea id="revise-note-{goal.id}" label={IepPlanBoardText.REVISION_NOTE} maxlength={LIMITS.IEP_NOTE_MAX} value={item.text} oninput={(text) => board.setRevision(goal.id, { text })} />
          {/if}
        </div>
      {/if}
    {/each}
    {#if board.refusal}<p class="refusal" role="alert">{board.refusal}</p>{/if}
  {/if}
  {#snippet footer()}
    <Button label={ButtonLabel.CANCEL} variant={ButtonVariant.GHOST} onclick={() => board.closeRevision()} />
    <Button label={IepPlanBoardText.SEND_BACK} loading={board.acting !== null} disabled={!board.canSendBack} onclick={() => void board.sendBack()} />
  {/snippet}
</Dialog>

<style lang="scss">
  .hint {
    margin: 0 0 var(--space-3);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .goal {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin-bottom: var(--space-3);
    padding: var(--space-3);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
  }

  .refusal {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
