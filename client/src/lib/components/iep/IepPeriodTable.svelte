<script lang="ts">
  import { Badge, Button, EmptyState, ListPopover, Table } from "#lib/components/ui/index.ts";
  import { IepPeriodText } from "#lib/constants/copy.ts";
  import { iepReportRoute } from "#lib/constants/routes.ts";
  import { BadgeTone, ButtonVariant, type TableColumn } from "#lib/constants/ui.ts";
  import type { IepPeriodsState } from "#lib/stores/iep-report-periods.svelte.ts";
  import { canGenerateRow, coverageCounts, owedLabel, weeksCell, type PeriodRow } from "#lib/utils/iep-period.ts";
  import { REPORT_STATUS_LABEL, REPORT_STATUS_TONE } from "#lib/utils/iep-report.ts";

  type Props = { state: IepPeriodsState; mayWrite: boolean; caption: string; ongenerate: (row: PeriodRow) => void };

  let { state, mayWrite, caption, ongenerate }: Props = $props();

  const columns: readonly TableColumn[] = [
    { key: "period", label: IepPeriodText.PERIOD },
    { key: "weeks", label: IepPeriodText.WEEKS },
    { key: "needed", label: IepPeriodText.MISSING },
    { key: "report", label: IepPeriodText.REPORT },
    { key: "action", label: IepPeriodText.ACTION },
  ];
</script>

{#if state.rows.length === 0}
  <EmptyState title={IepPeriodText.EMPTY} />
{:else}
  <Table {columns} rows={state.rows} rowKey={(row) => row.start} {caption}>
    {#snippet cell(row, column)}
      {#if column.key === "period"}
        {row.label}
      {:else if column.key === "weeks"}
        {weeksCell(row.coverage)}
      {:else if column.key === "needed"}
        {@const owed = coverageCounts(row.coverage).owed}
        {#if owed.length === 0}
          {IepPeriodText.NONE}
        {:else if owed.length === 1}
          {owedLabel(owed[0]!)}
        {:else}
          <ListPopover
            id="iep-owed-{row.start}"
            label="{owed.length} {IepPeriodText.MISSING_MANY}"
            dialogLabel="{IepPeriodText.MISSING_LIST}: {row.label}"
            groups={[{ items: owed.map((week) => ({ label: owedLabel(week) })) }]}
          />
        {/if}
      {:else if column.key === "report"}
        {#if row.report}
          <Badge label={REPORT_STATUS_LABEL[row.report.status]} tone={REPORT_STATUS_TONE[row.report.status]} />
        {:else}
          <Badge label={IepPeriodText.NOT_GENERATED} tone={BadgeTone.NEUTRAL} />
        {/if}
      {:else if row.report}
        <span class="actions">
          <a class="link" href={iepReportRoute(state.studentId, row.report.id)}>{IepPeriodText.OPEN}</a>
          {#if canGenerateRow(row, mayWrite)}
            <Button label={IepPeriodText.GENERATE_AGAIN} variant={ButtonVariant.OUTLINE} loading={state.saving === row.start} disabled={state.saving !== null} onclick={() => ongenerate(row)} />
          {/if}
        </span>
      {:else if mayWrite}
        <Button label={IepPeriodText.GENERATE} loading={state.saving === row.start} disabled={!canGenerateRow(row, mayWrite) || state.saving !== null} onclick={() => ongenerate(row)} />
      {:else}
        {IepPeriodText.NONE}
      {/if}
    {/snippet}
  </Table>
{/if}

<style lang="scss">
  .actions {
    display: inline-flex;
    align-items: center;
    gap: var(--space-3);
  }

  .link {
    color: var(--color-text);
    font-weight: 500;
    text-decoration: underline;
    text-underline-offset: 2px;
  }
</style>
