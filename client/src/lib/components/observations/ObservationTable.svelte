<script lang="ts">
  import { ActionsMenu, Badge, EmptyState, Pagination, Table } from "#lib/components/ui/index.ts";
  import { ObservationText } from "#lib/constants/copy.ts";
  import { observationRoute } from "#lib/constants/routes.ts";
  import type { ObservationListState } from "#lib/stores/observation-list.svelte.ts";
  import { OBSERVATION_COLUMNS, ObservationColumn, STATUS_LABEL, STATUS_TONE, isOpen, observationCell } from "#lib/utils/observation.ts";
  import type { ObservationAssignment } from "#lib/validation/observation.ts";

  let { list, canManage, canReadStudents }: { list: ObservationListState; canManage: boolean; canReadStudents: boolean } = $props();

  const label = (item: ObservationAssignment) => `${ObservationText.ROW_ACTIONS}: ${item.student.full_name}, ${item.definition.title}`;
  const actions = (item: ObservationAssignment) => [
    { label: ObservationText.OPEN, action: () => list.openDetail(item) },
    ...(canReadStudents ? [{ label: ObservationText.HISTORY, action: () => list.openHistory(item) }] : []),
    ...(canManage && isOpen(item.status) ? [{ label: ObservationText.CANCEL_ACTION, action: () => list.openCancel(item) }] : []),
  ];
</script>

{#if list.slice && list.slice.total === 0}
  <EmptyState title={ObservationText.EMPTY} />
{:else if list.slice && list.data}
  <Table columns={OBSERVATION_COLUMNS} rows={list.data.items} rowKey={(item) => item.id} caption={ObservationText.CAPTION}>
    {#snippet cell(item, column)}
      {#if column.key === ObservationColumn.STUDENT}
        <a class="link" href={observationRoute(item.id)}>{item.student.full_name}</a>
      {:else if column.key === ObservationColumn.STATUS}
        <Badge label={STATUS_LABEL[item.status]} tone={STATUS_TONE[item.status]} />
      {:else if column.key === ObservationColumn.ACTIONS}
        <ActionsMenu id="observation-actions-{item.id}" label={label(item)} items={actions(item)} />
      {:else}
        {observationCell(item, column.key)}
      {/if}
    {/snippet}
    {#snippet footer()}
      <Pagination
        id="observations"
        slice={list.slice}
        pageSize={list.pageSize}
        onpage={(page) => list.goTo(page)}
        onpagesize={(size) => list.setPageSize(size)}
      />
    {/snippet}
  </Table>
{/if}

<style lang="scss">
  .link {
    color: var(--color-text);
    font-weight: 500;
    text-decoration: underline;
    text-underline-offset: 2px;
  }
</style>
