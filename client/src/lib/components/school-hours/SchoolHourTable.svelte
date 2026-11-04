<script lang="ts">
  import { ActionsMenu, EmptyState, Table } from "#lib/components/ui/index.ts";
  import { SchoolHourText } from "#lib/constants/copy.ts";
  import type { SchoolHourAdminState } from "#lib/stores/school-hour-admin.svelte.ts";
  import { SCHOOL_HOUR_COLUMNS, SchoolHourColumn, schoolHourCell } from "#lib/utils/school-hour.ts";

  let { admin }: { admin: SchoolHourAdminState } = $props();
</script>

{#if admin.items.length === 0}
  <EmptyState title={SchoolHourText.EMPTY} />
{:else}
  <Table columns={SCHOOL_HOUR_COLUMNS} rows={admin.items} rowKey={(item) => item.id} caption={SchoolHourText.CAPTION}>
    {#snippet cell(item, column)}
      {#if column.key === SchoolHourColumn.ACTIONS}
        <ActionsMenu
          id="school-hour-actions-{item.id}"
          label="{SchoolHourText.ROW_ACTIONS}: {item.unit.name}, {item.name}"
          items={[
            { label: SchoolHourText.EDIT, action: () => admin.openEdit(item) },
            { label: SchoolHourText.DELETE, action: () => admin.remove(item) },
          ]}
        />
      {:else}
        {schoolHourCell(item, column.key)}
      {/if}
    {/snippet}
  </Table>
{/if}
