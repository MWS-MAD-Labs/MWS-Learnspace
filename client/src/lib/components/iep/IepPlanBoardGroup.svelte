<script lang="ts">
  import { Plus, Trash2 } from "@lucide/svelte";
  import { IconButton, MultiSelect } from "#lib/components/ui/index.ts";
  import { IepFormText, IepPlanBoardText } from "#lib/constants/copy.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import type { IepPlanBoardState } from "#lib/stores/iep-plan-board.svelte.ts";
  import { goalFormErrors } from "#lib/utils/iep.ts";
  import { canAddBoardGoal, groupNumbering, type BoardGroup } from "#lib/utils/iep-plan-board.ts";
  import LongPointsInput from "./LongPointsInput.svelte";

  // One group of the plan of the month: who follows its goals (everyone not named, or the students chosen) and the goals themselves.
  let { board, group, title, editing = false }: { board: IepPlanBoardState; group: BoardGroup; title: string; editing?: boolean } = $props();

  // The goals are called by the number the student has for them in every week, so the first one carries on from the goals they had.
  const numbering = $derived(groupNumbering(group, board.rows, board.groups, board.saved.find((info) => board.editing !== null && info.id === board.editing.id) ?? null));
  const options = $derived(board.available(group.key).map((row) => ({ value: row.student.id, label: row.student.full_name })));
</script>

<section class="group" aria-label={title}>
  <header class="head">
    <h3>{title}</h3>
    <div class="tools">
      {#if canAddBoardGoal(group)}<IconButton label={IepPlanBoardText.ADD_GOAL} icon={Plus} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => board.addGoal(group.key)} />{/if}
      {#if !group.is_rest && !editing && board.canRemoveGroup}<IconButton label={IepPlanBoardText.REMOVE_GROUP} icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => board.removeGroup(group.key)} />{/if}
    </div>
  </header>
  {#if group.is_rest && !editing}
    <p class="note">{board.restCount(group.key)} {IepPlanBoardText.REST_NOTE}</p>
  {:else}
    <MultiSelect
      id="plan-board-{group.key}-students"
      label={IepPlanBoardText.STUDENTS}
      placeholder={IepPlanBoardText.PICK_STUDENTS}
      manyLabel={IepPlanBoardText.STUDENTS}
      {options}
      values={group.student_ids}
      onchange={(values) => board.setStudents(group.key, values)}
    />
  {/if}
  {#if numbering.differs}<p class="note">{IepPlanBoardText.NUMBERS_DIFFER}</p>{/if}
  {#each group.goals as goal, index (goal.key)}
    {@const written = goal.form.goal_points.some((point) => point !== "") || goal.form.strategy_points.some((point) => point !== "")}
    {@const errors = written ? goalFormErrors(goal.form) : {}}
    <div class="goal">
      <div class="goal-head">
        <h4>{IepFormText.GOAL_LABEL} {numbering.start + index}</h4>
        {#if group.goals.length > 1}<IconButton label="{IepPlanBoardText.REMOVE_GOAL} {index + 1}" icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => board.removeGoal(group.key, goal.key)} />{/if}
      </div>
      <LongPointsInput id="plan-board-{goal.key}-goal" label={IepFormText.GOAL_LABEL} points={goal.form.goal_points} error={errors.goal_points} onchange={(points) => board.setPoints(group.key, goal.key, "goal_points", points)} />
      <LongPointsInput id="plan-board-{goal.key}-strategy" label={IepFormText.STRATEGY_LABEL} points={goal.form.strategy_points} error={errors.strategy_points} onchange={(points) => board.setPoints(group.key, goal.key, "strategy_points", points)} />
    </div>
  {/each}
</section>

<style lang="scss">
  .group {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
  }

  .head,
  .goal-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .tools {
    display: flex;
    align-items: center;
    gap: var(--space-1);
  }

  h3 {
    margin: 0;
    color: var(--color-primary);
    font-family: var(--font-heading);
    font-size: var(--text-md);
  }

  h4 {
    margin: 0;
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .goal {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding-top: var(--space-3);
    border-top: 1px solid var(--color-border-subtle);
  }

  .note {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
