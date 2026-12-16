<script lang="ts">
  import { goto } from "$app/navigation";
  import NarrativeApprovals from "#lib/components/class-narrative/NarrativeApprovals.svelte";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { Route } from "#lib/constants/routes.ts";
  import { narrativeApprovals } from "#lib/stores/narrative-approvals.svelte.ts";

  // Someone who reviews no narrative has nothing here: the address goes to the classes.
  $effect(() => {
    if (narrativeApprovals.status === LoadStatus.OK && !narrativeApprovals.isReviewer) void goto(Route.CLASSES, { replaceState: true });
  });
</script>

<NarrativeApprovals approvals={narrativeApprovals} />
