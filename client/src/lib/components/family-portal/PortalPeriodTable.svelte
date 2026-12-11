<script lang="ts">
  import { ActionsMenu, Badge, Button, EmptyState, Table } from "#lib/components/ui/index.ts";
  import { FamilyPortalText } from "#lib/constants/copy.ts";
  import { EmptyStateVariant } from "#lib/constants/ui.ts";
  import type { GuardianPortalState } from "#lib/stores/guardian-portal.svelte.ts";
  import { PERIOD_COLUMNS, PERIOD_STATE_LABEL, PERIOD_STATE_TONE, PeriodColumn, periodCell, periodRowClass } from "#lib/utils/guardian-portal.ts";

  let { state, canManage }: { state: GuardianPortalState; canManage: boolean } = $props();

  const columns = $derived(canManage ? PERIOD_COLUMNS : PERIOD_COLUMNS.filter((column) => column.key !== PeriodColumn.ACTIONS));
</script>

{#if state.periods.length === 0}
  <EmptyState title={FamilyPortalText.EMPTY_TITLE} message={FamilyPortalText.EMPTY_MESSAGE} variant={EmptyStateVariant.SCHEDULE}>
    {#snippet action()}
      {#if canManage}<Button label={FamilyPortalText.ADD_PERIOD} onclick={() => state.openAdd()} />{/if}
    {/snippet}
  </EmptyState>
{:else}
  <Table {columns} rows={state.periods} rowKey={(period) => period.id} rowClass={periodRowClass} caption={FamilyPortalText.CAPTION}>
    {#snippet cell(period, column)}
      {#if column.key === PeriodColumn.NAME}
        <span class="name">{period.name}</span>
      {:else if column.key === PeriodColumn.STATUS}
        <Badge label={PERIOD_STATE_LABEL[period.state]} tone={PERIOD_STATE_TONE[period.state]} />
      {:else if column.key === PeriodColumn.ACTIONS}
        <ActionsMenu
          id="portal-period-actions-{period.id}"
          label="{FamilyPortalText.ROW_ACTIONS}: {period.name}"
          items={[
            { label: FamilyPortalText.EDIT, action: () => state.openEdit(period) },
            { label: FamilyPortalText.DELETE, action: () => state.remove(period) },
          ]}
        />
      {:else}
        {periodCell(period, column.key)}
      {/if}
    {/snippet}
  </Table>
{/if}

<style lang="scss">
  .name {
    font-weight: 600;
  }
</style>
