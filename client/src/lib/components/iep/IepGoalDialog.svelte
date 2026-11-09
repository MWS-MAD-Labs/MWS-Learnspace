<script lang="ts">
  import { Button, Dialog, MultiSelect, Textarea, TextInput } from "#lib/components/ui/index.ts";
  import { ButtonLabel, IepFormText, IepText } from "#lib/constants/copy.ts";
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
      <Textarea id="iep-goal-text" label={IepFormText.GOAL_LABEL} maxlength={state.maxText} rows={3} value={form.goal_text} error={errors.goal_text} oninput={(value) => state.setField("goal_text", value)} />
      <Textarea
        id="iep-goal-strategy"
        label={IepFormText.STRATEGY_LABEL}
        maxlength={state.maxText}
        rows={3}
        value={form.strategy_support}
        error={errors.strategy_support}
        oninput={(value) => state.setField("strategy_support", value)}
      />
      <Textarea
        id="iep-goal-criteria"
        label={IepFormText.CRITERIA_LABEL}
        maxlength={state.maxText}
        rows={3}
        value={form.success_criteria}
        error={errors.success_criteria}
        oninput={(value) => state.setField("success_criteria", value)}
      />
      <div class="dates">
        <TextInput id="iep-goal-from" label={IepFormText.FROM_LABEL} type={InputType.DATE} value={form.effective_from} error={errors.effective_from} oninput={(value) => state.setField("effective_from", value)} />
        <TextInput id="iep-goal-to" label={IepFormText.TO_LABEL} type={InputType.DATE} value={form.effective_to} error={errors.effective_to} oninput={(value) => state.setField("effective_to", value)} />
      </div>
      {#if supports.length > 0}
        <MultiSelect
          id="iep-goal-owners"
          label={IepFormText.OWNERS_LEGEND}
          placeholder={IepFormText.OWNERS_PLACEHOLDER}
          manyLabel={IepText.OWNERS_MANY}
          max={state.maxOwners}
          options={supports.map((person) => ({ value: person.person_id, label: person.name }))}
          values={form.owner_person_ids}
          onchange={(values) => state.setOwners(values)}
        />
      {:else}
        <p class="hint">{IepFormText.NO_SUPPORTS}</p>
      {/if}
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
