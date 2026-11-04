<script lang="ts">
  import { onMount } from "svelte";
  import SchoolHourFormDialog from "#lib/components/school-hours/SchoolHourFormDialog.svelte";
  import SchoolHourTable from "#lib/components/school-hours/SchoolHourTable.svelte";
  import { Button, EmptyState, ErrorState, InlineLoader, PageHeader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassText, SchoolHourText } from "#lib/constants/copy.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { SchoolHourAdminState } from "#lib/stores/school-hour-admin.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";

  const allowed = session.user?.permissions.includes(Permission.ATTENDANCE_MANAGE) ?? false;
  const admin = new SchoolHourAdminState();

  onMount(() => {
    if (allowed) admin.load();
  });
</script>

<section class="page">
  <PageHeader title={SchoolHourText.TITLE} subtitle={SchoolHourText.SUBTITLE}>
    {#snippet action()}
      {#if allowed && admin.status === LoadStatus.OK}
        <Button label={SchoolHourText.ADD} onclick={() => admin.openAdd()} />
      {/if}
    {/snippet}
  </PageHeader>

  {#if !allowed || admin.status === LoadStatus.FORBIDDEN}
    <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
  {:else if admin.status === LoadStatus.OK}
    <SchoolHourTable {admin} />
    <SchoolHourFormDialog {admin} />
  {:else if admin.status === LoadStatus.UNAVAILABLE || admin.status === LoadStatus.NOT_FOUND}
    <ErrorState title={SchoolHourText.FAILED_TITLE} onretry={() => admin.reload()} />
  {:else}
    <InlineLoader label={SchoolHourText.LOADING} />
  {/if}
</section>

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
</style>
