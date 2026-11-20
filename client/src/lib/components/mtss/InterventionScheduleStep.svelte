<script lang="ts">
  import { RadioGroup, TextInput } from "#lib/components/ui/index.ts";
  import { InterventionStepText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { InputType } from "#lib/constants/ui.ts";
  import type { MtssInterventionFormState } from "#lib/stores/mtss-intervention-form.svelte.ts";
  import { FREQUENCY_LABEL, scheduleNote, startsOn } from "#lib/utils/mtss-intervention.ts";
  import { addDays } from "#lib/utils/school-date.ts";
  import type { InterventionFormErrors } from "#lib/utils/mtss-intervention.ts";

  let { intake, errors, today }: { intake: MtssInterventionFormState; errors: InterventionFormErrors; today: string } = $props();

  const CUSTOM = "custom";
  const durations = $derived([
    ...(intake.rule?.durations ?? []).map((weeks) => ({ value: String(weeks), label: `${weeks} ${InterventionStepText.WEEKS}` })),
    { value: CUSTOM, label: InterventionStepText.DURATION_CUSTOM },
  ]);
  const frequencies = $derived((intake.rule?.frequencies ?? []).map((frequency) => ({ value: frequency, label: FREQUENCY_LABEL[frequency] })));
  const durationValue = $derived(intake.form.custom_schedule ? CUSTOM : intake.form.duration_weeks === null ? undefined : String(intake.form.duration_weeks));
  const complete = $derived(intake.form.duration_weeks !== null && intake.form.frequency !== null && !errors.duration && !errors.start && Number.isInteger(intake.form.duration_weeks));
</script>

<div class="fields">
  <div class="choices">
    <div>
      <RadioGroup id="intervention-duration" legend={InterventionStepText.DURATION} stacked required options={durations} value={durationValue} onchange={(value) => (value === CUSTOM ? intake.setCustomSchedule() : intake.setDuration(Number(value)))} />
      {#if errors.duration && !intake.form.custom_schedule}
        <p class="error" role="alert">{errors.duration}</p>
      {/if}
    </div>
    <div>
      <RadioGroup id="intervention-frequency" legend={InterventionStepText.FREQUENCY} stacked required options={frequencies} value={intake.form.frequency ?? undefined} onchange={(frequency) => intake.setFrequency(frequency)} />
      {#if errors.frequency}
        <p class="error" role="alert">{errors.frequency}</p>
      {/if}
    </div>
  </div>

  {#if intake.form.custom_schedule}
    <div class="custom">
      <TextInput
        id="intervention-custom-weeks"
        label={InterventionStepText.CUSTOM_WEEKS}
        required
        type={InputType.NUMBER}
        min={1}
        max={LIMITS.MTSS_CUSTOM_WEEKS_MAX}
        value={intake.form.duration_weeks === null ? "" : String(intake.form.duration_weeks)}
        error={errors.duration}
        oninput={(value) => intake.setCustomWeeks(value)}
      />
      <TextInput
        id="intervention-start-date"
        label={InterventionStepText.START_DATE}
        type={InputType.DATE}
        min={addDays(today, -LIMITS.MTSS_START_BACKDATE_DAYS)}
        max={today}
        value={intake.form.started_on === "" ? today : intake.form.started_on}
        error={errors.start}
        oninput={(value) => intake.setStartDate(value)}
      />
    </div>
  {/if}

  {#if complete && intake.form.duration_weeks !== null}
    <p class="note">{scheduleNote(startsOn(intake.form, today), intake.form.duration_weeks, today)}</p>
  {/if}
</div>

<style lang="scss">
  .fields {
    display: flex;
    flex-direction: column;
    gap: var(--space-5);
  }

  .choices {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
    gap: var(--space-5);
  }

  .custom {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
    gap: var(--space-4);
  }

  .note {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .error {
    margin: var(--space-2) 0 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
