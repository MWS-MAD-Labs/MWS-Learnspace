<script lang="ts">
  import IepPlanBoardForm from "./IepPlanBoardForm.svelte";
  import IepPlanStep from "./IepPlanStep.svelte";
  import { IepPlanBoardText } from "#lib/constants/copy.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { canWritePlans, hasEditableRow } from "#lib/utils/iep-plan-board.ts";

  // The page of the goals of a week: only the form to write them, for everyone or for groups. What was written is read on the Plan tab.
  const writes = $derived(canWritePlans(session.user?.permissions ?? []));
</script>

<IepPlanStep title={IepPlanBoardText.GROUPS_TITLE}>
  {#snippet children(board)}
    {#if writes && hasEditableRow(board.rows)}<IepPlanBoardForm {board} />{/if}
  {/snippet}
</IepPlanStep>
