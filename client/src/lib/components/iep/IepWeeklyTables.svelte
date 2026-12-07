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
  type GoalField = { key: "goal" | "strategy" | "score" | "outcome" | "achieved"; label: string };
  const goalFields: readonly GoalField[] = [
    { key: "goal", label: T.COL_GOAL },
    { key: "strategy", label: T.COL_STRATEGY },
    { key: "score", label: T.COL_SCORE },
    { key: "outcome", label: T.COL_OUTCOME },
    { key: "achieved", label: T.COL_ACHIEVED },
  ];
  const LABEL_WIDTH = "9rem";
  const noteColumns: readonly TableColumn[] = [
    { key: "field", label: T.COL_FIELD, width: LABEL_WIDTH },
    { key: "value", label: T.COL_VALUE },
  ];
  const rows = $derived(weeklyGoalRows(evidence));
  // A column for each goal and a row for each thing written about it, as the outcome of the week is read.
  const goalColumns = $derived<readonly TableColumn[]>([
    { key: "field", label: T.COL_FIELD, width: LABEL_WIDTH },
    ...rows.map((row, index) => ({ key: row.key, label: `${T.GOAL_NAME} ${row.number ?? index + 1}` })),
  ]);
  const text = (value: string | null | undefined) => (value && value.trim() !== "" ? value : T.NOTHING);
  const notes = $derived([
    { key: "strengths", label: T.STRENGTHS, value: evidence.strengths },
    { key: "challenges", label: T.CHALLENGES, value: evidence.challenges },
    { key: "special", label: T.SPECIAL_NOTE, value: evidence.special_note },
    { key: "home", label: T.HOME_SCHOOL, value: "" },
  ]);
</script>

<div class="tables">
  <Table columns={goalColumns} rows={goalFields} rowKey={(field) => field.key} caption={T.COL_GOAL} stackOnMobile={false} stickyFirst>
    {#snippet cell(field, column)}
      {@const row = rows.find((item) => item.key === column.key)}
      {#if column.key === "field"}
        <strong>{field.label}</strong>
      {:else if !row}
        {T.NOTHING}
      {:else if field.key === "score"}
        {row.score ?? T.NOTHING}
      {:else if field.key === "achieved"}
        {row.achieved ? T.YES : T.NO}
      {:else}
        <ClampedText text={text(field.key === "goal" ? row.goal : field.key === "strategy" ? row.strategy : row.outcome)} lines={5} wide />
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
