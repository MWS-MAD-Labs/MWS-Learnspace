<script lang="ts">
  import { ActionsMenu, EmptyState, Table } from "#lib/components/ui/index.ts";
  import { HolidayText } from "#lib/constants/copy.ts";
  import type { HolidayAdminState } from "#lib/stores/holiday-admin.svelte.ts";
  import { HOLIDAY_COLUMNS, HolidayColumn, holidayCell } from "#lib/utils/holiday.ts";

  let { admin }: { admin: HolidayAdminState } = $props();
</script>

{#if admin.items.length === 0}
  <EmptyState title={HolidayText.EMPTY} />
{:else}
  <Table columns={HOLIDAY_COLUMNS} rows={admin.items} rowKey={(holiday) => holiday.id} caption={HolidayText.CAPTION}>
    {#snippet cell(holiday, column)}
      {#if column.key === HolidayColumn.ACTIONS}
        <ActionsMenu
          id="holiday-actions-{holiday.id}"
          label="{HolidayText.ROW_ACTIONS}: {holiday.name}"
          items={[
            { label: HolidayText.EDIT, action: () => admin.openEdit(holiday) },
            { label: HolidayText.DELETE, action: () => admin.remove(holiday) },
          ]}
        />
      {:else}
        {holidayCell(holiday, column.key)}
      {/if}
    {/snippet}
  </Table>
{/if}
