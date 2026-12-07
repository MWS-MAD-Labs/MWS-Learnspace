<script lang="ts">
  import { ListPopover, Table } from "#lib/components/ui/index.ts";
  import { IepWeekNarrativeText } from "#lib/constants/copy.ts";
  import { NARRATIVE_FIELDS, narrativeColumns, type NarrativeSavedRow } from "#lib/utils/iep-week-narrative.ts";
  import ClampedText from "./ClampedText.svelte";

  // The words written for the week, a column for each group and a row for each thing written; the texts fill the width.
  let { rows }: { rows: readonly NarrativeSavedRow[] } = $props();
  const columns = $derived(narrativeColumns(rows));
  const text = (value: string | null) => (value && value.trim() !== "" ? value : IepWeekNarrativeText.NOTHING);
</script>

<Table {columns} rows={NARRATIVE_FIELDS} rowKey={(field) => field.key} caption={IepWeekNarrativeText.CAPTION} stackOnMobile={false} stickyFirst>
  {#snippet cell(field, column)}
    {@const row = rows.find((item) => item.key === column.key)}
    {#if column.key === "field"}
      <strong>{field.label}</strong>
    {:else if !row}
      {IepWeekNarrativeText.NOTHING}
    {:else if field.key === "students"}
      <ListPopover id="outcome-{row.key}" label={String(row.students.length)} dialogLabel="{IepWeekNarrativeText.STUDENTS_OF} {row.title}" groups={[{ items: row.students.map((name) => ({ label: name })) }]} />
    {:else if field.key === "home"}
      {#if row.group.home_school_points.length > 0}
        <ul>
          {#each row.group.home_school_points as point, index (index)}<li>{point}</li>{/each}
        </ul>
      {:else}
        {IepWeekNarrativeText.NOTHING}
      {/if}
    {:else}
      {@const value = field.key === "outcome" ? row.group.response_outcome : field.key === "strengths" ? row.group.strengths : field.key === "challenges" ? row.group.challenges : row.group.special_note}
      <ClampedText text={text(value)} lines={5} wide />
    {/if}
  {/snippet}
</Table>

<style lang="scss">
  ul {
    margin: 0;
    padding-left: var(--space-4);
  }
</style>
