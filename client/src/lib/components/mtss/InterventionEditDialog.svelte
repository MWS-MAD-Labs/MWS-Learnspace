<script lang="ts">
  import StrategyTable from "./StrategyTable.svelte";
  import { Button, Dialog, InlineLoader, RadioGroup, TextInput } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ButtonLabel, InterventionActionText, InterventionStepText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonType, ButtonVariant, InputType } from "#lib/constants/ui.ts";
  import type { MtssInterventionEditState } from "#lib/stores/mtss-intervention-edit.svelte.ts";
  import { CRITERION_LABEL, FREQUENCY_LABEL } from "#lib/utils/mtss-intervention.ts";

  let { edit }: { edit: MtssInterventionEditState } = $props();

  const form = $derived(edit.form);
  const intervention = $derived(edit.intervention);
  const errors = $derived(edit.visibleErrors);
  const criteria = $derived((edit.goal?.criteria ?? []).map((criterion) => ({ value: criterion, label: CRITERION_LABEL[criterion] })));
  const frequencies = $derived((edit.rule?.frequencies ?? []).map((frequency) => ({ value: frequency, label: FREQUENCY_LABEL[frequency] })));
</script>

<Dialog id="intervention-edit" title={InterventionActionText.EDIT_TITLE} open={form !== null} onclose={() => edit.close()} wide>
  {#if form && intervention}
    {#if edit.status === LoadStatus.LOADING}
      <InlineLoader label={InterventionActionText.EDIT_LOADING} />
    {:else if edit.status !== LoadStatus.OK}
      <p class="refusal" role="alert">{InterventionActionText.FAILED}</p>
    {:else}
      <form
        id="intervention-edit-fields"
        class="fields"
        onsubmit={(event) => {
          event.preventDefault();
          void edit.save();
        }}
      >
        {#if edit.canEditTarget}
          <TextInput
            id="intervention-edit-target"
            label="{InterventionActionText.EDIT_TARGET} ({intervention.goal.unit})"
            type={InputType.NUMBER}
            min={0}
            max={LIMITS.MTSS_VALUE_MAX}
            value={form.target}
            required={edit.rule?.needsMeasure}
            error={errors.target}
            oninput={(value) => edit.setTarget(value)}
          />
        {/if}
        <RadioGroup id="intervention-edit-criterion" legend={InterventionStepText.CRITERION} stacked required options={criteria} value={form.criterion} onchange={(criterion) => edit.setCriterion(criterion)} />
        <RadioGroup id="intervention-edit-frequency" legend={InterventionStepText.FREQUENCY} stacked required options={frequencies} value={form.frequency} onchange={(frequency) => edit.setFrequency(frequency)} />
        <div class="strategies">
          <h3 class:required={(edit.rule?.minStrategies ?? 0) > 0}>{InterventionStepText.STRATEGY}</h3>
          {#if edit.strategies.length === 0}
            <p class="muted">{InterventionStepText.STRATEGY_NONE}</p>
          {:else}
            <StrategyTable id="intervention-edit-strategy" strategies={edit.strategies} selected={form.strategy_ids} ontoggle={(id) => edit.toggleStrategy(id)} />
            <p class="muted">{(edit.rule?.minStrategies ?? 0) > 0 ? InterventionStepText.STRATEGY_NOTE_MIN : InterventionStepText.STRATEGY_NOTE_ANY}</p>
          {/if}
        </div>
        {#if edit.refusal}
          <p class="refusal" role="alert">{edit.refusal}</p>
        {/if}
      </form>
    {/if}
  {/if}
  {#snippet footer()}
    <Button label={ButtonLabel.CANCEL} variant={ButtonVariant.GHOST} onclick={() => edit.close()} />
    <Button label={InterventionActionText.EDIT_SAVE} type={ButtonType.SUBMIT} form="intervention-edit-fields" loading={edit.saving} disabled={!edit.canSave} />
  {/snippet}
</Dialog>

<style lang="scss">
  .fields {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .strategies {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  h3 {
    margin: 0;
    font-size: var(--text-md);

    &.required::after {
      color: var(--color-danger);
      content: " *";
    }
  }

  .muted {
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
