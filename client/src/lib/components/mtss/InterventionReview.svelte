<script lang="ts">
  import { Badge, Button } from "#lib/components/ui/index.ts";
  import { GENDER_LABEL } from "#lib/constants/academic.ts";
  import { ClassText, InterventionStepText } from "#lib/constants/copy.ts";
  import { MtssInterventionStep, MtssProgressMode } from "#lib/constants/mtss.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { MtssInterventionFormState } from "#lib/stores/mtss-intervention-form.svelte.ts";
  import { CRITERION_LABEL, FREQUENCY_LABEL, OUTCOME_LABEL, OUTCOME_MEANING, OUTCOME_TONE, SIGNAL_LABEL, TIER_LABEL, reviewOn, startsOn } from "#lib/utils/mtss-intervention.ts";
  import { shortDateLabel } from "#lib/utils/school-date.ts";

  let { intake, today }: { intake: MtssInterventionFormState; today: string } = $props();

  const form = $derived(intake.form);
  const area = $derived(intake.options?.areas.find((item) => item.id === form.focus_area_id)?.name ?? "");
  const goal = $derived(intake.goal);
  const strategies = $derived(intake.strategies.filter((item) => form.strategy_ids.includes(item.id)));
  const start = $derived(startsOn(form, today));
  const edit = (what: string) => `${InterventionStepText.EDIT}: ${what}`;
</script>

<dl class="review">
  <div class="row">
    <dt>{InterventionStepText.STUDENT}</dt>
    <dd>
      <p>{intake.chosen?.full_name}</p>
      <p class="muted">{intake.chosen?.grade?.name ?? ClassText.EMPTY_VALUE}</p>
      {#if intake.chosen}<p class="muted">{GENDER_LABEL[intake.chosen.gender]}</p>{/if}
    </dd>
    <dd class="edit"><Button label={edit(InterventionStepText.STUDENT)} variant={ButtonVariant.GHOST} onclick={() => intake.goTo(MtssInterventionStep.STUDENT)} /></dd>
  </div>
  <div class="row">
    <dt>{InterventionStepText.FOCUS_AREA}</dt>
    <dd><p>{area}</p></dd>
    <dd class="edit"><Button label={edit(InterventionStepText.FOCUS_AREA)} variant={ButtonVariant.GHOST} onclick={() => intake.goTo(MtssInterventionStep.FOCUS_AREA)} /></dd>
  </div>
  <div class="row">
    <dt>{InterventionStepText.TIER}</dt>
    <dd><p>{form.tier ? TIER_LABEL[form.tier] : ""}</p></dd>
    <dd class="edit"><Button label={edit(InterventionStepText.TIER)} variant={ButtonVariant.GHOST} onclick={() => intake.goTo(MtssInterventionStep.TIER)} /></dd>
  </div>
  <div class="row">
    <dt>{InterventionStepText.GOAL}</dt>
    <dd>
      {#if goal}
        <p>{goal.title}</p>
        {#if goal.mode === MtssProgressMode.QUANTITATIVE}
          {#if form.baseline_value !== ""}
            <p class="muted">{InterventionStepText.BASELINE}: {form.baseline_value} {goal.unit}</p>
            <p class="muted">{InterventionStepText.TARGET}: {form.target_value} {goal.unit}</p>
          {/if}
        {:else if form.baseline_signal}
          <p class="muted">{InterventionStepText.BASELINE_LEVEL}: {SIGNAL_LABEL[form.baseline_signal]}</p>
        {/if}
        {#if form.criterion}
          <p class="muted">{InterventionStepText.CRITERION}: {CRITERION_LABEL[form.criterion]}</p>
        {/if}
      {/if}
    </dd>
    <dd class="edit"><Button label={edit(InterventionStepText.GOAL)} variant={ButtonVariant.GHOST} onclick={() => intake.goTo(MtssInterventionStep.GOAL)} /></dd>
  </div>
  <div class="row">
    <dt>{InterventionStepText.STRATEGY}</dt>
    <dd>
      {#each strategies as strategy (strategy.id)}
        <p>{strategy.name}</p>
      {:else}
        <p class="muted">{InterventionStepText.REVIEW_NONE}</p>
      {/each}
    </dd>
    <dd class="edit"><Button label={edit(InterventionStepText.STRATEGY)} variant={ButtonVariant.GHOST} onclick={() => intake.goTo(MtssInterventionStep.STRATEGY)} /></dd>
  </div>
  <div class="row">
    <dt>{InterventionStepText.SCHEDULE}</dt>
    <dd>
      {#if form.duration_weeks !== null && form.frequency !== null}
        <p>{form.duration_weeks} {InterventionStepText.WEEKS}</p>
        <p>{FREQUENCY_LABEL[form.frequency]}</p>
        <p class="muted">{InterventionStepText.STARTS}: {shortDateLabel(start)}</p>
        <p class="muted">{InterventionStepText.REVIEW_ON}: {shortDateLabel(reviewOn(start, form.duration_weeks))}</p>
      {/if}
    </dd>
    <dd class="edit"><Button label={edit(InterventionStepText.SCHEDULE)} variant={ButtonVariant.GHOST} onclick={() => intake.goTo(MtssInterventionStep.SCHEDULE)} /></dd>
  </div>
  {#if intake.rule?.needsSafetyScreen}
    <div class="row">
      <dt>{InterventionStepText.SAFETY}</dt>
      <dd role="status">
        <p><Badge label={OUTCOME_LABEL[intake.outcome]} tone={OUTCOME_TONE[intake.outcome]} /></p>
        <p class="muted">{OUTCOME_MEANING[intake.outcome]}</p>
      </dd>
      <dd class="edit"><Button label={edit(InterventionStepText.SAFETY)} variant={ButtonVariant.GHOST} onclick={() => intake.goTo(MtssInterventionStep.SAFETY)} /></dd>
    </div>
  {/if}
</dl>
<p class="muted">{InterventionStepText.REVIEW_HINT}</p>

<style lang="scss">
  .review {
    margin: 0;
  }

  .row {
    display: grid;
    grid-template-columns: 11rem minmax(0, 1fr) auto;
    gap: var(--space-4);
    align-items: start;
    padding: var(--space-3) 0;
    border-top: 1px solid var(--color-border-subtle);

    &:first-child {
      border-top: 0;
    }

    @include mobile {
      grid-template-columns: minmax(0, 1fr) auto;

      dt {
        grid-column: 1 / -1;
      }
    }
  }

  dt {
    color: var(--color-text-muted);
  }

  dd {
    margin: 0;
  }

  p {
    margin: 0;
  }

  .muted {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .edit {
    justify-self: end;
  }
</style>
