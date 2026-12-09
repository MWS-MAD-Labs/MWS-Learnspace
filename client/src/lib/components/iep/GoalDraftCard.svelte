<script lang="ts">
  import { Trash2 } from "@lucide/svelte";
  import { IconButton, Select, Textarea } from "#lib/components/ui/index.ts";
  import { IepFormText, IepGoalPageText } from "#lib/constants/copy.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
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
    onbaseline: (change: Partial<Pick<GoalDraft["form"], "baseline_score" | "baseline_response">>) => void;
  };

  let { draft, number, from, errors, removable, onpoints, onremove, onbaseline }: Props = $props();

  const SCORE_OPTIONS = [{ value: "", label: IepFormText.BASELINE_NONE }, ...[1, 2, 3, 4, 5].map((score) => ({ value: String(score), label: String(score) }))];
  const maxResponse = LIMITS.IEP_BASELINE_RESPONSE_MAX;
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
  <div class="baseline">
    <Select id="goal-{draft.key}-baseline-score" label={IepFormText.BASELINE_SCORE_LABEL} options={SCORE_OPTIONS} value={draft.form.baseline_score === null ? "" : String(draft.form.baseline_score)} onchange={(value) => onbaseline({ baseline_score: value === "" ? null : Number(value) })} />
    <Textarea id="goal-{draft.key}-baseline-response" label={IepFormText.BASELINE_RESPONSE_LABEL} maxlength={maxResponse} value={draft.form.baseline_response} oninput={(value) => onbaseline({ baseline_response: value })} />
  </div>
</section>

<style lang="scss">
  .baseline {
    display: grid;
    grid-template-columns: minmax(8rem, 12rem) 1fr;
    gap: var(--space-4);
    align-items: start;

    @media (max-width: 40rem) {
      grid-template-columns: 1fr;
    }
  }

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
