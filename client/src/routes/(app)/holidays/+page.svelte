<script lang="ts">
  import { onMount } from "svelte";
  import HolidayFormDialog from "#lib/components/holidays/HolidayFormDialog.svelte";
  import HolidayTable from "#lib/components/holidays/HolidayTable.svelte";
  import { Button, EmptyState, InlineLoader, PageHeader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ButtonLabel, ClassText, HolidayText } from "#lib/constants/copy.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { HolidayAdminState } from "#lib/stores/holiday-admin.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";

  const allowed = session.user?.permissions.includes(Permission.ATTENDANCE_MANAGE) ?? false;
  const admin = new HolidayAdminState();

  onMount(() => {
    if (allowed) admin.load();
  });
</script>

<section class="page">
  <PageHeader title={HolidayText.TITLE} subtitle={HolidayText.SUBTITLE}>
    {#snippet action()}
      {#if allowed && admin.status === LoadStatus.OK}
        <Button label={HolidayText.ADD} onclick={() => admin.openAdd()} />
      {/if}
    {/snippet}
  </PageHeader>

  {#if !allowed || admin.status === LoadStatus.FORBIDDEN}
    <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
  {:else if admin.status === LoadStatus.OK}
    <HolidayTable {admin} />
    <HolidayFormDialog {admin} />
  {:else if admin.status === LoadStatus.INVALID}
    <EmptyState title={HolidayText.NO_YEAR} />
  {:else if admin.status === LoadStatus.UNAVAILABLE || admin.status === LoadStatus.NOT_FOUND}
    <EmptyState title={HolidayText.FAILED_TITLE} message={HolidayText.FAILED_MESSAGE}>
      {#snippet action()}
        <Button label={ButtonLabel.TRY_AGAIN} onclick={() => admin.reload()} />
      {/snippet}
    </EmptyState>
  {:else}
    <InlineLoader label={HolidayText.LOADING} />
  {/if}
</section>

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
</style>
