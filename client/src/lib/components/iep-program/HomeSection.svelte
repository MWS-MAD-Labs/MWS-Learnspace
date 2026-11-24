<script lang="ts">
  import { Trash2 } from "@lucide/svelte";
  import { IconButton, TextInput, Textarea } from "#lib/components/ui/index.ts";
  import { IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";
  import { IepProgramSection } from "#lib/constants/iep-program.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import type { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import { emptyHomeItem } from "#lib/utils/iep-program.ts";
  import type { IepProgramContent } from "#lib/validation/iep-program.ts";
  import AddRow from "./AddRow.svelte";
  import ProgramSectionCard from "./ProgramSectionCard.svelte";

  let { state }: { state: IepProgramState } = $props();

  const saved = $derived(state.program!.content.HOME);
  const draft = $derived(state.draft as IepProgramContent["HOME"]);
</script>

{#snippet view()}
  {#if saved.items.length === 0}
    <p class="muted">{IepProgramText.NOTHING_YET}</p>
  {:else}
    <ul class="bullets">
      {#each saved.items as item, index (index)}
        <li>
          {#if item.title}<strong class="title">{item.title}</strong>{/if}
          <p class="text">{item.text}</p>
        </li>
      {/each}
    </ul>
  {/if}
{/snippet}

{#snippet edit()}
  <div class="stack">
    {#each draft.items as item, index (index)}
      <section class="item" aria-label="{IepProgramFieldText.ITEMS} {index + 1}">
        <div class="item-head">
          <h3>{IepProgramFieldText.ITEMS} {index + 1}</h3>
          <IconButton label="{IepProgramText.REMOVE_ITEM} {index + 1}" icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => draft.items.splice(index, 1)} />
        </div>
        <TextInput id="program-home-title-{index}" label={IepProgramFieldText.ITEM_TITLE} maxlength={LIMITS.IEP_PROGRAM_LINE_MAX} showCount bind:value={item.title} />
        <Textarea id="program-home-text-{index}" label={IepProgramFieldText.ITEM_TEXT} rows={3} maxlength={LIMITS.IEP_PROGRAM_TEXT_MAX} bind:value={item.text} />
      </section>
    {/each}
    {#if draft.items.length < LIMITS.IEP_PROGRAM_POINTS_MAX}
      <AddRow label={IepProgramText.ADD_ITEM} onclick={() => draft.items.push(emptyHomeItem())} />
    {/if}
    <p class="count">{draft.items.length}/{LIMITS.IEP_PROGRAM_POINTS_MAX}</p>
  </div>
{/snippet}

<ProgramSectionCard {state} section={IepProgramSection.HOME} {view} {edit} />

<style lang="scss">
  // The items as the school writes them: a bullet, the heading in bold, then what is asked of the family.
  .bullets {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin: 0;
    padding-inline-start: var(--space-5, var(--space-4));
    font-size: var(--text-sm);
    line-height: 1.7;
  }

  .title {
    display: block;
    font-size: var(--text-md);
    font-weight: 700;
    line-height: 1.5;
  }

  .text {
    margin: 0;
    overflow-wrap: anywhere;
  }

  .item {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding-top: var(--space-4);
    border-top: 1px solid var(--color-border-subtle);

    &:first-child {
      padding-top: 0;
      border-top: 0;
    }
  }

  .item-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
  }

  h3 {
    margin: 0;
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .count {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    text-align: right;
  }
</style>
