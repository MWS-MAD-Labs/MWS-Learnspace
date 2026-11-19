<script lang="ts">
  import { Badge, Button } from "#lib/components/ui/index.ts";
  import { InterventionStepText } from "#lib/constants/copy.ts";
  import { MtssInterventionStep, MtssProgressMode } from "#lib/constants/mtss.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { MtssInterventionFormState } from "#lib/stores/mtss-intervention-form.svelte.ts";
  import { CRITERION_LABEL, FREQUENCY_LABEL, OUTCOME_LABEL, OUTCOME_MEANING, OUTCOME_TONE, SIGNAL_LABEL, TIER_LABEL, reviewOn } from "#lib/utils/mtss-intervention.ts";
  import { shortDateLabel } from "#lib/utils/school-date.ts";

  let { intake, today }: { intake: MtssInterventionFormState; today: string } = $props();

  const form = $derived(intake.form);
  const area = $derived(intake.options?.areas.find((item) => item.id === form.focus_area_id)?.name ?? "");
  const goal = $derived(intake.goal);
  const strategies = $derived(intake.strategies.filter((item) => form.strategy_ids.includes(item.id)));
  const edit = (what: string) => `${InterventionStepText.EDIT}: ${what}`;
</script>

<div class="review">
  <p class="muted">{InterventionStepText.REVIEW_HINT}</p>

  <section>
    <div class="head">
      <h3>{InterventionStepText.STUDENT}</h3>
      <Button label={edit(InterventionStepText.STUDENT)} variant={ButtonVariant.GHOST} onclick={() => intake.goTo(MtssInterventionStep.STUDENT)} />
    </div>
    <p>{intake.chosen?.full_name}</p>
  </section>

  <section>
    <div class="head">
      <h3>{InterventionStepText.FOCUS_AREA}</h3>
      <Button label={edit(InterventionStepText.FOCUS_AREA)} variant={ButtonVariant.GHOST} onclick={() => intake.goTo(MtssInterventionStep.FOCUS_AREA)} />
    </div>
    <p>{area}</p>
    <div class="head">
      <h3>{InterventionStepText.TIER}</h3>
      <Button label={edit(InterventionStepText.TIER)} variant={ButtonVariant.GHOST} onclick={() => intake.goTo(MtssInterventionStep.TIER)} />
    </div>
    <p>{form.tier ? TIER_LABEL[form.tier] : ""}</p>
  </section>

  <section>
    <div class="head">
      <h3>{InterventionStepText.GOAL}</h3>
      <Button label={edit(InterventionStepText.GOAL)} variant={ButtonVariant.GHOST} onclick={() => intake.goTo(MtssInterventionStep.GOAL)} />
    </div>
    {#if goal}
      <p>{goal.title}</p>
      <dl>
        {#if goal.mode === MtssProgressMode.QUANTITATIVE}
          {#if form.baseline_value !== ""}
            <dt>{InterventionStepText.BASELINE}</dt>
            <dd>{form.baseline_value} {goal.unit}</dd>
            <dt>{InterventionStepText.TARGET}</dt>
            <dd>{form.target_value} {goal.unit}</dd>
          {/if}
        {:else if form.baseline_signal}
          <dt>{InterventionStepText.BASELINE_LEVEL}</dt>
          <dd>{SIGNAL_LABEL[form.baseline_signal]}</dd>
        {/if}
        {#if form.criterion}
          <dt>{InterventionStepText.CRITERION}</dt>
          <dd>{CRITERION_LABEL[form.criterion]}</dd>
        {/if}
      </dl>
    {/if}
  </section>

  <section>
    <div class="head">
      <h3>{InterventionStepText.STRATEGY}</h3>
      <Button label={edit(InterventionStepText.STRATEGY)} variant={ButtonVariant.GHOST} onclick={() => intake.goTo(MtssInterventionStep.STRATEGY)} />
    </div>
    {#if strategies.length === 0}
      <p class="muted">{InterventionStepText.REVIEW_NONE}</p>
    {:else}
      <ul>
        {#each strategies as strategy (strategy.id)}
          <li>{strategy.name}</li>
        {/each}
      </ul>
    {/if}
  </section>

  <section>
    <div class="head">
      <h3>{InterventionStepText.SCHEDULE}</h3>
      <Button label={edit(InterventionStepText.SCHEDULE)} variant={ButtonVariant.GHOST} onclick={() => intake.goTo(MtssInterventionStep.SCHEDULE)} />
    </div>
    {#if form.duration_weeks !== null && form.frequency !== null}
      <p>{form.duration_weeks} {InterventionStepText.WEEKS}, {FREQUENCY_LABEL[form.frequency]}</p>
      <p class="muted">{InterventionStepText.REVIEW_ON}: {shortDateLabel(reviewOn(today, form.duration_weeks))}</p>
    {/if}
  </section>

  {#if intake.rule?.needsSafetyScreen}
    <section>
      <div class="head">
        <h3>{InterventionStepText.SAFETY}</h3>
        <Button label={edit(InterventionStepText.SAFETY)} variant={ButtonVariant.GHOST} onclick={() => intake.goTo(MtssInterventionStep.SAFETY)} />
      </div>
      <div class="outcome" role="status">
        <Badge label={OUTCOME_LABEL[intake.outcome]} tone={OUTCOME_TONE[intake.outcome]} />
        <span>{OUTCOME_MEANING[intake.outcome]}</span>
      </div>
    </section>
  {/if}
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

  p,
  ul {
    margin: 0;
  }

  ul {
    padding-left: var(--space-4);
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

  .outcome {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
    font-size: var(--text-sm);
  }
</style>
