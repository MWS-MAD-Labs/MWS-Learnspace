<script lang="ts">
  import { ListPopover, Table } from "#lib/components/ui/index.ts";
  import { IepPlanBoardText, IepWeeklySectionText } from "#lib/constants/copy.ts";
  import type { TableColumn } from "#lib/constants/ui.ts";
  import { weekOfMonth } from "#lib/utils/iep-evidence.ts";
  import { carriedGoals } from "#lib/utils/iep-plan-board.ts";
  import type { IepPlanBoardRow } from "#lib/validation/iep.ts";
  import ClampedText from "./ClampedText.svelte";

  // The goals of earlier weeks that are not achieved yet and go on this week: read only, they are written once and scored again each week.
  let { rows, week }: { rows: readonly IepPlanBoardRow[]; week: string | null } = $props();

  const goals = $derived(carriedGoals(rows, week));
  const LABEL_WIDTH = "9rem";
  // A column for each goal and a row for each thing about it, as the goals written for the week are read.
  const columns = $derived<readonly TableColumn[]>([
    { key: "field", label: IepWeeklySectionText.COL_FIELD, width: LABEL_WIDTH },
    ...goals.map((goal, index) => ({ key: goal.key, label: `${IepWeeklySectionText.GOAL_NAME} ${index + 1}` })),
  ]);
  const fields = [
    { key: "goal", label: IepWeeklySectionText.COL_GOAL },
    { key: "strategy", label: IepWeeklySectionText.COL_STRATEGY },
    { key: "since", label: IepPlanBoardText.CARRIED_SINCE },
    { key: "students", label: IepPlanBoardText.CARRIED_STUDENTS },
  ] as const;
</script>

{#if goals.length > 0}
  <div class="carried">
    <Table {columns} rows={fields} rowKey={(field) => field.key} caption={IepPlanBoardText.CARRIED_TITLE} stackOnMobile={false} stickyFirst>
      {#snippet cell(field, column)}
        {@const goal = goals.find((item) => item.key === column.key)}
        {#if column.key === "field"}
          <strong>{field.label}</strong>
        {:else if !goal}
          {IepWeeklySectionText.NOTHING}
        {:else if field.key === "goal"}
          <ClampedText text={goal.goal_text} lines={5} wide />
        {:else if field.key === "strategy"}
          <ClampedText text={goal.strategy_support} lines={5} wide />
        {:else if field.key === "since"}
          {IepPlanBoardText.CARRIED_WEEK} {weekOfMonth(goal.since)}
        {:else}
          <ListPopover id="carried-{goal.key}" label={String(goal.students.length)} dialogLabel="{IepPlanBoardText.CARRIED_STUDENTS}: {IepPlanBoardText.CARRIED_TITLE}" groups={[{ items: goal.students.map((student) => ({ label: student.full_name })) }]} />
        {/if}
      {/snippet}
    </Table>
    <p class="note">{IepPlanBoardText.CARRIED_NOTE}</p>
  </div>
{/if}

<style lang="scss">
  .carried {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .note {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
