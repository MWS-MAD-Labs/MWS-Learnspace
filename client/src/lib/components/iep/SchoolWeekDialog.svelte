<script lang="ts">
  import { Button, Dialog, TextInput } from "#lib/components/ui/index.ts";
  import { ButtonLabel, SchoolWeekText } from "#lib/constants/copy.ts";
  import { ButtonType, ButtonVariant, InputType } from "#lib/constants/ui.ts";
  import type { SchoolWeeksState } from "#lib/stores/school-weeks.svelte.ts";

  let { weeks }: { weeks: SchoolWeeksState } = $props();

  const form = $derived(weeks.form);
</script>

<Dialog id="school-week-form" title="{SchoolWeekText.EDIT_TITLE}{form ? `: ${form.title}` : ''}" open={form !== null} onclose={() => weeks.closeForm()}>
  {#if form}
    <form
      id="school-week-form-fields"
      class="fields"
      onsubmit={(event) => {
        event.preventDefault();
        weeks.save();
      }}
    >
      <div class="dates">
        <TextInput id="school-week-start" label={SchoolWeekText.START_LABEL} type={InputType.DATE} min={weeks.earliestStart} max={weeks.semester?.end_date} value={form.start} disabled={weeks.startFixed} oninput={(value) => weeks.setStart(value)} />
        <TextInput
          id="school-week-end"
          label={SchoolWeekText.END_LABEL}
          type={InputType.DATE}
          min={form.start || weeks.semester?.start_date}
          max={weeks.semester?.end_date}
          value={form.end}
          disabled={weeks.endFixed}
          error={weeks.visibleError}
          oninput={(value) => weeks.setEnd(value)}
        />
      </div>
      {#if weeks.refusal}
        <p class="refusal" role="alert">{weeks.refusal}</p>
      {/if}
    </form>
  {/if}
  {#snippet footer()}
    <Button label={ButtonLabel.CANCEL} variant={ButtonVariant.GHOST} onclick={() => weeks.closeForm()} />
    <Button label={SchoolWeekText.SAVE} type={ButtonType.SUBMIT} form="school-week-form-fields" loading={weeks.saving} disabled={!weeks.canSave} />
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

  .refusal {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
