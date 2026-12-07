<script lang="ts">
  import { Button, Dialog, Select, Textarea } from "#lib/components/ui/index.ts";
  import ClampedText from "./ClampedText.svelte";
  import { ButtonLabel, IepPlanBoardText } from "#lib/constants/copy.ts";
  import type { IepNoteField } from "#lib/constants/iep.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { IepPlanBoardState } from "#lib/stores/iep-plan-board.svelte.ts";
  import { NO_CHANGE, REVISION_PART_OPTIONS } from "#lib/utils/iep-plan-board.ts";

  // What a coordinator asks to revise when sending a plan back: each goal with its strategy, the part to change, and what to change.
  let { board }: { board: IepPlanBoardState } = $props();
  const group = $derived(board.revising);
</script>

<Dialog id="iep-revision" title={IepPlanBoardText.REVISION_TITLE} wide open={group !== null} onclose={() => board.closeRevision()}>
  {#if group}
    <p class="hint">{group.title} ({group.rows.length}). {IepPlanBoardText.REVISION_HINT}</p>
    {#if group.goals.length === 0}<p class="hint">{IepPlanBoardText.REVISION_NO_GOALS}</p>{/if}
    {#each group.goals as goal, index (goal.id)}
      {@const item = board.revision[goal.id]}
      {#if item}
        <article class="goal" aria-label="{IepPlanBoardText.GOAL_NUMBER} {index + 1}">
          <h3>{IepPlanBoardText.GOAL_NUMBER} {index + 1}</h3>
          <p class="text"><ClampedText text={goal.goal_text} /></p>
          <h4>{IepPlanBoardText.STRATEGY_TITLE}</h4>
          <p class="text"><ClampedText text={goal.strategy_support} /></p>
          <Select
            id="revise-part-{goal.id}"
            label={IepPlanBoardText.REVISION_PART}
            options={REVISION_PART_OPTIONS}
            value={item.field ?? NO_CHANGE}
            onchange={(value) => board.setRevision(goal.id, { field: value === NO_CHANGE ? null : (value as IepNoteField) })}
          />
          {#if item.field !== null}
            <Textarea id="revise-note-{goal.id}" label={IepPlanBoardText.REVISION_NOTE} maxlength={LIMITS.IEP_NOTE_MAX} value={item.text} oninput={(text) => board.setRevision(goal.id, { text })} />
          {/if}
        </article>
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
    gap: var(--space-2);
    margin-bottom: var(--space-4);
    padding: var(--space-4);
    border-left: 3px solid var(--color-border-strong, var(--color-border-subtle));
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);

    h3,
    h4 {
      margin: 0;
      font-size: var(--text-sm);
    }

    h4 {
      color: var(--color-text-muted);
    }

    .text {
      margin: 0;
      font-size: var(--text-sm);
      line-height: 1.5;
      white-space: pre-line;
    }
  }

  .refusal {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
