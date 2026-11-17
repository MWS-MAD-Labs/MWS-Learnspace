<script lang="ts">
  import { Badge, EmptyState, ErrorState, InlineLoader, Pagination, Select, Table } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { MtssDecisionCopy, MtssText } from "#lib/constants/copy.ts";
  import { MtssDecisionStatus } from "#lib/constants/mtss.ts";
  import { mtssCaseRoute } from "#lib/constants/routes.ts";
  import { EmptyStateVariant } from "#lib/constants/ui.ts";
  import type { MtssDecisionQueueState } from "#lib/stores/mtss-decision-queue.svelte.ts";
  import { DECISION_COLUMNS, DECISION_LABEL, DECISION_STATUS_LABEL, DECISION_STATUS_TONE, DecisionColumn, dayLabel } from "#lib/utils/mtss.ts";

  let { queue }: { queue: MtssDecisionQueueState } = $props();

  const statusOptions = Object.values(MtssDecisionStatus).map((value) => ({ value, label: DECISION_STATUS_LABEL[value] }));
  const filtered = $derived(queue.filter !== MtssDecisionStatus.PROPOSED);
</script>

<div class="bar">
  <Select id="mtss-decision-status" label={MtssDecisionCopy.STATUS_FILTER} options={statusOptions} value={queue.filter} onchange={(value) => queue.setFilter(value)} />
</div>

{#if queue.status === LoadStatus.OK && queue.data && queue.slice}
  {#if queue.slice.total === 0}
    <EmptyState title={filtered ? MtssDecisionCopy.EMPTY_QUEUE_FILTERED : MtssDecisionCopy.EMPTY_QUEUE} variant={filtered ? EmptyStateVariant.FILTER : EmptyStateVariant.DEFAULT} />
  {:else}
    <Table columns={DECISION_COLUMNS} rows={queue.data.items} rowKey={(item) => item.id} caption={MtssDecisionCopy.QUEUE_CAPTION}>
      {#snippet cell(item, column)}
        {#if column.key === DecisionColumn.STUDENT}
          <a class="link" href={mtssCaseRoute(item.case.id)}>{item.case.student.full_name}</a>
        {:else if column.key === DecisionColumn.TYPE}
          {DECISION_LABEL[item.type]}
        {:else if column.key === DecisionColumn.PROPOSED_BY}
          {item.proposed_by.name}
        {:else if column.key === DecisionColumn.PROPOSED}
          {dayLabel(item.proposed_at)}
        {:else if column.key === DecisionColumn.STATUS}
          <Badge label={DECISION_STATUS_LABEL[item.status]} tone={DECISION_STATUS_TONE[item.status]} />
        {/if}
      {/snippet}
    </Table>
    <Pagination id="mtss-decisions" slice={queue.slice} pageSize={queue.pageSize} onpage={(page) => queue.goTo(page)} onpagesize={(size) => queue.setPageSize(size)} />
  {/if}
{:else if queue.status === LoadStatus.UNAVAILABLE || queue.status === LoadStatus.FORBIDDEN || queue.status === LoadStatus.NOT_FOUND}
  <ErrorState title={MtssText.FAILED_TITLE} onretry={() => queue.load()} />
{:else}
  <InlineLoader label={MtssText.LOADING} />
{/if}

<style lang="scss">
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--space-3);
  }

  .link {
    color: var(--color-text);
    font-weight: 500;
    text-decoration: none;

    &:hover,
    &:focus-visible {
      text-decoration: underline;
    }
  }
</style>
