<script lang="ts">
  import { Button, Dialog, TextInput } from "#lib/components/ui/index.ts";
  import { ButtonLabel, HolidayText } from "#lib/constants/copy.ts";
  import { ButtonType, ButtonVariant, InputType } from "#lib/constants/ui.ts";
  import type { HolidayAdminState } from "#lib/stores/holiday-admin.svelte.ts";
  import { holidayDaysHint } from "#lib/utils/holiday.ts";

  let { admin }: { admin: HolidayAdminState } = $props();

  const form = $derived(admin.form);
  const hint = $derived(form ? holidayDaysHint(form) : "");
</script>

<Dialog
  id="holiday-form"
  title={form?.id ? HolidayText.EDIT_TITLE : HolidayText.ADD_TITLE}
  open={form !== null}
  onclose={() => admin.closeForm()}
>
  {#if form}
    <form
      id="holiday-form-fields"
      class="fields"
      onsubmit={(event) => {
        event.preventDefault();
        admin.save();
      }}
    >
      <TextInput
        id="holiday-name"
        label={HolidayText.NAME_LABEL}
        placeholder={HolidayText.NAME_PLACEHOLDER}
        maxlength={admin.maxName}
        showCount
        value={form.name}
        error={admin.visibleErrors.name}
        oninput={(value) => admin.setName(value)}
      />
      <div class="dates">
        <TextInput
          id="holiday-start"
          label={HolidayText.START_LABEL}
          type={InputType.DATE}
          min={admin.year?.start_date}
          max={admin.year?.end_date ?? undefined}
          value={form.start}
          oninput={(value) => admin.setStart(value)}
        />
        <TextInput
          id="holiday-end"
          label={HolidayText.END_LABEL}
          type={InputType.DATE}
          min={form.start || admin.year?.start_date}
          max={admin.year?.end_date ?? undefined}
          value={form.end}
          error={admin.visibleErrors.dates}
          oninput={(value) => admin.setEnd(value)}
        />
      </div>
      {#if hint && !admin.visibleErrors.dates}<p class="hint">{hint}</p>{/if}
      {#if admin.refusal}
        <p class="refusal" role="alert">{admin.refusal}</p>
      {/if}
    </form>
  {/if}
  {#snippet footer()}
    <Button label={ButtonLabel.CANCEL} variant={ButtonVariant.OUTLINE} onclick={() => admin.closeForm()} />
    <Button label={HolidayText.SAVE} type={ButtonType.SUBMIT} form="holiday-form-fields" loading={admin.saving} disabled={!admin.canSave} />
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
  }

  .hint {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-variant-numeric: tabular-nums;
  }

  .refusal {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
