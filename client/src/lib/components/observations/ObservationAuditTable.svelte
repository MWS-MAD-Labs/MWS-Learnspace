<script lang="ts">
  import { Badge, EmptyState, Pagination, Table } from "#lib/components/ui/index.ts";
  import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
  import { ObservationAuditText } from "#lib/constants/copy.ts";
  import { EmptyStateVariant } from "#lib/constants/ui.ts";
  import type { ObservationAuditState } from "#lib/stores/observation-audit.svelte.ts";
  import { formatSchoolDateTime } from "#lib/utils/school-date.ts";
  import { ACTION_LABEL, ACTION_TONE, OBSERVATION_AUDIT_COLUMNS, ObservationAuditColumn, observationAuditCell } from "#lib/utils/observation-audit.ts";

  let { audit }: { audit: ObservationAuditState } = $props();

  const formatTime = (iso: string) => formatSchoolDateTime(iso, SCHOOL_TIME_ZONE);
  // Entries have no id, so the position on the page keys the rows.
  const rows = $derived((audit.data?.items ?? []).map((item, index) => ({ item, key: `${audit.page}:${index}` })));
</script>

{#if audit.slice && audit.slice.total === 0}
  <EmptyState title={ObservationAuditText.NO_ENTRIES} message={ObservationAuditText.NO_ENTRIES_MESSAGE} variant={EmptyStateVariant.FILTER}>
    {#snippet action()}
      {#if audit.changed}<button type="button" class="reset" onclick={() => audit.reset()}>{ObservationAuditText.RESET}</button>{/if}
    {/snippet}
  </EmptyState>
{:else if audit.slice}
  <Table columns={OBSERVATION_AUDIT_COLUMNS} {rows} rowKey={(row) => row.key} caption={ObservationAuditText.CAPTION}>
    {#snippet cell({ item }, column)}
      {#if column.key === ObservationAuditColumn.ACTION}
        <Badge label={ACTION_LABEL[item.action]} tone={ACTION_TONE[item.action]} />
      {:else}
        {observationAuditCell(item, column.key, formatTime)}
      {/if}
    {/snippet}
    {#snippet footer()}
      <Pagination
        id="observation-audit-pagination"
        slice={audit.slice}
        pageSize={audit.pageSize}
        onpage={(page) => audit.goTo(page)}
        onpagesize={(size) => audit.setPageSize(size)}
      />
    {/snippet}
  </Table>
{/if}

<style lang="scss">
  .reset {
    @include button-base;
    @include button-outline;
    padding: 0 var(--space-4);
  }
</style>
