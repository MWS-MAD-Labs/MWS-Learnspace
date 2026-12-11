<script lang="ts">
  import { Badge, ErrorState, InlineLoader, ListPopover, Pagination, Table } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassText, InterventionText } from "#lib/constants/copy.ts";
  import { InterventionColumn } from "#lib/constants/mtss.ts";
  import { BadgeTone } from "#lib/constants/ui.ts";
  import type { MtssInterventionsState } from "#lib/stores/mtss-interventions.svelte.ts";
  import { classInterventionRoute } from "#lib/constants/routes.ts";
  import { INTERVENTION_COLUMNS, STATUS_LABEL, STATUS_TONE, TIER_LABEL, TIER_TONE, dueLabel, isOverdue, progressLabel } from "#lib/utils/mtss-intervention.ts";

  let { list, today }: { list: MtssInterventionsState; today: string } = $props();
  const classId = $derived(list.classId);
</script>

{#if list.status === LoadStatus.OK && list.data && list.slice}
  {#if list.slice.total === 0}
    <p class="empty">
      <strong>{list.filtered ? InterventionText.EMPTY_FILTERED : InterventionText.EMPTY_TITLE}</strong>
      {#if !list.filtered}<span>{InterventionText.EMPTY_MESSAGE}</span>{/if}
    </p>
  {:else}
    <Table columns={INTERVENTION_COLUMNS} rows={list.data.items} rowKey={(item) => item.id} caption={InterventionText.CAPTION}>
      {#snippet cell(item, column)}
        {#if column.key === InterventionColumn.STUDENT}
          <a class="name" href={classInterventionRoute(classId, item.id)}>{item.student.full_name}</a>
        {:else if column.key === InterventionColumn.FOCUS_AREA}
          {item.focus_area.name}
        {:else if column.key === InterventionColumn.TIER}
          <Badge label={TIER_LABEL[item.tier]} tone={TIER_TONE[item.tier]} />
        {:else if column.key === InterventionColumn.STRATEGY}
          {#if item.strategies.length === 1}
            {item.strategies[0]!.name}
          {:else if item.strategies.length > 1}
            <ListPopover
              id="interventions-strategies-{item.id}"
              label="{item.strategies.length} {InterventionText.STRATEGIES_MANY}"
              dialogLabel="{InterventionText.STRATEGIES_LIST} {item.student.full_name}"
              groups={[{ items: item.strategies.map((strategy) => ({ label: strategy.name })) }]}
            />
          {:else}
            {ClassText.EMPTY_VALUE}
          {/if}
        {:else if column.key === InterventionColumn.OWNER}
          {item.owner.name}
        {:else if column.key === InterventionColumn.STATUS}
          <Badge label={STATUS_LABEL[item.status]} tone={STATUS_TONE[item.status]} />
        {:else if column.key === InterventionColumn.PROGRESS}
          <span class="muted">{progressLabel(item)}</span>
        {:else if column.key === InterventionColumn.NEXT_CHECK_IN}
          {#if item.next_check_in_due === null}
            {ClassText.EMPTY_VALUE}
          {:else}
            {dueLabel(item.next_check_in_due)}
            {#if isOverdue(item.next_check_in_due, today)}
              <Badge label={InterventionText.OVERDUE} tone={BadgeTone.DANGER} />
            {/if}
          {/if}
        {/if}
      {/snippet}
      {#snippet footer()}
        <Pagination id="interventions-pages" slice={list.slice} pageSize={list.pageSize} onpage={(page) => list.goTo(page)} onpagesize={(size) => list.setPageSize(size)} />
      {/snippet}
    </Table>
  {/if}
{:else if list.status === LoadStatus.UNAVAILABLE || list.status === LoadStatus.FORBIDDEN || list.status === LoadStatus.NOT_FOUND}
  <ErrorState title={InterventionText.FAILED_TITLE} onretry={() => list.load()} />
{:else}
  <InlineLoader label={InterventionText.LOADING} />
{/if}

<style lang="scss">
  .empty {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1) var(--space-3);
    margin: 0;
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-lg);
    background: var(--color-surface-sunken);

    span {
      color: var(--color-text-muted);
    }
  }

  .name {
    color: var(--color-primary);
    font-weight: 500;
    text-decoration: none;

    &:hover,
    &:focus-visible {
      text-decoration: underline;
    }
  }

  .muted {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
