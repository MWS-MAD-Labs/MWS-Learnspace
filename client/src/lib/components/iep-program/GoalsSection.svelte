<script lang="ts">
  import { Button, PointsInput, Select, TextInput, Textarea } from "#lib/components/ui/index.ts";
  import { IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";
  import { IepCatalogKind, IepProgramSection } from "#lib/constants/iep-program.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import { emptyExpectation, emptyGoal, emptyShortGoal, emptyStrategy } from "#lib/utils/iep-program.ts";
  import type { IepProgramContent } from "#lib/validation/iep-program.ts";
  import ClampedText from "../iep/ClampedText.svelte";
  import ProgramSectionCard from "./ProgramSectionCard.svelte";

  let { state }: { state: IepProgramState } = $props();

  const saved = $derived(state.program!.content.GOALS);
  const draft = $derived(state.draft as IepProgramContent["GOALS"]);
  const areas = $derived(state.options(IepCatalogKind.PERFORMANCE_AREA, draft?.goals.map((goal) => goal.area) ?? []).map((option) => ({ value: option.value, label: option.label })));
</script>

{#snippet view()}
  {#if saved.goals.length === 0}<p class="muted">{IepProgramText.NOTHING_YET}</p>{/if}
  {#each saved.goals as goal (goal.id)}
    <div class="stack">
      <p class="sub">{goal.number}. {goal.area}</p>
      <ClampedText text={goal.statement} />
      <ul class="rows">
        {#each goal.short_goals as short (short.id)}
          <li class="row">
            <p class="sub">{short.number}</p>
            <ClampedText text={short.statement} />
            {#each short.strategies as strategy (strategy.title)}
              <p class="muted"><strong>{strategy.title}</strong>: {strategy.description}</p>
            {/each}
          </li>
        {/each}
      </ul>
    </div>
  {/each}
  {#if saved.learning.length > 0}
    <p class="sub">{IepProgramFieldText.LEARNING}</p>
    {#each saved.learning as item (item.expectation)}
      <dl class="read">
        <div><dt>{IepProgramFieldText.EXPECTATION}</dt><dd>{item.expectation}</dd></div>
        <div><dt>{IepProgramFieldText.EXPECTATION_STRATEGIES}</dt><dd>{item.strategies.join("\n")}</dd></div>
        <div><dt>{IepProgramFieldText.EXPECTATION_ASSESSMENTS}</dt><dd>{item.assessments.join("\n")}</dd></div>
      </dl>
    {/each}
  {/if}
{/snippet}

{#snippet edit()}
  <div class="stack">
    <ul class="rows">
      {#each draft.goals as goal, index (goal.id)}
        <li class="row">
          <p class="sub">{IepProgramFieldText.LONG_GOAL} {index + 1}</p>
          <Select id="program-goal-area-{index}" label={IepProgramFieldText.AREA} options={areas} value={goal.area} onchange={(value) => (goal.area = value)} />
          <Textarea id="program-goal-{index}" label={IepProgramFieldText.LONG_GOAL} rows={4} maxlength={LIMITS.IEP_PROGRAM_TEXT_MAX} bind:value={goal.statement} />
          <ul class="rows">
            {#each goal.short_goals as short, shortIndex (short.id)}
              <li class="row">
                <p class="sub">{IepProgramFieldText.SHORT_GOAL} {index + 1}.{shortIndex + 1}</p>
                <Textarea id="program-short-{index}-{shortIndex}" label={IepProgramFieldText.SHORT_GOAL} rows={3} maxlength={LIMITS.IEP_PROGRAM_TEXT_MAX} bind:value={short.statement} />
                {#each short.strategies as strategy, strategyIndex (strategyIndex)}
                  <div class="pair">
                    <TextInput id="program-strategy-title-{index}-{shortIndex}-{strategyIndex}" label={IepProgramFieldText.STRATEGY_TITLE} maxlength={LIMITS.IEP_PROGRAM_LINE_MAX} showCount bind:value={strategy.title} />
                    <Textarea id="program-strategy-text-{index}-{shortIndex}-{strategyIndex}" label={IepProgramFieldText.STRATEGY_TEXT} rows={3} maxlength={LIMITS.IEP_PROGRAM_TEXT_MAX} bind:value={strategy.description} />
                  </div>
                  <span class="remove"><Button label={IepProgramText.REMOVE} variant={ButtonVariant.GHOST} onclick={() => short.strategies.splice(strategyIndex, 1)} /></span>
                {/each}
                {#if short.strategies.length < LIMITS.IEP_PROGRAM_STRATEGIES_MAX}
                  <Button label={`${IepProgramText.ADD} ${IepProgramFieldText.STRATEGY}`} variant={ButtonVariant.OUTLINE} onclick={() => short.strategies.push(emptyStrategy())} />
                {/if}
                <span class="remove"><Button label={IepProgramText.REMOVE} variant={ButtonVariant.GHOST} onclick={() => goal.short_goals.splice(shortIndex, 1)} /></span>
              </li>
            {/each}
          </ul>
          {#if goal.short_goals.length < LIMITS.IEP_PROGRAM_SHORT_GOALS_MAX}
            <Button label={`${IepProgramText.ADD} ${IepProgramFieldText.SHORT_GOAL}`} variant={ButtonVariant.OUTLINE} onclick={() => goal.short_goals.push(emptyShortGoal())} />
          {/if}
          <span class="remove"><Button label={IepProgramText.REMOVE} variant={ButtonVariant.GHOST} onclick={() => draft.goals.splice(index, 1)} /></span>
        </li>
      {/each}
    </ul>
    {#if draft.goals.length < LIMITS.IEP_PROGRAM_GOALS_MAX && areas.length > 0}
      <Button label={`${IepProgramText.ADD} ${IepProgramFieldText.LONG_GOAL}`} variant={ButtonVariant.OUTLINE} onclick={() => draft.goals.push(emptyGoal(areas[0]!.value))} />
    {/if}
    <p class="sub">{IepProgramFieldText.LEARNING}</p>
    <ul class="rows">
      {#each draft.learning as item, index (index)}
        <li class="row">
          <Textarea id="program-expectation-{index}" label={IepProgramFieldText.EXPECTATION} rows={4} maxlength={LIMITS.IEP_PROGRAM_TEXT_MAX} bind:value={item.expectation} />
          <PointsInput id="program-expectation-strategies-{index}" label={IepProgramFieldText.EXPECTATION_STRATEGIES} points={item.strategies} max={LIMITS.IEP_PROGRAM_ITEMS_MAX} pointMax={LIMITS.IEP_PROGRAM_LINE_MAX} onchange={(points) => (item.strategies = points)} />
          <PointsInput id="program-expectation-assessments-{index}" label={IepProgramFieldText.EXPECTATION_ASSESSMENTS} points={item.assessments} max={LIMITS.IEP_PROGRAM_ITEMS_MAX} pointMax={LIMITS.IEP_PROGRAM_LINE_MAX} onchange={(points) => (item.assessments = points)} />
          <span class="remove"><Button label={IepProgramText.REMOVE} variant={ButtonVariant.GHOST} onclick={() => draft.learning.splice(index, 1)} /></span>
        </li>
      {/each}
    </ul>
    {#if draft.learning.length < LIMITS.IEP_PROGRAM_LEARNING_MAX}
      <Button label={IepProgramText.ADD} variant={ButtonVariant.OUTLINE} onclick={() => draft.learning.push(emptyExpectation())} />
    {/if}
  </div>
{/snippet}

<ProgramSectionCard {state} section={IepProgramSection.GOALS} {view} {edit} />
