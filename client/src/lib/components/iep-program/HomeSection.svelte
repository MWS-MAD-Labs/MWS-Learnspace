<script lang="ts">
  import { Plus } from "@lucide/svelte";
  import { tick } from "svelte";
  import { AddButton, Button, EmptyState, Textarea, TextInput } from "#lib/components/ui/index.ts";
  import { IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";
  import { IepProgramSection } from "#lib/constants/iep-program.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonSize } from "#lib/constants/ui.ts";
  import type { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import { homeToFinish, isHomeItemFinished } from "#lib/utils/iep-program.ts";
  import type { IepProgramContent } from "#lib/validation/iep-program.ts";
  import AreaTable from "./AreaTable.svelte";
  import FoldRow from "./FoldRow.svelte";
  import ProgramSectionCard from "./ProgramSectionCard.svelte";

  // What is asked of the family: read as a table of headings; edited, a list that folds with one open at a time.
  let { state }: { state: IepProgramState } = $props();

  const saved = $derived(state.program!.content.HOME);
  const draft = $derived(state.draft as IepProgramContent["HOME"]);
  const editing = $derived(state.editing === IepProgramSection.HOME);

  const addItem = async () => {
    state.addItem();
    await tick();
    document.getElementById(`program-home-title-${state.openItem}`)?.focus();
  };
</script>

{#snippet view()}
  {#if saved.items.length === 0}
    <p class="muted">{IepProgramText.NOTHING_YET}</p>
  {:else}
    <AreaTable legend={IepProgramFieldText.ITEMS} column={IepProgramFieldText.ITEM_TITLE} textColumn={IepProgramFieldText.ITEM_TEXT} rows={saved.items.map((item) => ({ name: item.title, text: item.text }))} />
  {/if}
{/snippet}

{#snippet edit()}
  {#if draft.items.length === 0}
    <EmptyState title={IepProgramText.NO_ITEM_TITLE} message={IepProgramText.NO_ITEM_MESSAGE}>
      {#snippet action()}<Button label={IepProgramText.ADD_ITEM} size={ButtonSize.COMPACT} leading={Plus} onclick={addItem} />{/snippet}
    </EmptyState>
  {:else}
    <div class="head">
      <p class="name">{IepProgramFieldText.ITEMS} <span class="count">{draft.items.length}/{LIMITS.IEP_PROGRAM_POINTS_MAX}</span></p>
      <AddButton label={IepProgramText.ADD_ITEM} size={ButtonSize.COMPACT} disabled={draft.items.length >= LIMITS.IEP_PROGRAM_POINTS_MAX} onclick={addItem} />
    </div>
    <div class="list">
      {#each draft.items as item, index (item)}
        <FoldRow
          id="program-home-{index}"
          level={3}
          number={String(index + 1)}
          name={IepProgramFieldText.ITEM}
          text={item.title.trim() || item.text}
          finished={isHomeItemFinished(item)}
          open={state.openItem === index}
          removeLabel="{IepProgramText.REMOVE_ITEM} {index + 1}"
          ontoggle={() => (state.openItem = state.openItem === index ? -1 : index)}
          onremove={() => state.dropItem(index)}
        >
          <TextInput id="program-home-title-{index}" label={IepProgramFieldText.ITEM_TITLE} maxlength={LIMITS.IEP_PROGRAM_LINE_MAX} showCount bind:value={draft.items[index]!.title} />
          <Textarea id="program-home-text-{index}" label={IepProgramFieldText.ITEM_TEXT} rows={4} maxlength={LIMITS.IEP_PROGRAM_TEXT_MAX} bind:value={draft.items[index]!.text} />
        </FoldRow>
      {/each}
    </div>
  {/if}
{/snippet}

<ProgramSectionCard {state} section={IepProgramSection.HOME} {view} {edit} unfinished={editing && draft ? homeToFinish(draft) : undefined} />

<style lang="scss">
  .list {
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .name {
    margin: 0;
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .count {
    margin-inline-start: var(--space-2);
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 400;
  }
</style>
