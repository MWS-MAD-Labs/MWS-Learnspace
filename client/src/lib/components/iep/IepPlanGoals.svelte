<script lang="ts">
  import IepPlanBoardForm from "./IepPlanBoardForm.svelte";
  import IepPlanStep from "./IepPlanStep.svelte";
  import { IepPlanBoardText } from "#lib/constants/copy.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { canWritePlans, hasEditableRow } from "#lib/utils/iep-plan-board.ts";

  // The page of the goals of a week: one form with the goals already written in it. Adding a goal adds, changing one changes it for all its students.
  const writes = $derived(canWritePlans(session.user?.permissions ?? []));
</script>

<IepPlanStep title={IepPlanBoardText.GROUPS_TITLE}>
  {#snippet children(board)}
    {#if writes && hasEditableRow(board.rows)}<IepPlanBoardForm {board} />{/if}
  {/snippet}
</IepPlanStep>
