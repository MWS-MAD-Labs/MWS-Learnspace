<script lang="ts">
  import { ActionsMenu, Badge, EmptyState, Pagination, Table } from "#lib/components/ui/index.ts";
  import { ATTENDANCE_STATUS_LABEL, SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
  import { AuditText, ClassText } from "#lib/constants/copy.ts";
  import { EmptyStateVariant } from "#lib/constants/ui.ts";
  import { classAttendanceRoute } from "#lib/constants/routes.ts";
  import type { AuditLogState } from "#lib/stores/audit-log.svelte.ts";
  import { AUDIT_COLUMNS, AUDIT_KIND_LABEL, AUDIT_KIND_TONE, AuditColumn, auditCell } from "#lib/utils/audit.ts";
  import { formatSchoolDateTime } from "#lib/utils/school-date.ts";
  import type { AttendanceAuditItem } from "#lib/validation/attendance.ts";

  let { audit }: { audit: AuditLogState } = $props();

  const formatTime = (iso: string) => formatSchoolDateTime(iso, SCHOOL_TIME_ZONE);
  // Entries have no id, so the position on the page keys the rows.
  const rows = $derived((audit.data?.items ?? []).map((item, index) => ({ item, key: `${audit.page}:${index}` })));
  const label = (item: AttendanceAuditItem) => `${item.student.full_name}, ${formatTime(item.changed_at)}`;
</script>

{#if audit.slice && audit.slice.total === 0}
  <EmptyState title={AuditText.NO_ENTRIES} message={AuditText.NO_ENTRIES_MESSAGE} variant={EmptyStateVariant.FILTER}>
    {#snippet action()}
      {#if audit.changed}<button type="button" class="reset" onclick={() => audit.reset()}>{AuditText.RESET}</button>{/if}
    {/snippet}
  </EmptyState>
{:else if audit.slice}
  <Table columns={AUDIT_COLUMNS} {rows} rowKey={(row) => row.key} caption={AuditText.CAPTION}>
    {#snippet cell({ item, key }, column)}
      {#if column.key === AuditColumn.KIND}
        <Badge label={AUDIT_KIND_LABEL[item.kind]} tone={AUDIT_KIND_TONE[item.kind]} />
      {:else if column.key === AuditColumn.CLASS}
        <a class="class-link" href={classAttendanceRoute(item.class.id, item.attendance_date)}>{item.class.name}</a>
      {:else if column.key === AuditColumn.FROM}
        {#if item.previous}{ATTENDANCE_STATUS_LABEL[item.previous.status]}{:else}<span class="muted">{ClassText.EMPTY_VALUE}</span>{/if}
      {:else if column.key === AuditColumn.TO}
        {ATTENDANCE_STATUS_LABEL[item.current.status]}
      {:else if column.key === AuditColumn.ACTIONS}
        <ActionsMenu
          id="audit-actions-{key}"
          label="{AuditText.ROW_ACTIONS}: {label(item)}"
          items={[{ label: AuditText.DETAILS_TITLE, action: () => audit.openDetails(item) }]}
        />
      {:else}
        {auditCell(item, column.key, formatTime)}
      {/if}
    {/snippet}
    {#snippet footer()}
      <Pagination
        id="audit-pagination"
        slice={audit.slice}
        pageSize={audit.pageSize}
        onpage={(page) => audit.goTo(page)}
        onpagesize={(size) => audit.setPageSize(size)}
      />
    {/snippet}
  </Table>
{/if}

<style lang="scss">
  .muted {
    color: var(--color-text-muted);
  }

  .class-link {
    color: inherit;
    text-decoration: none;

    &:hover {
      text-decoration: underline;
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  .reset {
    @include button-base;
    @include button-outline;
    padding: 0 var(--space-4);
  }
</style>
