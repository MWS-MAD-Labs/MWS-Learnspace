<script lang="ts">
  import { Badge, EmptyState, ListPopover, Pagination, Table } from "#lib/components/ui/index.ts";
  import { ClassText, IepText } from "#lib/constants/copy.ts";
  import { BadgeTone } from "#lib/constants/ui.ts";
  import { iepStudentRoute } from "#lib/constants/routes.ts";
  import type { IepListState } from "#lib/stores/iep-list.svelte.ts";
  import { IepColumn, iepColumns, PLAN_STATUS_LABEL, PLAN_STATUS_TONE, SPECIAL_NEED_LABEL, iepCell, outstandingItems } from "#lib/utils/iep.ts";

  // The table of students, as the students of a class: names open the student's IEP.
  let { list, reviewer = false }: { list: IepListState; reviewer?: boolean } = $props();
</script>

{#if list.slice && list.slice.total === 0}
  <EmptyState title={list.search.trim() !== "" ? ClassText.NO_MATCH : IepText.EMPTY} />
{:else if list.slice && list.data}
  <Table columns={iepColumns(reviewer, list.data.items)} rows={list.data.items} rowKey={(item) => item.student.id} caption={IepText.CAPTION} stackOnMobile={false} stickyFirst>
    {#snippet cell(item, column)}
      {#if column.key === IepColumn.STUDENT}
        <a class="name" href={iepStudentRoute(item.student.id)}>{item.student.full_name}</a>
      {:else if column.key === IepColumn.STATUS}
        <Badge label={PLAN_STATUS_LABEL[item.plan_status]} tone={PLAN_STATUS_TONE[item.plan_status]} />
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
    color: var(--color-primary);
    font-weight: 500;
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
</style>
