<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import IepStudentTable from "#lib/components/iep/IepStudentTable.svelte";
  import { ErrorState, InlineLoader, PageHeader, Select } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepText } from "#lib/constants/copy.ts";
  import { ALL_PLAN_STATUSES, IepPlanStatus } from "#lib/constants/iep.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { Route } from "#lib/constants/routes.ts";
  import { IepListState } from "#lib/stores/iep-list.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { PLAN_STATUS_LABEL } from "#lib/utils/iep.ts";

  const allowed = $derived(session.user?.permissions.includes(Permission.IEP_READ) ?? false);
  const list = new IepListState();
  type StatusFilter = IepPlanStatus | typeof ALL_PLAN_STATUSES;
  const statusOptions: { value: StatusFilter; label: string }[] = [
    { value: ALL_PLAN_STATUSES, label: IepText.ALL_STATUSES },
    ...Object.values(IepPlanStatus).map((status) => ({ value: status, label: PLAN_STATUS_LABEL[status] })),
  ];

  // Someone with no part in the IEP has no business here: this address goes home.
  $effect(() => {
    if (session.user && !allowed) void goto(Route.HOME, { replaceState: true });
  });

  onMount(() => {
    if (allowed) list.load();
  });
</script>

{#if allowed}
  <section class="page">
    <PageHeader title={IepText.TITLE} />
    <div class="bar">
      <Select id="iep-status" label={IepText.STATUS_LABEL} options={statusOptions} value={list.filter} onchange={(value) => list.setFilter(value)} />
    </div>
    {#if list.status === LoadStatus.OK && list.data}
      <IepStudentTable {list} />
    {:else if list.status === LoadStatus.UNAVAILABLE || list.status === LoadStatus.FORBIDDEN || list.status === LoadStatus.NOT_FOUND}
      <ErrorState title={IepText.FAILED_TITLE} onretry={() => list.load()} />
    {:else}
      <InlineLoader label={IepText.LOADING} />
    {/if}
  </section>
{/if}

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }

  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--space-3);
  }
</style>
