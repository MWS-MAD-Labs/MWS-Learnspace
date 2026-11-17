<script lang="ts">
  import MtssCaseReview from "./MtssCaseReview.svelte";
  import MtssStepper from "./MtssStepper.svelte";
  import MtssStudentPicker from "./MtssStudentPicker.svelte";
  import { Badge, Button, Card, Checkbox, MultiSelect, Textarea, TextInput } from "#lib/components/ui/index.ts";
  import { ButtonLabel, MtssSafetyText, MtssText, MtssWizardText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { MtssCaseStep, MtssSafetyFact } from "#lib/constants/mtss.ts";
  import { ButtonType, ButtonVariant } from "#lib/constants/ui.ts";
  import type { MtssCaseFormState } from "#lib/stores/mtss-case-form.svelte.ts";
  import { CASE_STEPS, OUTCOME_LABEL, OUTCOME_MEANING, OUTCOME_TONE, SAFETY_FACTS, areaOptions, canGoToStep } from "#lib/utils/mtss.ts";

  let { intake, oncancel, onsubmit }: { intake: MtssCaseFormState; oncancel: () => void; onsubmit: () => void } = $props();

  const FACT_TEXT: Record<MtssSafetyFact, MtssSafetyText> = {
    [MtssSafetyFact.IMMEDIATE_DANGER]: MtssSafetyText.IMMEDIATE_DANGER,
    [MtssSafetyFact.SAFEGUARDING]: MtssSafetyText.SAFEGUARDING,
    [MtssSafetyFact.SELF_HARM_OR_THREAT]: MtssSafetyText.SELF_HARM_OR_THREAT,
    [MtssSafetyFact.MEDICAL_CONCERN]: MtssSafetyText.MEDICAL_CONCERN,
    [MtssSafetyFact.DEVELOPMENTAL_NEED]: MtssSafetyText.DEVELOPMENTAL_NEED,
    [MtssSafetyFact.FORMAL_REQUEST]: MtssSafetyText.FORMAL_REQUEST,
  };

  const errors = $derived(intake.visibleErrors);
  const title = $derived(CASE_STEPS.find((entry) => entry.value === intake.step)?.label ?? "");
</script>

<form
  id="mtss-case-form"
  class="form"
  onsubmit={(event) => {
    event.preventDefault();
    if (intake.isLast) onsubmit();
  }}
>
  <Card>
    <div class="wizard">
      <MtssStepper current={intake.step} reachable={(step) => canGoToStep(intake.form, intake.step, step)} ongo={(step) => intake.goTo(step)} />
      <h2>{MtssWizardText.STEP_OF} {intake.stepNumber} {MtssWizardText.OF} {CASE_STEPS.length}: {title}</h2>

      {#if intake.step === MtssCaseStep.STUDENT}
        <MtssStudentPicker {intake} error={errors.student_id} />
      {:else if intake.step === MtssCaseStep.CONCERN}
        <div class="fields">
          <MultiSelect id="mtss-areas" label={MtssText.AREAS_LABEL} options={areaOptions} values={intake.form.areas} max={LIMITS.MTSS_CASE_AREAS_MAX} error={errors.areas} onchange={(values) => intake.setAreas(values)} />
          <Textarea id="mtss-concern" label={MtssText.CONCERN_LABEL} value={intake.form.concern} maxlength={LIMITS.MTSS_CASE_TEXT_MAX} error={errors.concern} oninput={(value) => intake.set("concern", value)} />
          <Textarea id="mtss-strengths" label={MtssText.STRENGTHS_LABEL} value={intake.form.strengths} maxlength={LIMITS.MTSS_CASE_TEXT_MAX} error={errors.strengths} oninput={(value) => intake.set("strengths", value)} />
          <Textarea id="mtss-voice" label={MtssText.VOICE_LABEL} value={intake.form.student_voice} maxlength={LIMITS.MTSS_CASE_TEXT_MAX} oninput={(value) => intake.set("student_voice", value)} />
          <Textarea id="mtss-family" label={MtssText.FAMILY_LABEL} value={intake.form.family_input} maxlength={LIMITS.MTSS_CASE_TEXT_MAX} oninput={(value) => intake.set("family_input", value)} />
        </div>
      {:else if intake.step === MtssCaseStep.SAFETY}
        <div class="fields">
          <p class="note">{MtssText.SAFETY_HINT}</p>
          {#each SAFETY_FACTS as fact (fact)}
            <Checkbox id="mtss-fact-{fact}" label={FACT_TEXT[fact]} checked={intake.form.safety[fact]} onchange={(checked) => intake.setFact(fact, checked)} />
          {/each}
          {#if intake.showPathway}
            <TextInput
              id="mtss-pathway"
              label="{MtssText.PATHWAY_LABEL} ({MtssText.PATHWAY_HINT})"
              value={intake.form.pathway_reference}
              maxlength={LIMITS.MTSS_PATHWAY_REFERENCE_MAX}
              showCount
              error={errors.pathway_reference}
              oninput={(value) => intake.set("pathway_reference", value)}
            />
          {/if}
          <div class="outcome" role="status">
            <span class="outcome-label">{MtssText.OUTCOME_LABEL}</span>
            <Badge label={OUTCOME_LABEL[intake.outcome]} tone={OUTCOME_TONE[intake.outcome]} />
            <span>{OUTCOME_MEANING[intake.outcome]}</span>
          </div>
        </div>
      {:else}
        <MtssCaseReview {intake} />
      {/if}
    </div>
  </Card>

  {#if intake.refusal}
    <p class="refusal" role="alert">{intake.refusal}</p>
  {/if}
  <div class="buttons">
    <Button label={ButtonLabel.CANCEL} variant={ButtonVariant.GHOST} onclick={oncancel} />
    {#if !intake.isFirst}
      <Button label={MtssWizardText.BACK} variant={ButtonVariant.OUTLINE} onclick={() => intake.back()} />
    {/if}
    {#if intake.isLast}
      <Button label={MtssText.SAVE_CASE} type={ButtonType.SUBMIT} loading={intake.saving} disabled={!intake.canSubmit} />
    {:else}
      <Button label={MtssWizardText.NEXT} disabled={!intake.canNext} onclick={() => intake.next()} />
    {/if}
  </div>
</form>

<style lang="scss">
  .form {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    max-width: 48rem;
  }

  .wizard {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  h2 {
    margin: 0;
    font-size: var(--text-base);
  }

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

  .refusal {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }

  .buttons {
    display: flex;
    justify-content: flex-end;
    gap: var(--space-2);
  }
</style>
