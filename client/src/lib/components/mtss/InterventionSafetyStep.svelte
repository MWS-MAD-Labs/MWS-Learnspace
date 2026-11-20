<script lang="ts">
  import { Badge, TextInput } from "#lib/components/ui/index.ts";
  import { InterventionStepText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import type { MtssInterventionFormState } from "#lib/stores/mtss-intervention-form.svelte.ts";
  import { FACT_TEXT, OUTCOME_LABEL, OUTCOME_MEANING, OUTCOME_TONE, SAFETY_FACTS } from "#lib/utils/mtss-intervention.ts";
  import type { InterventionFormErrors } from "#lib/utils/mtss-intervention.ts";

  let { intake, errors }: { intake: MtssInterventionFormState; errors: InterventionFormErrors } = $props();
</script>

<div class="fields">
  <p class="note">{InterventionStepText.SAFETY_HINT}</p>
  <table>
    <caption>{InterventionStepText.SAFETY}</caption>
    <thead>
      <tr>
        <th scope="col">{InterventionStepText.STATEMENT}</th>
        <th scope="col" class="answer">{InterventionStepText.TRUE_FOR_STUDENT}</th>
      </tr>
    </thead>
    <tbody>
      {#each SAFETY_FACTS as fact (fact)}
        <tr>
          <th scope="row">{FACT_TEXT[fact]}</th>
          <td class="answer">
            <fieldset class="yesno" aria-label={FACT_TEXT[fact]}>
              <label class="choice"><input type="radio" name="intervention-fact-{fact}" checked={intake.form.safety[fact]} onchange={() => intake.setFact(fact, true)} /><span>{InterventionStepText.ANSWER_YES}</span></label>
              <label class="choice"><input type="radio" name="intervention-fact-{fact}" checked={!intake.form.safety[fact]} onchange={() => intake.setFact(fact, false)} /><span>{InterventionStepText.ANSWER_NO}</span></label>
            </fieldset>
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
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

  table {
    width: 100%;
    border-collapse: collapse;
    border: 1px solid var(--color-border-subtle);
  }

  caption {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  th,
  td {
    padding: var(--space-3) var(--space-4);
    border-top: 1px solid var(--color-border-subtle);
    text-align: left;
    font-weight: 400;
  }

  thead th {
    border-top: 0;
    background: var(--color-surface-sunken);
    font-weight: 600;
  }

  .answer {
    width: 14rem;
  }

  .yesno {
    display: flex;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    border: 0;
  }

  .choice {
    position: relative;
    padding: var(--space-1) var(--space-4);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    cursor: pointer;

    &:has(input:checked) {
      border-color: var(--color-primary);
      background: var(--color-primary);
      color: var(--color-text-inverse);
      font-weight: 600;
    }

    &:has(input:focus-visible) {
      outline: 2px solid var(--color-focus);
      outline-offset: 2px;
    }

    input {
      position: absolute;
      opacity: 0;
      pointer-events: none;
    }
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
