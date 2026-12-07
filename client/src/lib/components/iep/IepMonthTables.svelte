<script lang="ts">
  import { Table } from "#lib/components/ui/index.ts";
  import { IepMonthSectionText, IepWeeklySectionText } from "#lib/constants/copy.ts";
  import type { TableColumn } from "#lib/constants/ui.ts";
  import { scoreName } from "#lib/utils/iep-evidence.ts";
  import type { MonthGoalRow, MonthWeekTab } from "#lib/utils/iep-month.ts";
  import ClampedText from "./ClampedText.svelte";

  // The month as the week is read: a column for each goal and a row for each thing written about it, then a table of notes for each week.
  type Column = { key: string; label: string; title: string };
  let { goals, columns, tabs }: { goals: readonly MonthGoalRow[]; columns: readonly Column[]; tabs: readonly MonthWeekTab[] } = $props();

  const T = IepWeeklySectionText;
  const M = IepMonthSectionText;
  const LABEL_WIDTH = "9rem";
  type Field = { key: string; label: string; title?: string };
  const fields = $derived<readonly Field[]>([
    { key: "goal", label: T.COL_GOAL },
    { key: "strategy", label: T.COL_STRATEGY },
    ...columns.map((column) => ({ key: `week:${column.key}`, label: `${T.COL_SCORE} ${column.label}`, title: column.title })),
    { key: "month", label: M.MONTH_SCORE },
    { key: "first", label: M.FIRST_WEEK },
    { key: "latest", label: M.LATEST_WEEK },
    { key: "achieved", label: T.COL_ACHIEVED },
  ]);
  const goalColumns = $derived<readonly TableColumn[]>([
    { key: "field", label: T.COL_FIELD, width: LABEL_WIDTH },
    ...goals.map((goal) => ({ key: goal.id, label: `${T.GOAL_NAME} ${goal.number}` })),
  ]);
  const noteColumns: readonly TableColumn[] = [
    { key: "field", label: T.COL_FIELD, width: LABEL_WIDTH },
    { key: "value", label: T.COL_VALUE },
  ];
  const text = (value: string | null | undefined) => (value && value.trim() !== "" ? value : T.NOTHING);
  const noteRows = (tab: MonthWeekTab) => [
    { key: "strengths", label: T.STRENGTHS, value: tab.strengths },
    { key: "challenges", label: T.CHALLENGES, value: tab.challenges },
    { key: "special", label: T.SPECIAL_NOTE, value: tab.special_note },
    { key: "home", label: T.HOME_SCHOOL, value: "" },
  ];
  const scoreText = (score: number | undefined) => (score === undefined ? T.NOTHING : `${score}/5 ${scoreName(score)}`);
  const body = (goal: MonthGoalRow, key: string): string => {
    if (key === "goal") return goal.text;
    if (key === "strategy") return goal.latest.strategy_support;
    if (key === "first") return goal.first.response_outcome;
    if (key === "latest") return goal.latest.response_outcome;
    return "";
  };
</script>

<div class="tables">
  {#if goals.length > 0}
    <Table columns={goalColumns} rows={fields} rowKey={(field) => field.key} caption={T.COL_GOAL} stackOnMobile={false} stickyFirst>
      {#snippet cell(field, column)}
        {@const goal = goals.find((item) => item.id === column.key)}
        {#if column.key === "field"}
          <strong title={field.title}>{field.label}</strong>
        {:else if !goal}
          {T.NOTHING}
        {:else if field.key.startsWith("week:")}
          {scoreText(goal.byWeek[field.key.slice(5)])}
        {:else if field.key === "month"}
          {scoreText(goal.latest.score)}
        {:else if field.key === "achieved"}
          {goal.achieved ? T.YES : T.NO}
        {:else}
          <ClampedText text={text(body(goal, field.key))} lines={5} wide />
        {/if}
      {/snippet}
    </Table>
  {/if}

  {#each tabs as tab (tab.week)}
    <Table columns={noteColumns} rows={noteRows(tab)} rowKey={(row) => row.key} caption="{M.NOTES}: {tab.label}" stackOnMobile={false} stickyFirst>
      {#snippet cell(row, column)}
        {#if column.key === "field"}
          <strong>{row.label}</strong>
        {:else if row.key === "home"}
          {#if tab.home.length > 0}
            <ul>
              {#each tab.home as point, index (index)}<li>{point}</li>{/each}
            </ul>
          {:else}
            {T.NOTHING}
          {/if}
        {:else}
          <ClampedText text={text(row.value)} lines={5} wide />
        {/if}
      {/snippet}
    </Table>
  {/each}
</div>

<style lang="scss">
  ul {
    margin: 0;
    padding-left: var(--space-4);
  }

  .tables {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
</style>
