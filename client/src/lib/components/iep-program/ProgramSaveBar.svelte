<script lang="ts">
  import { ActionBar } from "#lib/components/ui/index.ts";
  import { IepProgramText } from "#lib/constants/copy.ts";
  import type { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import { SECTION_TITLE, sectionNumber } from "#lib/utils/iep-program.ts";

  // Shown only while a section is edited, at the foot of the window so Save is always in reach however long the section is.
  let { state }: { state: IepProgramState } = $props();
</script>

{#if state.editing}
  <ActionBar label={IepProgramText.EDITING} cancelLabel={IepProgramText.CANCEL} saveLabel={IepProgramText.SAVE} form="program-form" saving={state.saving} disabled={!state.canSave} oncancel={() => state.cancel()}>
    {IepProgramText.EDITING} <strong>{sectionNumber(state.editing)}. {SECTION_TITLE[state.editing]}</strong>
  </ActionBar>
{/if}
