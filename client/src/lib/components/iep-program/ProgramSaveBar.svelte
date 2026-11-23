<script lang="ts">
  import { Button } from "#lib/components/ui/index.ts";
  import { IepProgramText } from "#lib/constants/copy.ts";
  import { ButtonType, ButtonVariant } from "#lib/constants/ui.ts";
  import type { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import { SECTION_TITLE, sectionNumber } from "#lib/utils/iep-program.ts";

  // Shown only while a section is edited, at the foot of the window so Save is always in reach however long the section is.
  let { state }: { state: IepProgramState } = $props();
</script>

{#if state.editing}
  <div class="bar" role="region" aria-label={IepProgramText.EDITING}>
    <p>{IepProgramText.EDITING} <strong>{sectionNumber(state.editing)}. {SECTION_TITLE[state.editing]}</strong></p>
    <div class="actions">
      <Button label={IepProgramText.CANCEL} variant={ButtonVariant.GHOST} onclick={() => state.cancel()} />
      <Button label={IepProgramText.SAVE} type={ButtonType.SUBMIT} form="program-form" loading={state.saving} disabled={!state.canSave} />
    </div>
  </div>
{/if}

<style lang="scss">
  .bar {
    position: sticky;
    bottom: var(--space-4);
    z-index: 5;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--color-primary);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    box-shadow: var(--shadow-md, 0 4px 16px rgb(0 0 0 / 12%));
    font-size: var(--text-sm);
  }

  p {
    margin: 0;
  }

  .actions {
    display: flex;
    gap: var(--space-2);
  }
</style>
