<script lang="ts">
  import { Check } from "@lucide/svelte";
  import { Badge, EmptyState, IconButton, ListPopover, Pagination, Table } from "#lib/components/ui/index.ts";
  import { ClassText, IepListText, IepText } from "#lib/constants/copy.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import { IepQueue } from "#lib/constants/iep.ts";
  import { iepStudentRoute } from "#lib/constants/routes.ts";
  import type { IepListState } from "#lib/stores/iep-list.svelte.ts";
  import { IepColumn, iepColumns, iepListStatus, SPECIAL_NEED_LABEL, iepCell, outstandingItems } from "#lib/utils/iep.ts";

  let { list, reviewer = false, coordinator = false }: { list: IepListState; reviewer?: boolean; coordinator?: boolean } = $props();
</script>

{#if list.slice && list.slice.total === 0}
  <EmptyState title={list.queue === IepQueue.READY_TO_MARK ? IepListText.EMPTY_READY : list.queue === IepQueue.REPORTS_TO_REVIEW ? IepListText.EMPTY_REVIEW : IepText.EMPTY} />
{:else if list.slice && list.data}
  <Table columns={iepColumns(reviewer, coordinator, list.queue)} rows={list.data.items} rowKey={(item) => item.student.id} caption={IepText.CAPTION}>
    {#snippet cell(item, column)}
      {#if column.key === IepColumn.STUDENT}
        <a class="link" href={iepStudentRoute(item.student.id)}>{item.student.full_name}</a>
      {:else if column.key === IepColumn.STATUS}
        {@const status = iepListStatus(item)}
        <Badge label={status.label} tone={status.tone} />
      {:else if column.key === IepColumn.ACTIONS}
        {#if item.ready_to_mark}
          <IconButton label="{IepText.MARK_READY}: {item.student.full_name}" icon={Check} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} disabled={list.marking !== null} onclick={() => list.markReady(item)} />
        {:else}
          {ClassText.EMPTY_VALUE}
        {/if}
      {:else if column.key === IepColumn.NEEDS}
        {#if item.need_types.length === 1}
          {SPECIAL_NEED_LABEL[item.need_types[0]!]}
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
        {item.support_teacher ?? IepText.NOT_ASSIGNED}
      {:else if column.key === IepColumn.OWNERS}
        {#if item.owners.length === 1}
          {item.owners[0]}
        {:else if item.owners.length > 1}
          <ListPopover
            id="iep-owners-{item.student.id}"
            label="{item.owners.length} {IepText.OWNERS_MANY}"
            dialogLabel="{IepText.OWNERS_LIST}: {item.student.full_name}"
            groups={[{ items: item.owners.map((name) => ({ label: name })) }]}
          />
        {:else}
          {ClassText.EMPTY_VALUE}
        {/if}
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
        {iepCell(item, column.key)}
      {/if}
    {/snippet}
  </Table>
  <Pagination id="iep" slice={list.slice} pageSize={list.pageSize} onpage={(page) => list.goTo(page)} onpagesize={(size) => list.setPageSize(size)} />
{/if}

<style lang="scss">
  .link {
    color: var(--color-text);
    font-weight: 500;
    text-decoration: underline;
    text-underline-offset: 2px;
  }
</style>
