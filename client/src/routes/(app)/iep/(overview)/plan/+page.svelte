<script lang="ts">
  import { goto } from "$app/navigation";
  import IepPlanBoard from "#lib/components/iep/IepPlanBoard.svelte";
  import { Route } from "#lib/constants/routes.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { visibleIepTabs } from "#lib/utils/iep-tabs.ts";
  import { IepProgramTabLabel } from "#lib/constants/copy.ts";

  // The Plan tab is for the people who write it and the coordinator who decides on it: the address of anyone else goes back to the overview.
  const allowed = $derived(visibleIepTabs(session.user?.permissions ?? []).some((tab) => tab.label === IepProgramTabLabel.PLAN));

  $effect(() => {
    if (session.user && !allowed) void goto(Route.IEP, { replaceState: true });
  });
</script>

{#if allowed}<IepPlanBoard />{/if}
