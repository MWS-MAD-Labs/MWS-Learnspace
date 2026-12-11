<script lang="ts">
  import { ActionsMenu, EmptyState, Table } from "#lib/components/ui/index.ts";
  import { HolidayText } from "#lib/constants/copy.ts";
  import type { HolidayAdminState } from "#lib/stores/holiday-admin.svelte.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { HOLIDAY_COLUMNS, HolidayColumn, holidayCell, isPastHoliday } from "#lib/utils/holiday.ts";

  // The holidays of the active year, past ones greyed, each with its menu.
  let { admin }: { admin: HolidayAdminState } = $props();
  const today = schoolToday();
</script>

{#if admin.items.length === 0}
  <EmptyState title={HolidayText.EMPTY} />
{:else}
  <Table columns={HOLIDAY_COLUMNS} rows={admin.items} rowKey={(holiday) => holiday.id} rowClass={(holiday) => (isPastHoliday(holiday, today) ? "past" : undefined)} caption={HolidayText.CAPTION}>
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
  <p class="note">{HolidayText.NOTE}</p>
{/if}

<style lang="scss">
  .note {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }
</style>
