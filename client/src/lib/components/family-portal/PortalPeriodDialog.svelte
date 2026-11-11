<script lang="ts">
  import { Button, Dialog, TextInput } from "#lib/components/ui/index.ts";
  import { ButtonLabel, FamilyPortalText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonType, ButtonVariant, InputType } from "#lib/constants/ui.ts";
  import type { GuardianPortalState } from "#lib/stores/guardian-portal.svelte.ts";

  let { state }: { state: GuardianPortalState } = $props();

  const form = $derived(state.form);
</script>

<Dialog id="portal-period-form" title={form?.id ? FamilyPortalText.EDIT_TITLE : FamilyPortalText.ADD_TITLE} open={form !== null} onclose={() => state.closeForm()}>
  {#if form}
    <form
      id="portal-period-fields"
      class="fields"
      onsubmit={(event) => {
        event.preventDefault();
        void state.save();
      }}
    >
      <TextInput
        id="portal-period-name"
        label={FamilyPortalText.NAME_LABEL}
        placeholder={FamilyPortalText.NAME_PLACEHOLDER}
        maxlength={LIMITS.GUARDIAN_PERIOD_NAME_MAX}
        showCount
        value={form.name}
        error={state.visibleErrors.name}
        oninput={(value) => state.setField("name", value)}
      />
      <div class="pair">
        <TextInput id="portal-period-opens" label={FamilyPortalText.OPENS_LABEL} type={InputType.DATE} value={form.opens} error={state.visibleErrors.opens} oninput={(value) => state.setField("opens", value)} />
        <TextInput id="portal-period-closes" label={FamilyPortalText.CLOSES_LABEL} type={InputType.DATE} min={form.opens || undefined} value={form.closes} error={state.visibleErrors.closes} oninput={(value) => state.setField("closes", value)} />
      </div>
      <TextInput id="portal-period-due" label={FamilyPortalText.DUE_LABEL} type={InputType.DATE} max={form.opens || undefined} value={form.due} error={state.visibleErrors.due} oninput={(value) => state.setField("due", value)} />
      <div class="pair">
        <TextInput id="portal-period-covers-from" label={FamilyPortalText.COVERS_FROM_LABEL} type={InputType.DATE} value={form.coversFrom} oninput={(value) => state.setField("coversFrom", value)} />
        <TextInput id="portal-period-covers-to" label={FamilyPortalText.COVERS_TO_LABEL} type={InputType.DATE} min={form.coversFrom || undefined} max={form.due || undefined} value={form.coversTo} error={state.visibleErrors.covers} oninput={(value) => state.setField("coversTo", value)} />
      </div>
      {#if state.refusal}
        <p class="refusal" role="alert">{state.refusal}</p>
      {/if}
    </form>
  {/if}
  {#snippet footer()}
    <Button label={ButtonLabel.CANCEL} variant={ButtonVariant.GHOST} onclick={() => state.closeForm()} />
    <Button label={FamilyPortalText.SAVE} type={ButtonType.SUBMIT} form="portal-period-fields" loading={state.formSaving} disabled={!state.canSave} />
  {/snippet}
</Dialog>

<style lang="scss">
  .fields {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .pair {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-3);

    @include mobile {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  .refusal {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
