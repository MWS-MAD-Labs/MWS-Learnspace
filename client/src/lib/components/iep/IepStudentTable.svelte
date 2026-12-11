<script lang="ts">
  import { Badge, EmptyState, ListPopover, Pagination, Table } from "#lib/components/ui/index.ts";
  import { ClassText, IepListText, IepText } from "#lib/constants/copy.ts";
  import { BadgeTone } from "#lib/constants/ui.ts";
  import { IepQueue } from "#lib/constants/iep.ts";
  import type { IepListState } from "#lib/stores/iep-list.svelte.ts";
  import { IepColumn, iepColumns, iepListStatus, SPECIAL_NEED_LABEL, iepCell, outstandingItems } from "#lib/utils/iep.ts";

  // The table of students, as the students of a class: plain names. A student is opened from the tables of the reports.
  let { list, reviewer = false }: { list: IepListState; reviewer?: boolean } = $props();
</script>

{#if list.slice && list.slice.total === 0}
  <EmptyState title={list.search.trim() !== "" ? ClassText.NO_MATCH : list.queue === IepQueue.READY_TO_MARK ? IepListText.EMPTY_READY : IepText.EMPTY} />
{:else if list.slice && list.data}
  <Table columns={iepColumns(reviewer, list.queue, list.data.items)} rows={list.data.items} rowKey={(item) => item.student.id} caption={IepText.CAPTION} stackOnMobile={false} stickyFirst>
    {#snippet cell(item, column)}
      {#if column.key === IepColumn.STUDENT}
        <span class="name">{item.student.full_name}</span>
      {:else if column.key === IepColumn.STATUS}
        {@const status = iepListStatus(item)}
        <Badge label={status.label} tone={status.tone} />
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
    {#snippet footer()}
      <Pagination id="iep" slice={list.slice} pageSize={list.pageSize} onpage={(page) => list.goTo(page)} onpagesize={(size) => list.setPageSize(size)} />
    {/snippet}
  </Table>
{/if}

<style lang="scss">
  .name {
    font-weight: 500;
    white-space: nowrap;
  }

  .nowrap {
    white-space: nowrap;
  }
</style>
