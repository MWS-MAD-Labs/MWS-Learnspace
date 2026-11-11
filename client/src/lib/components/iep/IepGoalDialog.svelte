<script lang="ts">
  import { Button, Dialog, PointsInput, TextInput } from "#lib/components/ui/index.ts";
  import { ButtonLabel, IepFormText } from "#lib/constants/copy.ts";
  import { ButtonType, ButtonVariant, InputType } from "#lib/constants/ui.ts";
  import type { IepDesignState } from "#lib/stores/iep-design.svelte.ts";

  let { state }: { state: IepDesignState } = $props();

  const form = $derived(state.form);
  const errors = $derived(state.visibleErrors);
  const supports = $derived(state.design?.supports ?? []);
</script>

<Dialog id="iep-goal" title={state.revising ? IepFormText.VERSION_TITLE : IepFormText.ADD_TITLE} open={form !== null} onclose={() => state.closeForm()} wide>
  {#if form}
    <form
      id="iep-goal-fields"
      class="fields"
      onsubmit={(event) => {
        event.preventDefault();
        state.saveGoal();
      }}
    >
      <PointsInput id="iep-goal-points" label={IepFormText.GOAL_LABEL} points={form.goal_points} error={errors.goal_points} onchange={(points) => state.setPoints("goal_points", points)} />
      <PointsInput id="iep-strategy-points" label={IepFormText.STRATEGY_LABEL} points={form.strategy_points} error={errors.strategy_points} onchange={(points) => state.setPoints("strategy_points", points)} />
      <PointsInput id="iep-criteria-points" label={IepFormText.CRITERIA_LABEL} points={form.criteria_points} error={errors.criteria_points} onchange={(points) => state.setPoints("criteria_points", points)} />
      <div class="dates">
        <TextInput id="iep-goal-from" label={IepFormText.FROM_LABEL} type={InputType.DATE} value={form.effective_from} error={errors.effective_from} oninput={(value) => state.setField("effective_from", value)} />
        <TextInput id="iep-goal-to" label={IepFormText.TO_LABEL} type={InputType.DATE} value={form.effective_to} error={errors.effective_to} oninput={(value) => state.setField("effective_to", value)} />
      </div>
      <p class="owner">
        <span class="owner-label">{IepFormText.OWNERS_LEGEND}</span>
        {#if supports.length > 0}
          {supports.map((person) => person.name).join(", ")}
        {:else}
          <span class="hint">{IepFormText.NO_SUPPORTS}</span>
        {/if}
      </p>
      {#if state.refusal}
        <p class="refusal" role="alert">{state.refusal}</p>
      {/if}
    </form>
  {/if}
  {#snippet footer()}
    <Button label={ButtonLabel.CANCEL} variant={ButtonVariant.GHOST} onclick={() => state.closeForm()} />
    <Button label={state.revising ? IepFormText.SAVE_VERSION : IepFormText.SAVE} type={ButtonType.SUBMIT} form="iep-goal-fields" loading={state.saving} disabled={!state.canSave} />
  {/snippet}
</Dialog>

<style lang="scss">
  .fields {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .dates {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-3);

    @include mobile {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  .owner {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin: 0;
    font-size: var(--text-sm);
  }

  .owner-label {
    color: var(--color-text-muted);
  }

  .hint {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .refusal {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
