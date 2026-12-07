<script lang="ts">
  import { ListPopover, Table } from "#lib/components/ui/index.ts";
  import { IepWeekNarrativeText } from "#lib/constants/copy.ts";
  import { NARRATIVE_COLUMNS, type NarrativeSavedRow } from "#lib/utils/iep-week-narrative.ts";
  import ClampedText from "./ClampedText.svelte";

  // The words written for the week, a row for each group, read whole.
  let { rows }: { rows: readonly NarrativeSavedRow[] } = $props();
  const text = (value: string | null) => (value && value.trim() !== "" ? value : IepWeekNarrativeText.NOTHING);
</script>

<Table columns={NARRATIVE_COLUMNS} {rows} rowKey={(row) => row.key} caption={IepWeekNarrativeText.CAPTION}>
  {#snippet cell(row, column)}
    {#if column.key === "group"}
      {row.title}
    {:else if column.key === "students"}
      <ListPopover id="outcome-{row.key}" label={String(row.students.length)} dialogLabel="{IepWeekNarrativeText.STUDENTS_OF} {row.title}" groups={[{ items: row.students.map((name) => ({ label: name })) }]} />
    {:else if column.key === "home"}
      {#if row.group.home_school_points.length > 0}
        <ListPopover id="outcome-home-{row.key}" label={String(row.group.home_school_points.length)} dialogLabel="{IepWeekNarrativeText.COL_HOME} {row.title}" groups={[{ items: row.group.home_school_points.map((point) => ({ label: point })) }]} />
      {:else}
        {IepWeekNarrativeText.NOTHING}
      {/if}
    {:else}
      {@const value = column.key === "outcome" ? row.group.response_outcome : column.key === "strengths" ? row.group.strengths : column.key === "challenges" ? row.group.challenges : row.group.special_note}
      <ClampedText text={text(value)} lines={3} />
    {/if}
  {/snippet}
</Table>
