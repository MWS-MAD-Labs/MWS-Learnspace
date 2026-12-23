<script lang="ts">
  import type { Snippet } from "svelte";
  import { ActionsMenu, Badge, Button, Card } from "#lib/components/ui/index.ts";
  import type { ActionMenuItem } from "#lib/components/ui/ActionsMenu.svelte";
  import IepNoteList from "#lib/components/iep/IepNoteList.svelte";
  import { IepNoteText, IepProgramText } from "#lib/constants/copy.ts";
  import type { IepProgramSection } from "#lib/constants/iep-program.ts";
  import { BadgeTone, ButtonSize, ButtonType, ButtonVariant } from "#lib/constants/ui.ts";
  import type { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import { SECTION_TITLE, canEditSection, canResolveNotes, doneWaits, isReviewing, isSectionDone, needsFilling, offersDone, positionLabel, sectionChoices, sectionNotes, sectionNumber } from "#lib/utils/iep-program.ts";

  // One numbered section of the IEP, shown alone, with the notes of the coordinator on it under what it says: Done and its actions at the top right, read as saved or edited in place, and at the
  // foot the way to the sections beside it and the list of all, or Cancel and Save while it is edited. `more` adds actions of the section to the menu.
  type Props = { state: IepProgramState; section: IepProgramSection; view: Snippet; edit: Snippet; more?: readonly ActionMenuItem[] };
  let { state: program, section, view, edit, more = [] }: Props = $props();

  const editing = $derived(program.editing === section);
  const doc = $derived(program.program!);
  const mayEdit = $derived(canEditSection(doc, section) && program.editing === null);
  const done = $derived(isSectionDone(doc, section));
  const items = $derived<ActionMenuItem[]>([
    ...(mayEdit ? [{ label: IepProgramText.EDIT, action: () => program.edit(section) }, ...more] : []),
    ...(isReviewing(doc) && !editing ? [{ label: IepNoteText.ADD, action: () => program.openNote(section) }] : []),
    ...(program.canReopenSection(section) ? [{ label: IepProgramText.REOPEN_SECTION, action: () => void program.reopenSection(section) }] : []),
  ]);
  const title = $derived(SECTION_TITLE[section]);
  const sections = $derived(sectionChoices(doc, section).map(({ section: target, ...choice }) => ({ ...choice, action: () => program.go(target) })));
</script>

<div class="card" class:editing class:needed={needsFilling(doc, section) && !done} id="program-{section}">
  <Card>
    <section class="section" aria-labelledby="program-title-{section}">
      <header class="head">
        <h2 id="program-title-{section}"><span class="number">{sectionNumber(section)}</span>{title}</h2>
        {#if !editing}
          <div class="tools">
            {#if done}<Badge label={IepProgramText.DONE_BADGE} tone={BadgeTone.SUCCESS} />{/if}
            {#if offersDone(doc, section)}
              <Button label={IepProgramText.DONE} size={ButtonSize.COMPACT} disabled={!program.canMarkDone(section)} title={doneWaits(doc, section)} loading={program.saving} onclick={() => program.markDone(section)} />
            {/if}
            {#if items.length > 0}<ActionsMenu id="program-actions-{section}" label="{title} {IepProgramText.SECTION_ACTIONS}" {items} />{/if}
          </div>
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
      <IepNoteList notes={sectionNotes(doc, section)} state={program} canWrite={canResolveNotes(doc)} canManage={doc.can_manage} disabled={program.editing !== null} />
      <footer class="foot">
        {#if editing}
          <span class="where">{IepProgramText.EDITING} {title}</span>
          <div class="buttons">
            <Button label={IepProgramText.CANCEL} size={ButtonSize.COMPACT} variant={ButtonVariant.OUTLINE} onclick={() => program.cancel()} />
            <Button label={IepProgramText.SAVE} size={ButtonSize.COMPACT} type={ButtonType.SUBMIT} form="program-form" loading={program.saving} disabled={!program.canSave} />
          </div>
        {:else}
          <Button label={IepProgramText.PREVIOUS} size={ButtonSize.COMPACT} variant={ButtonVariant.OUTLINE} disabled={!program.hasPrevious} onclick={() => program.previous()} />
          <ActionsMenu id="program-sections" label={IepProgramText.GO_TO_SECTION} text={positionLabel(section)} items={sections} />
          <Button label={IepProgramText.NEXT} size={ButtonSize.COMPACT} variant={ButtonVariant.OUTLINE} disabled={!program.hasNext} onclick={() => program.next()} />
        {/if}
      </footer>
    </section>
  </Card>
</div>

<style lang="scss">
  .card {
    // A section still to be filled before it can be marked Done: a thin border in the warning colour, taken off once it holds something.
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
    min-height: 2rem;
  }

  .tools {
    display: flex;
    align-items: center;
    gap: var(--space-2);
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

  .foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding-top: var(--space-4);
    border-top: 1px solid var(--color-border-subtle);
  }

  .where {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;
  }

  .buttons {
    display: flex;
    gap: var(--space-2);
  }

  .refusal {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
