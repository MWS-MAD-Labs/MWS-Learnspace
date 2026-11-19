<script lang="ts">
  import { Badge, Checkbox, TextInput } from "#lib/components/ui/index.ts";
  import { InterventionStepText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import type { MtssInterventionFormState } from "#lib/stores/mtss-intervention-form.svelte.ts";
  import { FACT_TEXT, OUTCOME_LABEL, OUTCOME_MEANING, OUTCOME_TONE, SAFETY_FACTS } from "#lib/utils/mtss-intervention.ts";
  import type { InterventionFormErrors } from "#lib/utils/mtss-intervention.ts";

  let { intake, errors }: { intake: MtssInterventionFormState; errors: InterventionFormErrors } = $props();
</script>

<div class="fields">
  <p class="note">{InterventionStepText.SAFETY_HINT}</p>
  {#each SAFETY_FACTS as fact (fact)}
    <Checkbox id="intervention-fact-{fact}" label={FACT_TEXT[fact]} checked={intake.form.safety[fact]} onchange={(checked) => intake.setFact(fact, checked)} />
  {/each}
  {#if intake.parallel}
    <TextInput
      id="intervention-pathway"
      label="{InterventionStepText.PATHWAY_LABEL} ({InterventionStepText.PATHWAY_HINT})"
      value={intake.form.pathway_reference}
      maxlength={LIMITS.MTSS_PATHWAY_REFERENCE_MAX}
      showCount
      error={errors.pathway}
      oninput={(value) => intake.set("pathway_reference", value)}
    />
  {/if}
  <div class="outcome" role="status">
    <span class="outcome-label">{InterventionStepText.OUTCOME_LABEL}</span>
    <Badge label={OUTCOME_LABEL[intake.outcome]} tone={OUTCOME_TONE[intake.outcome]} />
    <span>{OUTCOME_MEANING[intake.outcome]}</span>
  </div>
</div>

<style lang="scss">
  .fields {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .note {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .outcome {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
    font-size: var(--text-sm);
  }

  .outcome-label {
    color: var(--color-text-muted);
  }
</style>
