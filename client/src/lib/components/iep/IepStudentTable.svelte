<script lang="ts">
  import { Badge, EmptyState, ListPopover, Pagination, Table } from "#lib/components/ui/index.ts";
  import { ClassText, IepListText, IepReviewText, IepText } from "#lib/constants/copy.ts";
  import { BadgeTone } from "#lib/constants/ui.ts";
  import { IepQueue } from "#lib/constants/iep.ts";
  import { iepStudentRoute } from "#lib/constants/routes.ts";
  import type { IepListState } from "#lib/stores/iep-list.svelte.ts";
  import { IepColumn, iepColumns, iepListStatus, reviewHref, SPECIAL_NEED_LABEL, iepCell, outstandingItems } from "#lib/utils/iep.ts";

  let { list, reviewer = false, coordinator = false }: { list: IepListState; reviewer?: boolean; coordinator?: boolean } = $props();
</script>

{#if list.slice && list.slice.total === 0}
  <EmptyState title={list.queue === IepQueue.READY_TO_MARK ? IepListText.EMPTY_READY : list.queue === IepQueue.REPORTS_TO_REVIEW ? IepListText.EMPTY_REVIEW : IepText.EMPTY} />
{:else if list.slice && list.data}
  <Table columns={iepColumns(reviewer, coordinator, list.queue, list.data.items)} rows={list.data.items} rowKey={(item) => item.student.id} caption={IepText.CAPTION}>
    {#snippet cell(item, column)}
      {#if column.key === IepColumn.STUDENT}
        <a class="link" href={iepStudentRoute(item.student.id)}>{item.student.full_name}</a>
      {:else if column.key === IepColumn.STATUS}
        {@const status = iepListStatus(item)}
        <Badge label={status.label} tone={status.tone} />
      {:else if column.key === IepColumn.ACTIONS}
        {#if item.ready_to_mark}
          <a class="review" href={reviewHref(item)} aria-label="{IepReviewText.REVIEW_PLAN}: {item.student.full_name}">{IepReviewText.REVIEW_PLAN}</a>
        {:else}
          {ClassText.EMPTY_VALUE}
        {/if}
      {:else if column.key === IepColumn.NEEDS}
        {#if item.need_types.length === 1}
          <span class="nowrap">{SPECIAL_NEED_LABEL[item.need_types[0]!]}</span>
        {:else if item.need_types.length > 1}
          <ListPopover
            id="iep-needs-{item.student.id}"
            label="{item.need_types.length} {IepText.NEED_MANY}"
            dialogLabel="{IepText.NEED_TYPES_LIST}: {item.student.full_name}"
            groups={[{ items: item.need_types.map((type) => ({ label: SPECIAL_NEED_LABEL[type] })) }]}
          />
        {:else}
          {ClassText.EMPTY_VALUE}
        {/if}
      {:else if column.key === IepColumn.SE_TEACHER}
        {#if item.support_teacher}<span class="nowrap">{item.support_teacher}</span>{:else}<Badge label={IepText.NOT_ASSIGNED} tone={BadgeTone.WARNING} />{/if}
      {:else if column.key === IepColumn.OPEN_ITEMS}
        {#if item.outstanding_actions.length > 0}
          <ListPopover
            id="iep-open-{item.student.id}"
            label="{item.outstanding_actions.length} {item.outstanding_actions.length === 1 ? IepText.OPEN_ONE : IepText.OPEN_MANY}"
            dialogLabel="{IepText.OPEN_LIST}: {item.student.full_name}"
            groups={[{ items: outstandingItems(item.outstanding_actions) }]}
          />
        {:else}
          {ClassText.EMPTY_VALUE}
        {/if}
      {:else}
        <span class="nowrap">{iepCell(item, column.key)}</span>
      {/if}
    {/snippet}
  </Table>
  <Pagination id="iep" slice={list.slice} pageSize={list.pageSize} onpage={(page) => list.goTo(page)} onpagesize={(size) => list.setPageSize(size)} />
{/if}

<style lang="scss">
  .review {
    color: var(--color-primary);
    font-weight: 600;
    text-decoration: none;
    white-space: nowrap;

    &:hover,
    &:focus-visible {
      text-decoration: underline;
      text-underline-offset: 2px;
    }
  }

  .nowrap {
    white-space: nowrap;
  }

  .link {
    color: var(--color-primary);
    font-weight: 600;
    white-space: nowrap;
    text-decoration: none;

    &:hover,
    &:focus-visible {
      text-decoration: underline;
      text-underline-offset: 2px;
    }
  }
</style>
