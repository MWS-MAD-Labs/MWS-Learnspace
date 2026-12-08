<script lang="ts">
  import { Select } from "#lib/components/ui/index.ts";
  import IepPlanBoardEdit from "./IepPlanBoardEdit.svelte";
  import IepPlanBoardForm from "./IepPlanBoardForm.svelte";
  import IepPlanStep from "./IepPlanStep.svelte";
  import { IepPlanBoardText } from "#lib/constants/copy.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { canWritePlans, hasEditableRow, savedGroupTitle } from "#lib/utils/iep-plan-board.ts";

  // The page of the goals of a week: one form to write them, for everyone or for groups. A group already written is picked to change its goals
  // in the same form; what was written is read on the Plan tab.
  const writes = $derived(canWritePlans(session.user?.permissions ?? []));
  const NEW = "";
</script>

<IepPlanStep title={IepPlanBoardText.GROUPS_TITLE}>
  {#snippet children(board)}
    {#if writes && hasEditableRow(board.rows)}
      {@const written = board.saved.filter((info) => info.id !== null && info.editable)}
      {#if written.length > 0}
        <Select
          id="iep-goals-target"
          label={IepPlanBoardText.WRITE_FOR}
          options={[{ value: NEW, label: IepPlanBoardText.NEW_GOALS }, ...written.map((info) => ({ value: info.id!, label: savedGroupTitle(board.saved, board.saved.indexOf(info)) }))]}
          value={board.editing?.id ?? NEW}
          onchange={(value) => {
            const info = written.find((item) => item.id === value);
            if (info) board.openEdit(info);
            else board.cancelEdit();
          }}
        />
      {/if}
      {#if board.editing}<IepPlanBoardEdit {board} />{:else}<IepPlanBoardForm {board} />{/if}
    {/if}
  {/snippet}
</IepPlanStep>
