<script lang="ts">
  import { Trash2 } from "@lucide/svelte";
  import { IconButton } from "#lib/components/ui/index.ts";
  import { IepFormText, IepGoalPageText } from "#lib/constants/copy.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import type { GoalDraft } from "#lib/stores/iep-goal-drafts.svelte.ts";
  import type { GoalFormErrors } from "#lib/utils/iep.ts";
  import LongPointsInput from "./LongPointsInput.svelte";

  // One goal being written: its heading with where it comes from, the icon that takes it away, and its two texts.
  type Props = {
    draft: GoalDraft;
    number: number;
    // The number of the short term goal the card comes from ("1.1"), when it does.
    from: string | null;
    errors: GoalFormErrors;
    // A new version is the only card there is: it is not taken away.
    removable: boolean;
    onpoints: (field: "goal_points" | "strategy_points", points: string[]) => void;
    onremove: () => void;
  };

  let { draft, number, from, errors, removable, onpoints, onremove }: Props = $props();
</script>

<section class="card" aria-labelledby="goal-card-{draft.key}">
  <header class="head">
    <h2 id="goal-card-{draft.key}">{IepGoalPageText.GOAL} {number}{#if from}<span class="from">{IepGoalPageText.FROM} {from}</span>{/if}</h2>
    {#if removable}
      <IconButton label="{IepGoalPageText.REMOVE_GOAL} {number}" icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={onremove} />
    {/if}
  </header>
  <LongPointsInput id="goal-{draft.key}-goal" label={IepFormText.GOAL_LABEL} points={draft.form.goal_points} error={errors.goal_points} onchange={(points) => onpoints("goal_points", points)} />
  <LongPointsInput id="goal-{draft.key}-strategy" label={IepFormText.STRATEGY_LABEL} points={draft.form.strategy_points} error={errors.strategy_points} onchange={(points) => onpoints("strategy_points", points)} />
</section>

<style lang="scss">
  .card {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  h2 {
    display: flex;
    align-items: baseline;
    gap: var(--space-3);
    margin: 0;
    font-size: var(--text-md);
    font-weight: 600;
  }

  .from {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    font-weight: 400;
  }
</style>
