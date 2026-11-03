<script lang="ts">
  import { onMount } from "svelte";
  import ClassAnalyticsTable from "#lib/components/classes/ClassAnalyticsTable.svelte";
  import { Button, EmptyState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ButtonLabel, ClassAnalyticsText, ClassText, RecapText } from "#lib/constants/copy.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { ClassAnalyticsState } from "#lib/stores/class-analytics.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";

  const allowed = session.user?.permissions.includes(Permission.ATTENDANCE_READ) ?? false;
  const analytics = new ClassAnalyticsState();

  onMount(() => {
    if (allowed) analytics.load();
  });
</script>

{#if !allowed}
  <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
{:else if analytics.status === LoadStatus.OK || (analytics.status === LoadStatus.LOADING && analytics.rows.length > 0)}
  {#if analytics.status === LoadStatus.LOADING}
    <InlineLoader label={ClassAnalyticsText.LOADING} />
  {/if}
  <ClassAnalyticsTable {analytics} />
{:else if analytics.status === LoadStatus.INVALID}
  <EmptyState title={analytics.message ?? RecapText.NO_YEAR} />
{:else if analytics.status === LoadStatus.UNAVAILABLE || analytics.status === LoadStatus.FORBIDDEN || analytics.status === LoadStatus.NOT_FOUND}
  <EmptyState title={ClassAnalyticsText.FAILED_TITLE} message={ClassAnalyticsText.FAILED_MESSAGE}>
    {#snippet action()}
      <Button label={ButtonLabel.TRY_AGAIN} onclick={() => analytics.reload()} />
    {/snippet}
  </EmptyState>
{:else}
  <InlineLoader label={ClassAnalyticsText.LOADING} />
{/if}
