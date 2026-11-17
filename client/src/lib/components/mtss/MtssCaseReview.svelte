<script lang="ts">
  import { Badge, Button } from "#lib/components/ui/index.ts";
  import { MtssText, MtssWizardText } from "#lib/constants/copy.ts";
  import { MtssCaseStep } from "#lib/constants/mtss.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { MtssCaseFormState } from "#lib/stores/mtss-case-form.svelte.ts";
  import { AREA_LABEL, OUTCOME_LABEL, OUTCOME_MEANING, OUTCOME_TONE } from "#lib/utils/mtss.ts";

  let { intake }: { intake: MtssCaseFormState } = $props();

  const form = $derived(intake.form);
</script>

<div class="review">
  <p class="muted">{MtssWizardText.REVIEW_HINT}</p>

  <section>
    <div class="head">
      <h3>{MtssWizardText.SUMMARY_STUDENT}</h3>
      <Button label="{MtssWizardText.EDIT}: {MtssWizardText.SUMMARY_STUDENT}" variant={ButtonVariant.GHOST} onclick={() => intake.goTo(MtssCaseStep.STUDENT)} />
    </div>
    <p>{intake.chosen?.full_name ?? MtssWizardText.SUMMARY_NONE}</p>
    {#if intake.chosen?.class}
      <p class="muted">{intake.chosen.class.name}</p>
    {/if}
  </section>

  <section>
    <div class="head">
      <h3>{MtssWizardText.STEP_CONCERN}</h3>
      <Button label="{MtssWizardText.EDIT}: {MtssWizardText.STEP_CONCERN}" variant={ButtonVariant.GHOST} onclick={() => intake.goTo(MtssCaseStep.CONCERN)} />
    </div>
    <dl>
      <dt>{MtssText.AREAS_LABEL}</dt>
      <dd>{form.areas.map((area) => AREA_LABEL[area]).join(" ")}</dd>
      <dt>{MtssText.CONCERN_LABEL}</dt>
      <dd class="text">{form.concern}</dd>
      <dt>{MtssText.STRENGTHS_LABEL}</dt>
      <dd class="text">{form.strengths}</dd>
      {#if form.student_voice.trim() !== ""}
        <dt>{MtssText.VOICE_LABEL}</dt>
        <dd class="text">{form.student_voice}</dd>
      {/if}
      {#if form.family_input.trim() !== ""}
        <dt>{MtssText.FAMILY_LABEL}</dt>
        <dd class="text">{form.family_input}</dd>
      {/if}
    </dl>
  </section>

  <section>
    <div class="head">
      <h3>{MtssWizardText.SUMMARY_SAFETY}</h3>
      <Button label="{MtssWizardText.EDIT}: {MtssWizardText.SUMMARY_SAFETY}" variant={ButtonVariant.GHOST} onclick={() => intake.goTo(MtssCaseStep.SAFETY)} />
    </div>
    <div class="outcome" role="status">
      <Badge label={OUTCOME_LABEL[intake.outcome]} tone={OUTCOME_TONE[intake.outcome]} />
      <span>{OUTCOME_MEANING[intake.outcome]}</span>
    </div>
    {#if intake.showPathway && form.pathway_reference.trim() !== ""}
      <p class="muted">{MtssText.PATHWAY_LABEL}: {form.pathway_reference}</p>
    {/if}
  </section>
</div>

<style lang="scss">
  .review {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  section {
    padding-bottom: var(--space-3);
    border-bottom: 1px solid var(--color-border-subtle);

    &:last-child {
      border-bottom: 0;
    }
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
  }

  h3 {
    margin: 0;
    font-size: var(--text-base);
  }

  p {
    margin: 0;
  }

  .muted {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  dl {
    display: grid;
    gap: var(--space-1);
    margin: 0;
  }

  dt {
    margin-top: var(--space-2);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  dd {
    margin: 0;
  }

  .text {
    white-space: pre-wrap;
  }

  .outcome {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
    font-size: var(--text-sm);
  }
</style>
