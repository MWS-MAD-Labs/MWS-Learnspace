<script lang="ts">
  import { Table } from "#lib/components/ui/index.ts";
  import { IepMonthSectionText, IepWeeklySectionText } from "#lib/constants/copy.ts";
  import type { TableColumn } from "#lib/constants/ui.ts";
  import { scoreName } from "#lib/utils/iep-evidence.ts";
  import { monthFieldRows, type MonthGoalRow, type MonthWeekTab } from "#lib/utils/iep-month.ts";
  import ClampedText from "./ClampedText.svelte";

  // The month as the week is read: what is written on the left and its words on the right, each goal under the one before, then a table of notes for each week.
  type Column = { key: string; label: string; title: string };
  let { goals, columns, tabs }: { goals: readonly MonthGoalRow[]; columns: readonly Column[]; tabs: readonly MonthWeekTab[] } = $props();

  const T = IepWeeklySectionText;
  const M = IepMonthSectionText;
  const LABEL_WIDTH = "9rem";
  const fields = $derived(monthFieldRows(goals, columns));
  const goalColumns: readonly TableColumn[] = [
    { key: "field", label: T.COL_FIELD, width: LABEL_WIDTH },
    { key: "value", label: M.MONTH_COLUMN },
  ];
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
</script>

<div class="tables">
  {#if goals.length > 0}
    <Table columns={goalColumns} rows={fields} rowKey={(field) => field.key} rowClass={(field) => (field.start ? "start" : undefined)} caption={T.COL_GOAL} stackOnMobile={false} stickyFirst>
      {#snippet cell(field, column)}
        {#if column.key === "field"}
          <strong title={field.title}>{field.label}</strong>
        {:else if field.kind === "score"}
          {scoreText(field.score)}
        {:else if field.kind === "achieved"}
          {field.achieved ? T.YES : T.NO}
        {:else}
          <ClampedText text={text(field.text)} lines={5} wide />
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
  // Each goal begins under a heavier line, so one goal is not read as part of another.
  :global(tr.start > td),
  :global(tr.start > th) {
    border-top: 2px solid var(--color-border);
  }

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
