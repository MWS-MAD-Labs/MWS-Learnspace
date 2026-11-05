<script lang="ts">
  import { EmptyState, ListPopover, Table } from "#lib/components/ui/index.ts";
  import { ClassText, DashboardText, ListText } from "#lib/constants/copy.ts";
  import { EmptyStateVariant } from "#lib/constants/ui.ts";
  import { classAttendanceRoute } from "#lib/constants/routes.ts";
  import { DASHBOARD_COLUMNS, DashboardColumn, dashboardCell, type ClassToday } from "#lib/utils/dashboard.ts";

  let { classes, failed, date }: { classes: readonly ClassToday[]; failed: boolean; date: string } = $props();
</script>

<section class="block" aria-labelledby="my-classes-title">
  <h2 id="my-classes-title">{DashboardText.MY_CLASSES}</h2>
  {#if failed}
    <p class="note">{DashboardText.FAILED}</p>
  {/if}
  {#if classes.length > 0}
    <Table
      columns={DASHBOARD_COLUMNS}
      rows={classes}
      rowKey={(klass) => klass.id}
      rowClass={(klass) => (klass.summary?.canRecord ? "needs-attendance" : undefined)}
      caption={DashboardText.MY_CLASSES_CAPTION}
    >
      {#snippet cell(klass, column)}
        {#if column.key === DashboardColumn.CLASS}
          <span class="name">{klass.name}</span>
        {:else if column.key === DashboardColumn.DUTIES}
          {#if klass.dutyItems.length > 0}
            <ListPopover
              id="duties-{klass.id}"
              label="{klass.dutyItems.length} {klass.dutyItems.length === 1 ? ListText.ASSIGNMENT_ONE : ListText.ASSIGNMENT_MANY}"
              dialogLabel="{ListText.ASSIGNMENT_LIST}: {klass.name}"
              groups={[{ items: klass.dutyItems }]}
            />
          {:else}
            {ClassText.EMPTY_VALUE}
          {/if}
        {:else if column.key === DashboardColumn.ACTIONS}
          {#if klass.summary}
            <a class="link" href={classAttendanceRoute(klass.id, date)}>{klass.summary.canRecord ? DashboardText.TAKE_ATTENDANCE : DashboardText.VIEW}</a>
          {:else}
            <span class="note">{DashboardText.CLASS_FAILED}</span>
          {/if}
        {:else}
          {dashboardCell(klass, column.key)}
        {/if}
      {/snippet}
    </Table>
  {:else if !failed}
    <EmptyState title={DashboardText.NOTHING} message={DashboardText.NOTHING_MESSAGE} variant={EmptyStateVariant.SUCCESS} />
  {/if}
</section>

<style lang="scss">
  .block {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);

    h2 {
      margin: 0;
      font-size: var(--text-md);
    }
  }

  .name {
    font-weight: 600;
  }

  .note {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .link {
    color: var(--color-primary);
    font-weight: 600;
    text-decoration: none;

    &:hover {
      text-decoration: underline;
    }

    &:focus-visible {
      @include focus-ring;
    }
  }
</style>
