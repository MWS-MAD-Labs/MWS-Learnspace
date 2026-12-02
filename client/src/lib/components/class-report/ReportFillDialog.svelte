<script lang="ts">
  import { Button, Dialog, ErrorState, InlineLoader, ListPopover, Table } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ReportFillText } from "#lib/constants/copy.ts";
  import { ButtonVariant, type TableColumn } from "#lib/constants/ui.ts";
  import type { ClassReportFillState } from "#lib/stores/class-report-fill.svelte.ts";
  import { SKIP_LABEL, type FillRow } from "#lib/utils/class-report-fill.ts";

  // What would be written, before it is: the count, the parts left out and why, and for each student the parts that are filled.
  let { fill }: { fill: ClassReportFillState } = $props();

  const columns: TableColumn[] = [
    { key: "student", label: ReportFillText.STUDENT },
    { key: "parts", label: ReportFillText.PARTS },
  ];
  const plan = $derived(fill.plan);
  const left = $derived([...(plan?.left ?? [])].filter(([, items]) => items.length > 0));
</script>

<Dialog id="report-fill" title={ReportFillText.TITLE} open={fill.open} onclose={() => fill.close()} wide>
  <div class="body">
    {#if fill.status === LoadStatus.LOADING}
      <InlineLoader label={ReportFillText.READING} />
    {:else if fill.status !== LoadStatus.OK || !plan}
      <ErrorState title={ReportFillText.FAILED} onretry={() => fill.show()} />
    {:else}
      {#if plan.entries.length === 0}
        <p>{ReportFillText.NOTHING}</p>
      {:else}
        <p class="summary">{plan.entries.length} {plan.entries.length === 1 ? ReportFillText.SUMMARY_ONE : ReportFillText.SUMMARY_MANY} {plan.rows.length} {plan.rows.length === 1 ? ReportFillText.STUDENTS_ONE : ReportFillText.STUDENTS_MANY}</p>
        <Table {columns} rows={plan.rows} rowKey={(row: FillRow) => row.studentId} caption={ReportFillText.TITLE} stackOnMobile={false}>
          {#snippet cell(row: FillRow, column: TableColumn)}
            {#if column.key === "student"}
              {row.name}
            {:else}
              <ListPopover id="fill-parts-{row.studentId}" label={String(row.parts.length)} dialogLabel="{ReportFillText.PARTS_OF} {row.name}" groups={[{ items: row.parts }]} />
            {/if}
          {/snippet}
        </Table>
      {/if}
      {#if left.length > 0}
        <section class="left" aria-label={ReportFillText.LEFT_OUT}>
          <h3>{ReportFillText.LEFT_OUT}</h3>
          <ul>
            {#each left as [reason, items] (reason)}
              <li><span>{SKIP_LABEL[reason]}</span><ListPopover id="fill-left-{reason}" label={String(items.length)} dialogLabel={SKIP_LABEL[reason]} groups={[{ items }]} /></li>
            {/each}
          </ul>
        </section>
      {/if}
    {/if}
  </div>
  {#snippet footer()}
    <Button label={ReportFillText.CLOSE} variant={ButtonVariant.OUTLINE} disabled={fill.sending} onclick={() => fill.close()} />
    <Button label={ReportFillText.CONFIRM} loading={fill.sending} disabled={!fill.canFill} onclick={() => void fill.fill()} />
  {/snippet}
</Dialog>

<style lang="scss">
  .body {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    min-width: 0;
  }

  .summary,
  h3,
  ul {
    margin: 0;
  }

  .summary {
    font-weight: 600;
  }

  .left {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-3);
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);
  }

  h3 {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    padding: 0;
    list-style: none;
    font-size: var(--text-sm);
  }

  li {
    display: flex;
    justify-content: space-between;
    gap: var(--space-3);
  }
</style>
