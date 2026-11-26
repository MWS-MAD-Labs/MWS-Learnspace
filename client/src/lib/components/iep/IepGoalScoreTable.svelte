<script lang="ts">
  import { Table } from "#lib/components/ui/index.ts";
  import { IepMonthSectionText } from "#lib/constants/copy.ts";
  import type { TableColumn } from "#lib/constants/ui.ts";
  import { scoreName } from "#lib/utils/iep-evidence.ts";
  import { goalTagLabel } from "#lib/utils/iep.ts";
  import { firstPoint } from "#lib/utils/points.ts";

  // The scores of the goals in a plain table, as the school keeps them: a row for each goal, a column for each week or month it was written in, and
  // the score it stands at in words at the end.
  export type ScoreRow = { id: string; number: number; text: string; scores: Record<string, number>; final: number };
  export type ScoreColumn = { key: string; label: string; title: string };
  let { rows, columns, caption }: { rows: readonly ScoreRow[]; columns: readonly ScoreColumn[]; caption: string } = $props();

  const tableColumns = $derived<readonly TableColumn[]>([{ key: "goal", label: IepMonthSectionText.GOAL }, ...columns.map((column) => ({ key: column.key, label: column.label })), { key: "final", label: IepMonthSectionText.MONTH_SCORE }]);
</script>

<Table columns={tableColumns} rows={[...rows]} rowKey={(row) => row.id} {caption}>
  {#snippet cell(row, column)}
    {#if column.key === "goal"}
      <span class="goal"><strong>{goalTagLabel(row.number)}</strong> {firstPoint(row.text)}</span>
    {:else if column.key === "final"}
      <span title="{row.final} {scoreName(row.final)}">{row.final}/5 {scoreName(row.final)}</span>
    {:else}
      {@const score = row.scores[column.key]}
      {@const title = columns.find((item) => item.key === column.key)?.title ?? column.label}
      <span {title}>{score === undefined ? IepMonthSectionText.NO_SCORE : score}</span>
    {/if}
  {/snippet}
</Table>

<style lang="scss">
  .goal {
    overflow-wrap: anywhere;
  }
</style>
