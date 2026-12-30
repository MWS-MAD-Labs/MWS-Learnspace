<script lang="ts">
  import { Plus, Trash2 } from "@lucide/svelte";
  import { tick } from "svelte";
  import { ActionsMenu, AddButton, Button, EmptyState, IconButton, Select, Table, TabList, Textarea } from "#lib/components/ui/index.ts";
  import { IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";
  import { IepCatalogKind, IepProgramSection } from "#lib/constants/iep-program.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonSize, ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import type { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import { LEARNING_TAB, canEditSection, goalTabs, goalsToFinish, shortGoalColumns } from "#lib/utils/iep-program.ts";
  import type { IepProgramContent } from "#lib/validation/iep-program.ts";
  import LearningPanel from "./LearningPanel.svelte";
  import ProgramSectionCard from "./ProgramSectionCard.svelte";
  import ShortGoalForm from "./ShortGoalForm.svelte";

  // The annual goals, one long term goal at a time under a tab, then the learning expectations under the last one. Read, a goal has the
  // table of its short term goals as the school's document has it; edited, each level is written inside the one it belongs to.
  let { state }: { state: IepProgramState } = $props();

  const TABS = "program-goals";
  const saved = $derived(state.program!.content.GOALS);
  const draft = $derived(state.draft as IepProgramContent["GOALS"]);
  const editing = $derived(state.editing === IepProgramSection.GOALS);
  const shown = $derived(editing && draft ? draft : saved);
  const picked = $derived(Math.min(state.goal, Math.max(shown.goals.length - 1, 0)));
  const tab = $derived(state.onLearning ? LEARNING_TAB : String(picked));
  const areas = $derived(state.options(IepCatalogKind.PERFORMANCE_AREA, draft?.goals.map((goal) => goal.area) ?? []).map((option) => ({ value: option.value, label: option.label })));
  const firstArea = $derived(state.options(IepCatalogKind.PERFORMANCE_AREA)[0]?.value ?? "");
  const mayEdit = $derived(canEditSection(state.program!, IepProgramSection.GOALS) && state.editing === null);
  const columns = $derived(shortGoalColumns(mayEdit));

  const focus = async (id: () => string) => {
    await tick();
    document.getElementById(id())?.focus();
  };
  const addLongGoal = () => {
    state.addLongGoal(firstArea);
    void focus(() => `program-goal-${state.goal}`);
  };
  const addShortGoal = () => {
    state.addShortGoal();
    void focus(() => `program-short-${state.goal}-${state.openShort}-text`);
  };
</script>

{#snippet addGoal(variant: ButtonVariant)}
  <Button label={IepProgramText.ADD_LONG_GOAL} {variant} size={ButtonSize.COMPACT} leading={Plus} disabled={firstArea === "" || shown.goals.length >= LIMITS.IEP_PROGRAM_GOALS_MAX} title={firstArea === "" ? IepProgramText.NO_AREA : undefined} onclick={addLongGoal} />
{/snippet}

{#snippet tabs()}
  <div class="tab-bar">
    <TabList id={TABS} label={IepProgramText.GOAL_TABS} tabs={goalTabs(shown, editing, `${TABS}-panel`)} value={tab} onchange={(next) => (next === LEARNING_TAB ? state.pickLearning() : state.pickGoal(Number(next)))} />
    {#if editing && !state.onLearning && shown.goals.length > 0}<div class="add">{@render addGoal(ButtonVariant.OUTLINE)}</div>{/if}
  </div>
{/snippet}

{#snippet view()}
  {@render tabs()}
  <div class="panel" role="tabpanel" id="{TABS}-panel" aria-labelledby="{TABS}-{tab}">
    {#if state.onLearning}
      <LearningPanel items={saved.learning} />
    {:else if saved.goals[picked]}
      {@const goal = saved.goals[picked]}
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
                  { label: IepProgramText.EDIT, action: () => state.editShortGoal(index) },
                  { label: IepProgramText.REMOVE, action: () => void state.removeShortGoal(picked, index) },
                ]}
              />
            {/if}
          {/snippet}
        </Table>
      {/if}
    {:else}
      <p class="muted">{IepProgramText.NOTHING_YET}</p>
    {/if}
  </div>
{/snippet}

{#snippet edit()}
  {@render tabs()}
  <div class="panel" role="tabpanel" id="{TABS}-panel" aria-labelledby="{TABS}-{tab}">
    {#if state.onLearning}
      <LearningPanel bind:items={draft.learning} editing />
    {:else if draft.goals[picked]}
      {@const goal = draft.goals[picked]}
      {@const name = `${IepProgramFieldText.LONG_GOAL} ${picked + 1}`}
      <div class="level">
        <h3>{name}</h3>
        <IconButton label="{IepProgramText.REMOVE} {name}" icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => state.removeGoal(picked)} />
      </div>
      <div class="area"><Select id="program-goal-area-{picked}" label={IepProgramFieldText.AREA} options={areas} value={goal.area} onchange={(value) => (goal.area = value)} /></div>
      <Textarea id="program-goal-{picked}" label={IepProgramFieldText.LONG_GOAL_TEXT} rows={3} maxlength={LIMITS.IEP_PROGRAM_TEXT_MAX} bind:value={goal.statement} />
      <div class="level">
        <p class="title">{IepProgramFieldText.SHORT_GOALS_OF} {IepProgramFieldText.GOAL} {picked + 1} <span class="count">{goal.short_goals.length}/{LIMITS.IEP_PROGRAM_SHORT_GOALS_MAX}</span></p>
        <AddButton label={IepProgramText.ADD_SHORT_GOAL} size={ButtonSize.COMPACT} disabled={goal.short_goals.length >= LIMITS.IEP_PROGRAM_SHORT_GOALS_MAX} onclick={addShortGoal} />
      </div>
      {#if goal.short_goals.length > 0}
        <div class="list">
          {#each goal.short_goals as short, index (short.id)}
            <ShortGoalForm {state} bind:short={goal.short_goals[index]!} {index} />
          {/each}
        </div>
      {/if}
    {:else}
      <EmptyState title={IepProgramText.NO_GOAL_TITLE} message={firstArea === "" ? IepProgramText.NO_AREA : IepProgramText.NO_GOAL_MESSAGE}>
        {#snippet action()}{@render addGoal(ButtonVariant.DEFAULT)}{/snippet}
      </EmptyState>
    {/if}
  </div>
{/snippet}

<ProgramSectionCard {state} section={IepProgramSection.GOALS} {view} {edit} unfinished={editing && draft ? goalsToFinish(draft) : undefined} />

<style lang="scss">
  // One line under the tabs and the button beside them.
  .tab-bar {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--space-4);
    border-bottom: 1px solid var(--color-border-subtle);

    :global(.tabs) {
      min-width: 0;
      border-bottom: 0;
    }
  }

  .add {
    flex: none;
    padding-bottom: var(--space-2);
  }

  @media (max-width: 40rem) {
    .tab-bar {
      flex-direction: column-reverse;
      gap: var(--space-1);

      :global(.tabs) {
        align-self: stretch;
        gap: var(--space-4);
      }
    }
  }

  .panel {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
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

  // A short term goal starts on the line of the first of its strategies.
  .panel :global(td) {
    vertical-align: top;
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

  .level {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  h3,
  .title {
    margin: 0;
    font-size: var(--text-sm);
    font-weight: 600;
  }

  h3 {
    font-size: var(--text-md);
  }

  .count {
    margin-inline-start: var(--space-2);
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 400;
  }

  .area {
    max-width: 24rem;
  }

  .list {
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
  }
</style>
