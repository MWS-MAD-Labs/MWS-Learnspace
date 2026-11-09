<script lang="ts">
  import { ActionsMenu, Badge, EmptyState, Table } from "#lib/components/ui/index.ts";
  import { InstrumentText } from "#lib/constants/copy.ts";
  import type { InstrumentsState } from "#lib/stores/instruments.svelte.ts";
  import { INSTRUMENT_COLUMNS, InstrumentColumn, instrumentCell, instrumentTone } from "#lib/utils/observation.ts";

  let { instruments }: { instruments: InstrumentsState } = $props();
</script>

{#if instruments.items.length === 0}
  <EmptyState title={InstrumentText.EMPTY} />
{:else}
  <Table columns={INSTRUMENT_COLUMNS} rows={instruments.items} rowKey={(item) => item.id} caption={InstrumentText.CAPTION}>
    {#snippet cell(item, column)}
      {#if column.key === InstrumentColumn.STATUS}
        <Badge label={instrumentCell(item, column.key)} tone={instrumentTone(item.published)} />
      {:else if column.key === InstrumentColumn.ACTIONS}
        <ActionsMenu
          id="instrument-actions-{item.id}"
          label="{InstrumentText.ROW_ACTIONS}: {item.title} v{item.version}"
          items={item.published
            ? [{ label: InstrumentText.NEW_VERSION, action: () => instruments.openNewVersion(item) }]
            : [
                { label: InstrumentText.EDIT, action: () => instruments.openEdit(item) },
                { label: InstrumentText.PUBLISH, action: () => instruments.publish(item) },
              ]}
        />
      {:else}
        {instrumentCell(item, column.key)}
      {/if}
    {/snippet}
  </Table>
{/if}

