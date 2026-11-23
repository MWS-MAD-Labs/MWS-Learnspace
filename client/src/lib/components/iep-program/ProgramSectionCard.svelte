<script lang="ts">
  import type { Snippet } from "svelte";
  import { Button, Card } from "#lib/components/ui/index.ts";
  import { IepProgramText } from "#lib/constants/copy.ts";
  import type { IepProgramSection } from "#lib/constants/iep-program.ts";
  import { ButtonType, ButtonVariant } from "#lib/constants/ui.ts";
  import type { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import { SECTION_TITLE, canEditSection, sectionNumber } from "#lib/utils/iep-program.ts";

  // One numbered section of the IEP: read as it was saved, or edited with Save and Cancel under it.
  let { state: program, section, view, edit }: { state: IepProgramState; section: IepProgramSection; view: Snippet; edit: Snippet } = $props();

  const editing = $derived(program.editing === section);
  const mayEdit = $derived(program.program !== null && canEditSection(program.program, section) && program.editing === null);
</script>

<Card>
  <section class="section" aria-labelledby="program-{section}">
    <header class="head">
      <h2 id="program-{section}"><span class="number">{sectionNumber(section)}</span> {SECTION_TITLE[section]}</h2>
      {#if mayEdit}
        <Button label={IepProgramText.EDIT} variant={ButtonVariant.OUTLINE} onclick={() => program.edit(section)} />
      {/if}
    </header>
    {#if editing}
      <form
        class="form"
        onsubmit={(event) => {
          event.preventDefault();
          program.save();
        }}
      >
        <div class="body">{@render edit()}</div>
        {#if program.refusal}<p class="refusal" role="alert">{program.refusal}</p>{/if}
        <div class="actions">
          <Button label={IepProgramText.CANCEL} variant={ButtonVariant.GHOST} onclick={() => program.cancel()} />
          <Button label={IepProgramText.SAVE} type={ButtonType.SUBMIT} loading={program.saving} disabled={!program.canSave} />
        </div>
      </form>
    {:else}
      <div class="body">{@render view()}</div>
    {/if}
  </section>
</Card>

<style lang="scss">
  .section,
  .form {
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
    margin: 0;
    font-size: var(--text-md);
    font-weight: 600;
  }

  .number {
    color: var(--color-primary);
  }

  // What the sections write inside it, with the same look in every section.
  .body :global {
    @include program-form;
  }

  .actions {
    display: flex;
    justify-content: flex-end;
    gap: var(--space-2);
  }

  .refusal {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
