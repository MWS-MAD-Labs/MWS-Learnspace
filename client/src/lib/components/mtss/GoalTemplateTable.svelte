<script lang="ts">
  import { Archive, ArchiveRestore, Pencil } from "@lucide/svelte";
  import { Badge, IconButton, ListPopover, Pagination, Table } from "#lib/components/ui/index.ts";
  import { CatalogText, FocusAreaText, GoalCatalogText } from "#lib/constants/copy.ts";
  import { GoalColumn } from "#lib/constants/mtss.ts";
  import { BadgeTone, type TableColumn } from "#lib/constants/ui.ts";
  import type { MtssGoalCatalogState } from "#lib/stores/mtss-goal-catalog.svelte.ts";
  import { measureText } from "#lib/utils/mtss-goal-catalog.ts";
  import { CRITERION_LABEL, TIER_LABEL } from "#lib/utils/mtss-intervention.ts";

  let { goals }: { goals: MtssGoalCatalogState } = $props();

  const columns: readonly TableColumn[] = [
    { key: GoalColumn.TITLE, label: GoalCatalogText.COLUMN_TITLE },
    { key: GoalColumn.FOCUS_AREA, label: GoalCatalogText.COLUMN_FOCUS_AREA },
    { key: GoalColumn.TIERS, label: GoalCatalogText.COLUMN_TIERS },
    { key: GoalColumn.MEASURE, label: GoalCatalogText.COLUMN_MEASURE },
    { key: GoalColumn.CRITERIA, label: GoalCatalogText.COLUMN_CRITERIA },
    { key: GoalColumn.STATUS, label: GoalCatalogText.COLUMN_STATUS },
    { key: GoalColumn.CREATED_BY, label: GoalCatalogText.COLUMN_CREATED_BY },
    { key: GoalColumn.ACTIONS, label: GoalCatalogText.COLUMN_ACTIONS, accessibleLabel: GoalCatalogText.COLUMN_ACTIONS },
  ];
</script>

{#if goals.data && goals.slice}
  {#if goals.slice.total === 0}
    <p class="empty">{goals.filtered ? CatalogText.EMPTY_FILTERED : GoalCatalogText.EMPTY_TITLE}</p>
  {:else}
    <Table {columns} rows={goals.data.items} rowKey={(goal) => goal.id} caption={GoalCatalogText.CAPTION}>
      {#snippet cell(goal, column)}
        {#if column.key === GoalColumn.TITLE}
          <span class="name">{goal.title}</span>
        {:else if column.key === GoalColumn.FOCUS_AREA}
          {goal.focus_area.name}
        {:else if column.key === GoalColumn.TIERS}
          {#if goal.tiers.length === 1}
            {TIER_LABEL[goal.tiers[0]!]}
          {:else}
            <ListPopover
              id="goal-tiers-{goal.id}"
              label="{goal.tiers.length} {GoalCatalogText.TIERS_MANY}"
              dialogLabel="{GoalCatalogText.TIERS_LIST} {goal.title}"
              groups={[{ items: goal.tiers.map((tier) => ({ label: TIER_LABEL[tier] })) }]}
            />
          {/if}
        {:else if column.key === GoalColumn.MEASURE}
          {measureText(goal)}
        {:else if column.key === GoalColumn.CRITERIA}
          {#if goal.criteria.length === 1}
            {CRITERION_LABEL[goal.criteria[0]!]}
          {:else}
            <ListPopover
              id="goal-criteria-{goal.id}"
              label="{goal.criteria.length} {GoalCatalogText.CRITERIA_MANY}"
              dialogLabel="{GoalCatalogText.CRITERIA_LIST} {goal.title}"
              groups={[{ items: goal.criteria.map((criterion) => ({ label: CRITERION_LABEL[criterion] })) }]}
            />
          {/if}
        {:else if column.key === GoalColumn.STATUS}
          <Badge label={goal.is_active ? FocusAreaText.ACTIVE : FocusAreaText.RETIRED} tone={goal.is_active ? BadgeTone.SUCCESS : BadgeTone.NEUTRAL} />
        {:else if column.key === GoalColumn.CREATED_BY}
          {goal.created_by?.name ?? FocusAreaText.SYSTEM}
        {:else}
          <span class="actions">
            <IconButton label="{GoalCatalogText.EDIT} {goal.title}" icon={Pencil} onclick={() => goals.openEdit(goal)} />
            {#if goal.is_active}
              <IconButton label="{GoalCatalogText.RETIRE} {goal.title}" icon={Archive} onclick={() => void goals.retire(goal)} />
            {:else}
              <IconButton label="{GoalCatalogText.RESTORE} {goal.title}" icon={ArchiveRestore} onclick={() => void goals.restore(goal)} />
            {/if}
          </span>
        {/if}
      {/snippet}
    </Table>
    <Pagination id="goal-catalog-pages" slice={goals.slice} pageSize={goals.pageSize} onpage={(page) => goals.goTo(page)} onpagesize={(size) => goals.setPageSize(size)} />
  {/if}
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
