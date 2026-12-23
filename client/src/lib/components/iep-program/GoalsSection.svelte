<script lang="ts">
  import { Trash2 } from "@lucide/svelte";
  import { ActionsMenu, IconButton, PointsInput, Select, Table, Textarea, TextInput } from "#lib/components/ui/index.ts";
  import { IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";
  import { IepCatalogKind, IepProgramSection } from "#lib/constants/iep-program.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import type { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import { canEditSection, emptyExpectation, emptyStrategy, goalTabLabel, shortGoalColumns } from "#lib/utils/iep-program.ts";
  import type { IepProgramContent } from "#lib/validation/iep-program.ts";
  import AddRow from "./AddRow.svelte";
  import ProgramSectionCard from "./ProgramSectionCard.svelte";

  // The annual goals, one long term goal at a time under a row of tabs, each with the table of its short term goals and their strategies
  // as the school's document has it, every word shown. The goal picked is the one edited.
  let { state }: { state: IepProgramState } = $props();

  const saved = $derived(state.program!.content.GOALS);
  const draft = $derived(state.draft as IepProgramContent["GOALS"]);
  const editing = $derived(state.editing === IepProgramSection.GOALS);
  const goals = $derived(editing && draft ? draft.goals : saved.goals);
  const picked = $derived(Math.min(state.goal, Math.max(goals.length - 1, 0)));
  const areas = $derived(state.options(IepCatalogKind.PERFORMANCE_AREA, draft?.goals.map((goal) => goal.area) ?? []).map((option) => ({ value: option.value, label: option.label })));
  const firstArea = $derived(state.options(IepCatalogKind.PERFORMANCE_AREA)[0]?.value ?? "");
  const mayEdit = $derived(canEditSection(state.program!, IepProgramSection.GOALS) && state.editing === null);
  const columns = $derived(shortGoalColumns(mayEdit));
  const more = $derived([
    ...(goals.length < LIMITS.IEP_PROGRAM_GOALS_MAX && firstArea !== "" ? [{ label: IepProgramText.ADD_LONG_GOAL, action: () => state.addLongGoal(firstArea) }] : []),
    ...(goals.length > 0 && (goals[picked]?.short_goals.length ?? 0) < LIMITS.IEP_PROGRAM_SHORT_GOALS_MAX ? [{ label: IepProgramText.ADD_SHORT_GOAL, action: () => state.addShortGoal() }] : []),
  ]);
</script>

{#snippet tabs()}
  {#if goals.length > 1}
    <div class="goal-tabs" role="tablist" aria-label={IepProgramText.GOAL_TABS}>
      {#each goals as goal, index (goal.id)}
        <button type="button" role="tab" class="goal-tab" aria-selected={index === picked} onclick={() => state.pickGoal(index)}>{goalTabLabel(goal, index)}</button>
      {/each}
    </div>
  {/if}
{/snippet}

{#snippet view()}
  {#if saved.goals.length === 0}<p class="muted">{IepProgramText.NOTHING_YET}</p>{/if}
  {@render tabs()}
  {#if saved.goals[picked]}
    {@const goal = saved.goals[picked]}
    <article class="goal" aria-label={goalTabLabel(goal, picked)}>
      <div class="long">
        <p class="kicker">{IepProgramFieldText.LONG_GOAL} {goal.number} · {goal.area}</p>
        <p class="sentence">{goal.statement}</p>
      </div>
      {#if goal.short_goals.length > 0}
        <Table {columns} rows={goal.short_goals} rowKey={(short) => short.id} caption="{IepProgramFieldText.SHORT_GOAL} {goal.number}">
          {#snippet cell(short, column, index)}
            {#if column.key === "number"}
              <span class="short-number">{short.number}</span>
            {:else if column.key === "statement"}
              <span class="text">{short.statement}</span>
            {:else if column.key === "strategies"}
              {#if short.strategies.length > 0}
                <ul class="strategies">
                  {#each short.strategies as strategy, strategyIndex (strategyIndex)}
                    <li><strong>{strategy.title}</strong><span>{strategy.description}</span></li>
                  {/each}
                </ul>
              {/if}
            {:else}
              <ActionsMenu
                id="program-short-actions-{short.id}"
                label="{IepProgramText.SHORT_GOAL_ACTIONS} {short.number}"
                items={[
                  { label: IepProgramText.EDIT, action: () => state.edit(IepProgramSection.GOALS) },
                  { label: IepProgramText.REMOVE, action: () => void state.removeShortGoal(picked, index) },
                ]}
              />
            {/if}
          {/snippet}
        </Table>
      {/if}
    </article>
  {/if}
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
    {@render tabs()}
    {#if draft.goals[picked]}
      {@const goal = draft.goals[picked]}
      {@const index = picked}
      <section class="long-form" aria-label="{IepProgramFieldText.LONG_GOAL} {index + 1}">
        <header class="level">
          <h3>{IepProgramFieldText.LONG_GOAL} {index + 1}</h3>
          <IconButton label="{IepProgramText.REMOVE} {IepProgramFieldText.LONG_GOAL} {index + 1}" icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => state.removeGoal(index)} />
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
            <Textarea id="program-short-{index}-{shortIndex}" label={IepProgramFieldText.SHORT_GOAL} rows={3} maxlength={LIMITS.IEP_PROGRAM_SHORT_GOAL_MAX} bind:value={short.statement} />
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
      </section>
    {/if}
    <section class="long-form" aria-label={IepProgramFieldText.LEARNING}>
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

<ProgramSectionCard {state} section={IepProgramSection.GOALS} {view} {edit} {more} />

<style lang="scss">
  .stack {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  // The long term goals as a row of tabs, the one picked underlined as the tabs of a page are.
  .goal-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-5);
    border-bottom: 1px solid var(--color-border-subtle);
  }

  .goal-tab {
    position: relative;
    min-height: 2.5rem;
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-text-muted);
    font: inherit;
    font-size: var(--text-sm);
    font-weight: 500;
    cursor: pointer;

    &:hover {
      color: var(--color-text);
    }

    &:focus-visible {
      @include focus-ring;
    }

    &[aria-selected="true"] {
      color: var(--color-text);

      &::after {
        position: absolute;
        right: 0;
        bottom: -1px;
        left: 0;
        height: 2px;
        background: var(--color-primary);
        content: "";
      }
    }
  }

  .goal {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  // The long term goal over its table, every word of it, on the soft colour of the header of the table.
  .long {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);
  }

  .kicker {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .sentence {
    @include goal-sentence;
  }

  .short-number {
    color: var(--color-primary);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .text {
    line-height: 1.6;
    overflow-wrap: anywhere;
  }

  .strategies {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;

    li {
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
    }

    strong {
      color: var(--color-text);
    }

    span {
      line-height: 1.6;
      overflow-wrap: anywhere;
    }
  }

  // The edit form: one level under the other, set apart by lines and a rail on the left.
  .long-form {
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
</style>
