<script lang="ts">
  import { Button, Checkbox, Dialog, TextInput } from "#lib/components/ui/index.ts";
  import { ButtonLabel, IepPlanText } from "#lib/constants/copy.ts";
  import { ButtonType, ButtonVariant, InputType } from "#lib/constants/ui.ts";
  import type { IepDesignState } from "#lib/stores/iep-design.svelte.ts";
  import { planFormWeek } from "#lib/utils/iep.ts";

  let { state }: { state: IepDesignState } = $props();
  const form = $derived(state.planForm);
  const week = $derived(form ? planFormWeek(form) : null);
</script>

<Dialog id="iep-plan" title={IepPlanText.CREATE} open={form !== null} onclose={() => state.closeCreatePlan()}>
  {#if form}
    <form
      id="iep-plan-fields"
      class="fields"
      onsubmit={(event) => {
        event.preventDefault();
        void state.saveCreatePlan();
      }}
    >
      <p class="message">{IepPlanText.CREATE_MESSAGE}</p>
      <TextInput id="iep-plan-start" label={IepPlanText.PERIOD_START} type={InputType.DATE} value={form.period_start} error={state.planErrors.period_start} oninput={(value) => state.setPlanField("period_start", value)} />
      {#if week}
        <p class="week">{week}</p>
      {/if}
      {#if state.planForm?.copy_goals}
        <Checkbox id="iep-plan-copy" label={IepPlanText.COPY_LABEL} checked={form.copy_goals} onchange={(checked) => state.setPlanField("copy_goals", checked)} />
      {/if}
      {#if state.refusal}
        <p class="refusal" role="alert">{state.refusal}</p>
      {/if}
    </form>
  {/if}
  {#snippet footer()}
    <Button label={ButtonLabel.CANCEL} variant={ButtonVariant.GHOST} onclick={() => state.closeCreatePlan()} />
    <Button label={IepPlanText.SAVE} type={ButtonType.SUBMIT} form="iep-plan-fields" loading={state.saving} disabled={!state.canCreatePlan} />
  {/snippet}
</Dialog>

<style lang="scss">
  .fields {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .message {
    margin: 0;
    color: var(--color-text-muted);
  }

  .week {
    margin: 0;
    font-weight: 600;
  }

  .refusal {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
