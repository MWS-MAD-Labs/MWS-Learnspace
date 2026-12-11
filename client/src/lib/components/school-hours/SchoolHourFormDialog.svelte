<script lang="ts">
  import { Button, CheckboxGroup, Dialog, Select, TextInput } from "#lib/components/ui/index.ts";
  import { ButtonLabel, SchoolHourText } from "#lib/constants/copy.ts";
  import { ButtonType, ButtonVariant, InputType } from "#lib/constants/ui.ts";
  import type { SchoolHourAdminState } from "#lib/stores/school-hour-admin.svelte.ts";
  import { WEEKDAY_OPTIONS } from "#lib/utils/school-hour.ts";

  let { admin }: { admin: SchoolHourAdminState } = $props();

  const form = $derived(admin.form);
</script>

<Dialog id="school-hour-form" title={form?.id ? SchoolHourText.EDIT_TITLE : SchoolHourText.ADD_TITLE} open={form !== null} onclose={() => admin.closeForm()}>
  {#if form}
    <form
      id="school-hour-form-fields"
      class="fields"
      onsubmit={(event) => {
        event.preventDefault();
        admin.save();
      }}
    >
      <Select
        id="school-hour-unit"
        label={SchoolHourText.UNIT_LABEL}
        placeholder={SchoolHourText.PICK_UNIT}
        options={admin.units}
        value={form.unitId || undefined}
        error={admin.visibleErrors.unit}
        onchange={(value) => admin.setUnit(value)}
      />
      {#if admin.units.length === 0}
        <p class="hint">{SchoolHourText.NO_UNITS}</p>
      {/if}
      <TextInput
        id="school-hour-name"
        label={SchoolHourText.NAME_LABEL}
        placeholder={SchoolHourText.NAME_PLACEHOLDER}
        maxlength={admin.maxName}
        showCount
        value={form.name}
        error={admin.visibleErrors.name}
        oninput={(value) => admin.setName(value)}
      />
      <div class="pair">
        <TextInput id="school-hour-start" label={SchoolHourText.START_LABEL} type={InputType.TIME} value={form.start} oninput={(value) => admin.setStart(value)} />
        <TextInput
          id="school-hour-end"
          label={SchoolHourText.END_LABEL}
          type={InputType.TIME}
          value={form.end}
          error={admin.visibleErrors.times}
          oninput={(value) => admin.setEnd(value)}
        />
      </div>
      <CheckboxGroup id="school-hour-days" legend={SchoolHourText.DAYS_LABEL} options={WEEKDAY_OPTIONS} values={form.days} error={admin.visibleErrors.days} onchange={(days) => admin.setDays(days)} />
      <div class="pair">
        <TextInput id="school-hour-from" label={SchoolHourText.FROM_LABEL} type={InputType.DATE} value={form.from} oninput={(value) => admin.setFrom(value)} />
        <TextInput
          id="school-hour-to"
          label={SchoolHourText.TO_LABEL}
          type={InputType.DATE}
          min={form.from || undefined}
          value={form.to}
          error={admin.visibleErrors.dates}
          oninput={(value) => admin.setTo(value)}
        />
      </div>
      <p class="hint">{SchoolHourText.DATES_HINT}</p>
      {#if admin.refusal}
        <p class="refusal" role="alert">{admin.refusal}</p>
      {/if}
    </form>
  {/if}
  {#snippet footer()}
    <Button label={ButtonLabel.CANCEL} variant={ButtonVariant.OUTLINE} onclick={() => admin.closeForm()} />
    <Button label={SchoolHourText.SAVE} type={ButtonType.SUBMIT} form="school-hour-form-fields" loading={admin.saving} disabled={!admin.canSave} />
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
  }

  .hint {
    margin: calc(var(--space-2) * -1) 0 0;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .refusal {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
