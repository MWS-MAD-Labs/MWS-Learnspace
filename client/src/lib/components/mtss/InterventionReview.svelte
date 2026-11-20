<script lang="ts">
  import { Badge, Button } from "#lib/components/ui/index.ts";
  import { GENDER_LABEL } from "#lib/constants/academic.ts";
  import { InterventionStepText } from "#lib/constants/copy.ts";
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

<div class="review">
  <div class="tiles">
    <section class="tile">
      <header>
        <h3>{InterventionStepText.STUDENT}</h3>
        <Button label={edit(InterventionStepText.STUDENT)} variant={ButtonVariant.GHOST} onclick={() => intake.goTo(MtssInterventionStep.STUDENT)} />
      </header>
      <p>{intake.chosen?.full_name}</p>
      {#if intake.chosen?.grade}<p class="muted">{intake.chosen.grade.name}</p>{/if}
      {#if intake.chosen}<p class="muted">{GENDER_LABEL[intake.chosen.gender]}</p>{/if}
    </section>

    <section class="tile">
      <header>
        <h3>{InterventionStepText.FOCUS_AREA}</h3>
        <Button label={edit(InterventionStepText.FOCUS_AREA)} variant={ButtonVariant.GHOST} onclick={() => intake.goTo(MtssInterventionStep.FOCUS_AREA)} />
      </header>
      <p>{area}</p>
    </section>

    <section class="tile">
      <header>
        <h3>{InterventionStepText.TIER}</h3>
        <Button label={edit(InterventionStepText.TIER)} variant={ButtonVariant.GHOST} onclick={() => intake.goTo(MtssInterventionStep.TIER)} />
      </header>
      <p>{form.tier ? TIER_LABEL[form.tier] : ""}</p>
    </section>

    <section class="tile">
      <header>
        <h3>{InterventionStepText.GOAL}</h3>
        <Button label={edit(InterventionStepText.GOAL)} variant={ButtonVariant.GHOST} onclick={() => intake.goTo(MtssInterventionStep.GOAL)} />
      </header>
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
    </section>

    <section class="tile">
      <header>
        <h3>{InterventionStepText.STRATEGY}</h3>
        <Button label={edit(InterventionStepText.STRATEGY)} variant={ButtonVariant.GHOST} onclick={() => intake.goTo(MtssInterventionStep.STRATEGY)} />
      </header>
      {#if strategies.length === 0}
        <p class="muted">{InterventionStepText.REVIEW_NONE}</p>
      {:else}
        {#each strategies as strategy (strategy.id)}
          <p>{strategy.name}</p>
        {/each}
      {/if}
    </section>

    <section class="tile">
      <header>
        <h3>{InterventionStepText.SCHEDULE}</h3>
        <Button label={edit(InterventionStepText.SCHEDULE)} variant={ButtonVariant.GHOST} onclick={() => intake.goTo(MtssInterventionStep.SCHEDULE)} />
      </header>
      {#if form.duration_weeks !== null && form.frequency !== null}
        <p>{form.duration_weeks} {InterventionStepText.WEEKS}</p>
        <p>{FREQUENCY_LABEL[form.frequency]}</p>
        <p class="muted">{InterventionStepText.STARTS}: {shortDateLabel(start)}</p>
        <p class="muted">{InterventionStepText.REVIEW_ON}: {shortDateLabel(reviewOn(start, form.duration_weeks))}</p>
      {/if}
    </section>

    {#if intake.rule?.needsSafetyScreen}
      <section class="tile">
        <header>
          <h3>{InterventionStepText.SAFETY}</h3>
          <Button label={edit(InterventionStepText.SAFETY)} variant={ButtonVariant.GHOST} onclick={() => intake.goTo(MtssInterventionStep.SAFETY)} />
        </header>
        <div class="outcome" role="status">
          <Badge label={OUTCOME_LABEL[intake.outcome]} tone={OUTCOME_TONE[intake.outcome]} />
          <span class="muted">{OUTCOME_MEANING[intake.outcome]}</span>
        </div>
      </section>
    {/if}
  </div>
  <p class="muted">{InterventionStepText.REVIEW_HINT}</p>
</div>

<style lang="scss">
  .review {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
    gap: var(--space-3);
  }

  .tile {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-lg);
    background: var(--color-surface);
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
  }

  h3 {
    margin: 0;
    font-size: var(--text-md);
  }

  p {
    margin: 0;
  }

  .muted {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .outcome {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-2);
  }
</style>
