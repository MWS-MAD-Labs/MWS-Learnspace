<script lang="ts">
  import { RadioGroup } from "#lib/components/ui/index.ts";
  import { InterventionStepText } from "#lib/constants/copy.ts";
  import type { MtssInterventionFormState } from "#lib/stores/mtss-intervention-form.svelte.ts";
  import { FREQUENCY_LABEL, reviewOn } from "#lib/utils/mtss-intervention.ts";
  import { shortDateLabel } from "#lib/utils/school-date.ts";
  import type { InterventionFormErrors } from "#lib/utils/mtss-intervention.ts";

  let { intake, errors, today }: { intake: MtssInterventionFormState; errors: InterventionFormErrors; today: string } = $props();

  const durations = $derived((intake.rule?.durations ?? []).map((weeks) => ({ value: String(weeks), label: `${weeks} ${InterventionStepText.WEEKS}` })));
  const frequencies = $derived((intake.rule?.frequencies ?? []).map((frequency) => ({ value: frequency, label: FREQUENCY_LABEL[frequency] })));
</script>

<div class="fields">
  <RadioGroup id="intervention-duration" legend={InterventionStepText.DURATION} options={durations} value={intake.form.duration_weeks === null ? undefined : String(intake.form.duration_weeks)} onchange={(weeks) => intake.setDuration(Number(weeks))} />
  {#if errors.duration}
    <p class="error" role="alert">{errors.duration}</p>
  {/if}
  <RadioGroup id="intervention-frequency" legend={InterventionStepText.FREQUENCY} options={frequencies} value={intake.form.frequency ?? undefined} onchange={(frequency) => intake.setFrequency(frequency)} />
  {#if errors.frequency}
    <p class="error" role="alert">{errors.frequency}</p>
  {/if}
  {#if intake.form.duration_weeks !== null}
    <p class="muted">{InterventionStepText.REVIEW_ON}: {shortDateLabel(reviewOn(today, intake.form.duration_weeks))}</p>
  {/if}
</div>

<style lang="scss">
  .fields {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .error {
    margin: calc(-1 * var(--space-2)) 0 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
