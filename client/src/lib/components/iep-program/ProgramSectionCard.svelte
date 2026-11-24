<script lang="ts">
  import { Pencil } from "@lucide/svelte";
  import type { Snippet } from "svelte";
  import { Card, IconButton } from "#lib/components/ui/index.ts";
  import { IepProgramText } from "#lib/constants/copy.ts";
  import type { IepProgramSection } from "#lib/constants/iep-program.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import type { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import { SECTION_TITLE, canEditSection, needsFilling, sectionNumber } from "#lib/utils/iep-program.ts";

  // One numbered section of the IEP: read as it was saved, or edited in place with Save and Cancel in the bar at the foot of the page.
  let { state: program, section, view, edit }: { state: IepProgramState; section: IepProgramSection; view: Snippet; edit: Snippet } = $props();

  const editing = $derived(program.editing === section);
  const mayEdit = $derived(program.program !== null && canEditSection(program.program, section) && program.editing === null);
</script>

<div class="card" class:editing class:needed={program.program !== null && needsFilling(program.program, section)} id="program-{section}">
  <Card>
    <section class="section" aria-labelledby="program-title-{section}">
      <header class="head">
        <h2 id="program-title-{section}"><span class="number">{sectionNumber(section)}</span>{SECTION_TITLE[section]}</h2>
        {#if mayEdit}
          <IconButton label={IepProgramText.EDIT} icon={Pencil} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => program.edit(section)} />
        {/if}
      </header>
      {#if editing}
        <form
          id="program-form"
          class="body"
          onsubmit={(event) => {
            event.preventDefault();
            program.save();
          }}
        >
          {@render edit()}
          {#if program.refusal}<p class="refusal" role="alert">{program.refusal}</p>{/if}
        </form>
      {:else}
        <div class="body">{@render view()}</div>
      {/if}
    </section>
  </Card>
</div>

<style lang="scss">
  // The cards stop below the top edge when the index jumps to them.
  .card {
    scroll-margin-top: var(--space-4);

    // A section still to be filled before sending: a thin border in the warning colour, taken off once it holds something.
    &.needed :global(.card) {
      border-color: var(--color-warning);
    }

    &.editing :global(.card) {
      border-color: var(--color-primary);
    }
  }

  .section {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  h2 {
    display: flex;
    align-items: baseline;
    gap: var(--space-3);
    margin: 0;
    font-size: var(--text-md);
    font-weight: 600;
  }

  .number {
    margin-inline-end: var(--space-2);
    color: var(--color-primary);
    font-variant-numeric: tabular-nums;
  }

  .body {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  // What the sections write inside it, with the same look in every section.
  .body :global {
    @include program-form;
  }

  .refusal {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
