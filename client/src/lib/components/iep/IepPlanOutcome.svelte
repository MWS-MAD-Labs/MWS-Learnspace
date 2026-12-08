<script lang="ts">
  import IepWeekNarrative from "./IepWeekNarrative.svelte";
  import IepPlanStep from "./IepPlanStep.svelte";
  import { IepWeekNarrativeText } from "#lib/constants/copy.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { canWritePlans } from "#lib/utils/iep-plan-board.ts";

  // The page where the outcome of a week are written; they are read on the Plan tab.
  const writes = $derived(canWritePlans(session.user?.permissions ?? []));
</script>

<IepPlanStep title={IepWeekNarrativeText.TITLE}>
  {#snippet children(board)}
    {#if writes}<IepWeekNarrative week={board.week!} heading={false} previous={board.weeks[board.weeks.indexOf(board.week!) - 1] ?? null} />{/if}
  {/snippet}
</IepPlanStep>
