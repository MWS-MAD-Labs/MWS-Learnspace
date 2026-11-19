<script lang="ts">
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import InterventionStats from "#lib/components/mtss/InterventionStats.svelte";
  import InterventionFilters from "#lib/components/mtss/InterventionFilters.svelte";
  import InterventionTable from "#lib/components/mtss/InterventionTable.svelte";
  import { Button } from "#lib/components/ui/index.ts";
  import { InterventionText } from "#lib/constants/copy.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { classInterventionNewRoute, classRoute } from "#lib/constants/routes.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { MtssInterventionsState } from "#lib/stores/mtss-interventions.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";

  const classId = $derived(page.params.id ?? "");
  // A new list per class, so moving between classes never shows the old interventions.
  const list = $derived(new MtssInterventionsState(classId));
  const allowed = $derived(session.user?.permissions.includes(Permission.MTSS_READ) ?? false);

  // Someone who may not read MTSS has no such tab: this address goes back to the students.
  $effect(() => {
    if (session.user && !allowed) void goto(classRoute(classId), { replaceState: true });
  });

  $effect(() => {
    const current = list;
    if (!allowed) return;
    untrack(() => {
      void current.load();
      void current.loadSupport();
    });
  });
</script>

{#if allowed}
  <div class="page">
    <InterventionStats {list} />
    <div class="bar">
      <InterventionFilters {list} />
      {#if list.canStart}
        <Button label={InterventionText.START} onclick={() => goto(classInterventionNewRoute(classId))} />
      {/if}
    </div>
    <InterventionTable {list} today={schoolToday()} />
  </div>
{/if}

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--space-3);
  }
</style>
