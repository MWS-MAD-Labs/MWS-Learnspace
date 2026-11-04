<script lang="ts">
  import { onMount } from "svelte";
  import CommonHolidayDialog from "#lib/components/holidays/CommonHolidayDialog.svelte";
  import HolidayFormDialog from "#lib/components/holidays/HolidayFormDialog.svelte";
  import HolidayTable from "#lib/components/holidays/HolidayTable.svelte";
  import { Button, EmptyState, ErrorState, InlineLoader, PageHeader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassText, HolidayText } from "#lib/constants/copy.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { HolidayAdminState } from "#lib/stores/holiday-admin.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";

  const allowed = session.user?.permissions.includes(Permission.ATTENDANCE_MANAGE) ?? false;
  const admin = new HolidayAdminState();

  onMount(() => {
    if (allowed) admin.load();
  });
</script>

<section class="page">
  <PageHeader title={HolidayText.TITLE}>
    {#snippet action()}
      {#if allowed && admin.status === LoadStatus.OK}
        <div class="actions">
          <Button label={HolidayText.ADD_COMMON} variant={ButtonVariant.OUTLINE} onclick={() => admin.openCommon()} />
          <Button label={HolidayText.ADD} onclick={() => admin.openAdd()} />
        </div>
      {/if}
    {/snippet}
  </PageHeader>

  {#if !allowed || admin.status === LoadStatus.FORBIDDEN}
    <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
  {:else if admin.status === LoadStatus.OK}
    <HolidayTable {admin} />
    <HolidayFormDialog {admin} />
    <CommonHolidayDialog {admin} />
  {:else if admin.status === LoadStatus.INVALID}
    <EmptyState title={HolidayText.NO_YEAR} />
  {:else if admin.status === LoadStatus.UNAVAILABLE || admin.status === LoadStatus.NOT_FOUND}
    <ErrorState title={HolidayText.FAILED_TITLE} onretry={() => admin.reload()} />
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

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }
</style>
