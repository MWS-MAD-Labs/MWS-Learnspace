<script lang="ts">
  import { untrack } from "svelte";
  import { page } from "$app/state";
  import RecapCharts from "#lib/components/recap/RecapCharts.svelte";
  import RecapPeriodBar from "#lib/components/recap/RecapPeriodBar.svelte";
  import RecapTable from "#lib/components/recap/RecapTable.svelte";
  import { Download } from "@lucide/svelte";
  import { Button, EmptyState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ButtonLabel, ClassText, RecapText } from "#lib/constants/copy.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { AttendanceRecapState } from "#lib/stores/attendance-recap.svelte.ts";

  const recap = $derived(new AttendanceRecapState(page.params.id ?? ""));

  // load() reads its own state before it awaits; untrack keeps those reads from re-running it.
  $effect(() => {
    const state = recap;
    untrack(() => state.load());
  });
</script>

<section class="recap">
  {#if recap.period.year}
    <div class="toolbar">
      <RecapPeriodBar period={recap.period} />
      <Button label={RecapText.EXPORT} icon={Download} variant={ButtonVariant.OUTLINE} disabled={!recap.canExport} onclick={() => recap.exportCsv()} />
    </div>
  {/if}

  {#if recap.status === LoadStatus.OK}
    {#if recap.truncated}
      <p class="note">{RecapText.TRUNCATED}</p>
    {/if}
    {#if recap.recap && recap.recap.students.length > 0}
      <RecapCharts data={recap.recap} />
    {/if}
    <RecapTable {recap} />
  {:else if recap.status === LoadStatus.INVALID}
    <EmptyState title={recap.message ?? RecapText.NOT_STARTED} />
  {:else if recap.status === LoadStatus.FORBIDDEN}
    <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
  {:else if recap.status === LoadStatus.NOT_FOUND}
    <EmptyState title={ClassText.NOT_FOUND_TITLE} message={ClassText.NOT_FOUND_MESSAGE} />
  {:else if recap.status === LoadStatus.UNAVAILABLE}
    <EmptyState title={ClassText.FAILED_TITLE} message={ClassText.FAILED_MESSAGE}>
      {#snippet action()}
        <Button label={ButtonLabel.TRY_AGAIN} onclick={() => recap.reload()} />
      {/snippet}
    </EmptyState>
  {:else}
    <InlineLoader label={RecapText.LOADING} />
  {/if}
</section>

<style lang="scss">
  .recap {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--space-4);
  }

  .note {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
