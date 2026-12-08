<script lang="ts">
  import { Table } from "#lib/components/ui/index.ts";
  import { IepWeeklySectionText } from "#lib/constants/copy.ts";
  import type { TableColumn } from "#lib/constants/ui.ts";
  import { weeklyGoalRows } from "#lib/utils/iep-evidence.ts";
  import type { Evidence } from "#lib/validation/iep-evidence.ts";
  import ClampedText from "./ClampedText.svelte";

  // The week as it was written in the Plan tab, to read: a table of the goals with their score and outcome, and a table of the notes of the week.
  let { evidence }: { evidence: Evidence } = $props();

  const T = IepWeeklySectionText;
  const LABEL_WIDTH = "9rem";
  const noteColumns: readonly TableColumn[] = [
    { key: "field", label: T.COL_FIELD, width: LABEL_WIDTH },
    { key: "value", label: T.COL_VALUE },
  ];
  const rows = $derived(weeklyGoalRows(evidence));
  // A row for each goal and a column for each thing written about it; many goals only make the table longer.
  const SMALL = "6rem";
  const goalColumns: readonly TableColumn[] = [
    { key: "number", label: T.GOAL_NAME, width: LABEL_WIDTH },
    { key: "goal", label: T.COL_GOAL },
    { key: "strategy", label: T.COL_STRATEGY },
    { key: "score", label: T.COL_SCORE, width: SMALL },
    { key: "outcome", label: T.COL_OUTCOME },
    { key: "achieved", label: T.COL_ACHIEVED, width: SMALL },
  ];
  const text = (value: string | null | undefined) => (value && value.trim() !== "" ? value : T.NOTHING);
  const notes = $derived([
    { key: "strengths", label: T.STRENGTHS, value: evidence.strengths },
    { key: "challenges", label: T.CHALLENGES, value: evidence.challenges },
    { key: "special", label: T.SPECIAL_NOTE, value: evidence.special_note },
    { key: "home", label: T.HOME_SCHOOL, value: "" },
  ]);
</script>

<div class="tables">
  <Table columns={goalColumns} {rows} rowKey={(row) => row.key} caption={T.COL_GOAL} stackOnMobile={false} stickyFirst>
    {#snippet cell(row, column)}
      {#if column.key === "number"}
        <strong>{T.GOAL_NAME} {row.number ?? rows.indexOf(row) + 1}</strong>
      {:else if column.key === "score"}
        {row.score ?? T.NOTHING}
      {:else if column.key === "achieved"}
        {row.achieved ? T.YES : T.NO}
      {:else}
        <ClampedText text={text(column.key === "goal" ? row.goal : column.key === "strategy" ? row.strategy : row.outcome)} lines={5} wide />
      {/if}
    {/snippet}
  </Table>

  <Table columns={noteColumns} rows={notes} rowKey={(row) => row.key} caption={T.NOTES} stackOnMobile={false} stickyFirst>
    {#snippet cell(row, column)}
      {#if column.key === "field"}
        <strong>{row.label}</strong>
      {:else if row.key === "home"}
        {#if evidence.home_school_points.length > 0}
          <ul>
            {#each evidence.home_school_points as point, index (index)}<li>{point}</li>{/each}
          </ul>
        {:else}
          {T.NOTHING}
        {/if}
      {:else}
        <ClampedText text={text(row.value)} lines={5} wide />
      {/if}
    {/snippet}
  </Table>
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
