<script lang="ts">
  import { onMount } from "svelte";
  import AssignDialog from "#lib/components/observations/AssignDialog.svelte";
  import ObservationCancelDialog from "#lib/components/observations/ObservationCancelDialog.svelte";
  import ObservationTable from "#lib/components/observations/ObservationTable.svelte";
  import { Button, EmptyState, ErrorState, InlineLoader, Select } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ObservationText } from "#lib/constants/copy.ts";
  import { ObservationStatus } from "#lib/constants/observation.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { ObservationAssignState } from "#lib/stores/observation-assign.svelte.ts";
  import { ALL_STATUSES, ObservationListState } from "#lib/stores/observation-list.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { STATUS_LABEL } from "#lib/utils/observation.ts";

  const permissions = $derived(session.user?.permissions ?? []);
  const canManage = $derived(permissions.includes(Permission.OBSERVATION_MANAGE));
  const canRead = $derived(permissions.includes(Permission.OBSERVATION_READ));

  const list = new ObservationListState();
  const assign = new ObservationAssignState(() => list.load());
  type StatusFilter = ObservationStatus | typeof ALL_STATUSES;
  const statusOptions: { value: StatusFilter; label: string }[] = [
    { value: ALL_STATUSES, label: ObservationText.ALL_STATUSES },
    ...Object.values(ObservationStatus).map((status) => ({ value: status, label: STATUS_LABEL[status] })),
  ];

  onMount(() => {
    list.load();
  });
</script>

<div class="bar">
  <Select
    id="observation-status"
    label={ObservationText.STATUS_LABEL}
    options={statusOptions}
    value={list.filter}
    onchange={(value) => list.setFilter(value)}
  />
  {#if canManage}
    <Button label={ObservationText.ASSIGN} onclick={() => assign.open()} />
  {/if}
</div>

{#if list.status === LoadStatus.OK && list.data}
  <ObservationTable {list} {canManage} canReadStudents={canRead} />
  <ObservationCancelDialog {list} />
{:else if list.status === LoadStatus.FORBIDDEN}
  <EmptyState title={ObservationText.FORBIDDEN_TITLE} message={ObservationText.FORBIDDEN_MESSAGE} />
{:else if list.status === LoadStatus.UNAVAILABLE || list.status === LoadStatus.NOT_FOUND}
  <ErrorState title={ObservationText.FAILED_TITLE} onretry={() => list.load()} />
{:else}
  <InlineLoader label={ObservationText.LOADING} />
{/if}

{#if canManage}
  <AssignDialog {assign} />
{/if}

<style lang="scss">
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--space-3);
  }
</style>
