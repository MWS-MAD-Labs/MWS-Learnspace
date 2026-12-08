<script lang="ts">
  import IepWeekScoring from "./IepWeekScoring.svelte";
  import IepPlanStep from "./IepPlanStep.svelte";
  import { IepScoringText } from "#lib/constants/copy.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { canWritePlans } from "#lib/utils/iep-plan-board.ts";

  // The page where the scores of a week are written; they are read on the Plan tab.
  const writes = $derived(canWritePlans(session.user?.permissions ?? []));
</script>

<IepPlanStep title={IepScoringText.TITLE}>
  {#snippet children(board)}
    {#if writes}<IepWeekScoring week={board.week!} heading={false} />{/if}
  {/snippet}
</IepPlanStep>
