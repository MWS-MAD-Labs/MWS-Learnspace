<script lang="ts">
  import { Trash2 } from "@lucide/svelte";
  import { IconButton, PointsInput, Select, TextInput, Textarea } from "#lib/components/ui/index.ts";
  import { IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";
  import { IepCatalogKind, IepProgramSection } from "#lib/constants/iep-program.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import type { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import { emptyExpectation, emptyGoal, emptyShortGoal, emptyStrategy } from "#lib/utils/iep-program.ts";
  import type { IepProgramContent } from "#lib/validation/iep-program.ts";
  import AddRow from "./AddRow.svelte";
  import ProgramSectionCard from "./ProgramSectionCard.svelte";

  let { state }: { state: IepProgramState } = $props();

  const saved = $derived(state.program!.content.GOALS);
  const draft = $derived(state.draft as IepProgramContent["GOALS"]);
  const areas = $derived(state.options(IepCatalogKind.PERFORMANCE_AREA, draft?.goals.map((goal) => goal.area) ?? []).map((option) => ({ value: option.value, label: option.label })));
</script>

{#snippet view()}
  {#if saved.goals.length === 0}<p class="muted">{IepProgramText.NOTHING_YET}</p>{/if}
  {#each saved.goals as goal (goal.id)}
    <article class="goal" aria-label="{goal.number}. {goal.area}">
      <div class="words">
        <p class="kicker"><span class="tag">{goal.number}</span>{goal.area}</p>
        <p class="sentence">{goal.statement}</p>
      </div>
      <ol class="shorts">
        {#each goal.short_goals as short (short.id)}
          <li>
            <span class="short-number">{short.number}</span>
            <div class="short">
              <p class="short-text">{short.statement}</p>
              {#if short.strategies.length > 0}
                <details>
                  <summary>{short.strategies.length} {short.strategies.length === 1 ? IepProgramText.STRATEGY_ONE : IepProgramText.STRATEGY_MANY}</summary>
                  <ul class="strategies">
                    {#each short.strategies as strategy (strategy.title)}
                      <li><strong>{strategy.title}</strong><span>{strategy.description}</span></li>
                    {/each}
                  </ul>
                </details>
              {/if}
            </div>
          </li>
        {/each}
      </ol>
    </article>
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
    {#each draft.goals as goal, index (goal.id)}
      <section class="long" aria-label="{IepProgramFieldText.LONG_GOAL} {index + 1}">
        <header class="level">
          <h3>{IepProgramFieldText.LONG_GOAL} {index + 1}</h3>
          <IconButton label="{IepProgramText.REMOVE} {IepProgramFieldText.LONG_GOAL} {index + 1}" icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => draft.goals.splice(index, 1)} />
        </header>
        <div class="block">
          <Select id="program-goal-area-{index}" label={IepProgramFieldText.AREA} options={areas} value={goal.area} onchange={(value) => (goal.area = value)} />
          <Textarea id="program-goal-{index}" label={IepProgramFieldText.LONG_GOAL} rows={4} maxlength={LIMITS.IEP_PROGRAM_TEXT_MAX} bind:value={goal.statement} />
        </div>
        {#each goal.short_goals as short, shortIndex (short.id)}
          <section class="short-goal" aria-label="{IepProgramFieldText.SHORT_GOAL} {index + 1}.{shortIndex + 1}">
            <header class="level">
              <h4>{IepProgramFieldText.SHORT_GOAL} {index + 1}.{shortIndex + 1}</h4>
              <IconButton label="{IepProgramText.REMOVE} {IepProgramFieldText.SHORT_GOAL} {index + 1}.{shortIndex + 1}" icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => goal.short_goals.splice(shortIndex, 1)} />
            </header>
            <Textarea id="program-short-{index}-{shortIndex}" label={IepProgramFieldText.SHORT_GOAL} rows={3} maxlength={LIMITS.IEP_PROGRAM_TEXT_MAX} bind:value={short.statement} />
            {#each short.strategies as strategy, strategyIndex (strategyIndex)}
              <div class="strategy" role="group" aria-label="{IepProgramFieldText.STRATEGY} {strategyIndex + 1}">
                <header class="level">
                  <h5>{IepProgramFieldText.STRATEGY} {strategyIndex + 1}</h5>
                  <IconButton label="{IepProgramText.REMOVE} {IepProgramFieldText.STRATEGY} {index + 1}.{shortIndex + 1}.{strategyIndex + 1}" icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => short.strategies.splice(strategyIndex, 1)} />
                </header>
                <div class="fields">
                  <TextInput id="program-strategy-title-{index}-{shortIndex}-{strategyIndex}" label={IepProgramFieldText.STRATEGY_TITLE} maxlength={LIMITS.IEP_PROGRAM_LINE_MAX} showCount bind:value={strategy.title} />
                  <Textarea id="program-strategy-text-{index}-{shortIndex}-{strategyIndex}" label={IepProgramFieldText.STRATEGY_TEXT} rows={3} maxlength={LIMITS.IEP_PROGRAM_TEXT_MAX} bind:value={strategy.description} />
                </div>
              </div>
            {/each}
            {#if short.strategies.length < LIMITS.IEP_PROGRAM_STRATEGIES_MAX}
              <AddRow label={`${IepProgramText.ADD} ${IepProgramFieldText.STRATEGY}`} onclick={() => short.strategies.push(emptyStrategy())} />
            {/if}
          </section>
        {/each}
        {#if goal.short_goals.length < LIMITS.IEP_PROGRAM_SHORT_GOALS_MAX}
          <div class="indented"><AddRow label={`${IepProgramText.ADD} ${IepProgramFieldText.SHORT_GOAL}`} onclick={() => goal.short_goals.push(emptyShortGoal())} /></div>
        {/if}
      </section>
    {/each}
    {#if draft.goals.length < LIMITS.IEP_PROGRAM_GOALS_MAX && areas.length > 0}
      <AddRow label={`${IepProgramText.ADD} ${IepProgramFieldText.LONG_GOAL}`} onclick={() => draft.goals.push(emptyGoal(areas[0]!.value))} />
    {/if}
    <section class="long" aria-label={IepProgramFieldText.LEARNING}>
      <header class="level"><h3>{IepProgramFieldText.LEARNING}</h3></header>
      {#each draft.learning as item, index (index)}
        <div class="strategy" role="group" aria-label="{IepProgramFieldText.EXPECTATION} {index + 1}">
          <header class="level">
            <h5>{IepProgramFieldText.EXPECTATION} {index + 1}</h5>
            <IconButton label="{IepProgramText.REMOVE} {IepProgramFieldText.EXPECTATION} {index + 1}" icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => draft.learning.splice(index, 1)} />
          </header>
          <Textarea id="program-expectation-{index}" label={IepProgramFieldText.EXPECTATION} rows={4} maxlength={LIMITS.IEP_PROGRAM_TEXT_MAX} bind:value={item.expectation} />
          <PointsInput id="program-expectation-strategies-{index}" label={IepProgramFieldText.EXPECTATION_STRATEGIES} points={item.strategies} max={LIMITS.IEP_PROGRAM_ITEMS_MAX} pointMax={LIMITS.IEP_PROGRAM_LINE_MAX} onchange={(points) => (item.strategies = points)} />
          <PointsInput id="program-expectation-assessments-{index}" label={IepProgramFieldText.EXPECTATION_ASSESSMENTS} points={item.assessments} max={LIMITS.IEP_PROGRAM_ITEMS_MAX} pointMax={LIMITS.IEP_PROGRAM_LINE_MAX} onchange={(points) => (item.assessments = points)} />
        </div>
      {/each}
      {#if draft.learning.length < LIMITS.IEP_PROGRAM_LEARNING_MAX}
        <AddRow label={IepProgramText.ADD} onclick={() => draft.learning.push(emptyExpectation())} />
      {/if}
    </section>
  </div>
{/snippet}

<ProgramSectionCard {state} section={IepProgramSection.GOALS} {view} {edit} />

<style lang="scss">
  // The edit form: one level under the other, set apart by lines and a rail on the left, with the same room on the left at every level and
  // the icon that takes a level away at the right of its heading, the same at every level.
  .long {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .level {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  h3,
  h4,
  h5 {
    margin: 0;
    font-size: var(--text-sm);
    font-weight: 600;
  }

  h3 {
    font-size: var(--text-md);
  }

  .block {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-4);
    border-inline-start: 4px solid var(--color-primary);
    border-radius: var(--radius-md);
    background: var(--color-primary-soft);
  }

  .short-goal {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin-inline-start: var(--space-4);
    padding: var(--space-3) var(--space-4);
    border-inline-start: 3px solid var(--color-border-strong);
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);
  }

  // The row that adds a short term goal sits in line with the short term goals.
  .indented {
    margin-inline-start: var(--space-4);
  }

  // Heading and text one under the other, the same width, as in the other sections.
  .fields {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .strategy {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding-top: var(--space-3);
    border-top: 1px solid var(--color-border-subtle);
  }

  .goal {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  // The long term goal is the point of the section: its words on the soft block the plan uses, the short term goals under it.
  .words {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-3) var(--space-4);
    border-inline-start: 4px solid var(--color-primary);
    border-radius: var(--radius-md);
    background: var(--color-primary-soft);
  }

  .kicker {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 700;
  }

  .tag {
    padding: 0 var(--space-2);
    border-radius: var(--radius-sm);
    background: var(--color-primary);
    color: var(--color-text-inverse);
    line-height: 1.5rem;
  }

  .sentence {
    @include goal-sentence;
  }

  .shorts {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin: 0;
    padding: 0 0 0 var(--space-4);
    list-style: none;
  }

  .shorts > li {
    display: grid;
    grid-template-columns: 2.5rem minmax(0, 1fr);
    gap: var(--space-3);
  }

  .short-number {
    color: var(--color-primary);
    font-size: var(--text-sm);
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }

  .short {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .short-text {
    margin: 0;
    font-size: var(--text-sm);
    line-height: 1.6;
    overflow-wrap: anywhere;
  }

  summary {
    color: var(--color-primary);
    font-size: var(--text-sm);
    font-weight: 600;
    cursor: pointer;
  }

  .strategies {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: var(--space-2) 0 0;
    padding: 0;
    list-style: none;
    font-size: var(--text-sm);

    li {
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
    }

    span {
      color: var(--color-text-muted);
      line-height: 1.6;
    }
  }
</style>
