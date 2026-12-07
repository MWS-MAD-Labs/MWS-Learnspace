<script lang="ts">
  import { ListPopover, Table } from "#lib/components/ui/index.ts";
  import { IepWeekNarrativeText } from "#lib/constants/copy.ts";
  import { NARRATIVE_FIELDS, narrativeColumns, type NarrativeSavedRow } from "#lib/utils/iep-week-narrative.ts";
  import ClampedText from "./ClampedText.svelte";

  // The words written for the week, a column for each group and a row for each thing written, read whole.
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
        <ListPopover id="outcome-home-{row.key}" label={String(row.group.home_school_points.length)} dialogLabel="{IepWeekNarrativeText.COL_HOME} {row.title}" groups={[{ items: row.group.home_school_points.map((point) => ({ label: point })) }]} />
      {:else}
        {IepWeekNarrativeText.NOTHING}
      {/if}
    {:else}
      {@const value = field.key === "outcome" ? row.group.response_outcome : field.key === "strengths" ? row.group.strengths : field.key === "challenges" ? row.group.challenges : row.group.special_note}
      <div class="text"><ClampedText text={text(value)} lines={5} /></div>
    {/if}
  {/snippet}
</Table>

<style lang="scss">
  .text {
    min-width: 16rem;
  }
</style>
