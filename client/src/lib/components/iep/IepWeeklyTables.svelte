<script lang="ts">
  import { Table } from "#lib/components/ui/index.ts";
  import { IepWeeklySectionText } from "#lib/constants/copy.ts";
  import type { TableColumn } from "#lib/constants/ui.ts";
  import { weeklyFieldRows } from "#lib/utils/iep-evidence.ts";
  import type { Evidence } from "#lib/validation/iep-evidence.ts";
  import ClampedText from "./ClampedText.svelte";

  // The week as it was written in the Plan tab, to read: what is written on the left and its words on the right, each goal under the one before and the notes of the week last.
  let { evidence }: { evidence: Evidence } = $props();

  const T = IepWeeklySectionText;
  const columns: readonly TableColumn[] = [
    { key: "field", label: T.COL_FIELD, width: "9rem" },
    { key: "value", label: T.COL_WEEK },
  ];
  const rows = $derived(weeklyFieldRows(evidence));
  const text = (value: string) => (value.trim() !== "" ? value : T.NOTHING);
</script>

<Table {columns} {rows} rowKey={(row) => row.key} rowClass={(row) => (row.start ? "start" : undefined)} caption={T.GOALS} stackOnMobile={false} stickyFirst>
  {#snippet cell(row, column)}
    {#if column.key === "field"}
      <strong>{row.label}</strong>
    {:else if row.kind === "score"}
      {row.score ?? T.NOTHING}
    {:else if row.kind === "achieved"}
      {row.achieved ? T.YES : T.NO}
    {:else if row.kind === "points"}
      {#if row.points.length > 0}
        <ul>
          {#each row.points as point, index (index)}<li>{point}</li>{/each}
        </ul>
      {:else}
        {T.NOTHING}
      {/if}
    {:else}
      <ClampedText text={text(row.text)} lines={5} wide />
    {/if}
  {/snippet}
</Table>

<style lang="scss">
  // Each goal and the notes of the week begin under a heavier line, so one goal is not read as part of another.
  :global(tr.start > td),
  :global(tr.start > th) {
    border-top: 2px solid var(--color-border);
  }

  ul {
    margin: 0;
    padding-left: var(--space-4);
  }
</style>
