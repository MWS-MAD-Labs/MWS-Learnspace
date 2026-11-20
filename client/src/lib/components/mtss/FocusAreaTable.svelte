<script lang="ts">
  import { Archive, ArchiveRestore, Pencil } from "@lucide/svelte";
  import { Badge, IconButton, ListPopover, Table } from "#lib/components/ui/index.ts";
  import { CatalogText, ClassText, FocusAreaText } from "#lib/constants/copy.ts";
  import { CatalogShow, FocusAreaColumn } from "#lib/constants/mtss.ts";
  import { BadgeTone, type TableColumn } from "#lib/constants/ui.ts";
  import type { MtssFocusAreasState } from "#lib/stores/mtss-focus-areas.svelte.ts";
  import { ruleText } from "#lib/utils/mtss-catalog.ts";

  let { areas }: { areas: MtssFocusAreasState } = $props();

  const columns: readonly TableColumn[] = [
    { key: FocusAreaColumn.NAME, label: FocusAreaText.COLUMN_NAME },
    { key: FocusAreaColumn.UNIVERSAL, label: FocusAreaText.COLUMN_UNIVERSAL },
    { key: FocusAreaColumn.RULES, label: FocusAreaText.COLUMN_RULES },
    { key: FocusAreaColumn.STATUS, label: FocusAreaText.COLUMN_STATUS },
    { key: FocusAreaColumn.CREATED_BY, label: FocusAreaText.COLUMN_CREATED_BY },
    { key: FocusAreaColumn.ACTIONS, label: FocusAreaText.COLUMN_ACTIONS, accessibleLabel: FocusAreaText.COLUMN_ACTIONS },
  ];
</script>

{#if areas.areas.length === 0}
  <p class="empty">{areas.show === CatalogShow.ACTIVE ? CatalogText.EMPTY_TITLE : CatalogText.EMPTY_FILTERED}</p>
{:else}
  <Table {columns} rows={areas.areas} rowKey={(area) => area.id} caption={FocusAreaText.CAPTION}>
    {#snippet cell(area, column)}
      {#if column.key === FocusAreaColumn.NAME}
        <span class="name">{area.name}</span>
      {:else if column.key === FocusAreaColumn.UNIVERSAL}
        {area.is_universal ? FocusAreaText.YES : FocusAreaText.NO}
      {:else if column.key === FocusAreaColumn.RULES}
        {#if area.rules.length === 0}
          {ClassText.EMPTY_VALUE}
        {:else if area.rules.length === 1}
          {ruleText(area.rules[0]!)}
        {:else}
          <ListPopover
            id="focus-area-rules-{area.id}"
            label="{area.rules.length} {FocusAreaText.RULES_MANY}"
            dialogLabel="{FocusAreaText.RULES_LIST} {area.name}"
            groups={[{ items: area.rules.map((rule) => ({ label: ruleText(rule) })) }]}
          />
        {/if}
      {:else if column.key === FocusAreaColumn.STATUS}
        <Badge label={area.is_active ? FocusAreaText.ACTIVE : FocusAreaText.RETIRED} tone={area.is_active ? BadgeTone.SUCCESS : BadgeTone.NEUTRAL} />
      {:else if column.key === FocusAreaColumn.CREATED_BY}
        {area.created_by?.name ?? FocusAreaText.SYSTEM}
      {:else}
        <span class="actions">
          <IconButton label="{FocusAreaText.EDIT} {area.name}" icon={Pencil} onclick={() => areas.openEdit(area)} />
          {#if area.is_active}
            <IconButton label="{FocusAreaText.RETIRE} {area.name}" icon={Archive} onclick={() => void areas.retire(area)} />
          {:else}
            <IconButton label="{FocusAreaText.RESTORE} {area.name}" icon={ArchiveRestore} onclick={() => void areas.restore(area)} />
          {/if}
        </span>
      {/if}
    {/snippet}
  </Table>
{/if}

<style lang="scss">
  .name {
    font-weight: 500;
  }

  .actions {
    display: inline-flex;
    gap: var(--space-1);
  }

  .empty {
    margin: 0;
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-lg);
    background: var(--color-surface-sunken);
  }
</style>
