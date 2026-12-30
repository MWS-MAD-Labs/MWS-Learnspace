<script lang="ts">
  import { Plus, Trash2 } from "@lucide/svelte";
  import { Button, IconButton, TextInput } from "#lib/components/ui/index.ts";
  import { IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonSize, ButtonVariant, IconButtonSize, KeyboardKey } from "#lib/constants/ui.ts";
  import { isListed } from "#lib/utils/iep-program.ts";

  // A list of short lines, such as the accommodations of one kind; with `onchange` they are taken out and new ones written under them.
  type Props = { id: string; items: readonly string[]; max: number; addLabel: string; removeLabel: string; placeholder: string; onchange?: (items: string[]) => void };

  let { id, items, max, addLabel, removeLabel, placeholder, onchange }: Props = $props();
  let written = $state("");

  const full = $derived(items.length >= LIMITS.IEP_PROGRAM_ITEMS_MAX);
  const listed = $derived(isListed(items, written));
  const canAdd = $derived(written.trim() !== "" && !full && !listed);
  const add = () => {
    if (!canAdd) return;
    onchange?.([...items, written.trim()]);
    written = "";
  };
  // Enter adds the line; it does not save the section and lose what was typed.
  const onkeydown = (event: KeyboardEvent) => {
    if (event.key !== KeyboardKey.ENTER || !(event.target instanceof HTMLInputElement)) return;
    event.preventDefault();
    add();
  };
</script>

{#if items.length === 0 && !onchange}
  <p class="empty">{IepProgramText.NOTHING_YET}</p>
{:else}
  <div class="panel">
    {#if items.length > 0}
      <ul>
        {#each items as item, index (index)}
          <li>
            <span class="text">{item}</span>
            {#if onchange}
              <IconButton label="{removeLabel} {index + 1}" icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => onchange(items.filter((_, at) => at !== index))} />
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
    {#if onchange}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class="new" {onkeydown}>
        <TextInput id="{id}-new" label={addLabel} {placeholder} maxlength={max} showCount disabled={full} error={listed ? IepProgramFieldText.DUPLICATE_ERROR : undefined} bind:value={written} />
        <div class="button"><Button label={IepProgramText.ADD} size={ButtonSize.COMPACT} variant={ButtonVariant.OUTLINE} leading={Plus} disabled={!canAdd} onclick={add} /></div>
        {#if !listed}<p class="total">{items.length}/{LIMITS.IEP_PROGRAM_ITEMS_MAX} {IepProgramText.ITEMS_COUNT}</p>{/if}
      </div>
    {/if}
  </div>
{/if}

<style lang="scss">
  .empty,
  .total {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .panel {
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    font-size: var(--text-sm);
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  // The icon stays on the first line of a long one.
  li {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-2) var(--space-4);
    line-height: 1.5;

    & + li {
      border-top: 1px solid var(--color-border-subtle);
    }
  }

  li > :global(.icon-button) {
    margin-top: 0.15rem;
  }

  .text {
    min-width: 0;
    padding: var(--space-1) 0;
    overflow-wrap: anywhere;
  }

  // The button beside the box, level with it.
  .new {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    column-gap: var(--space-3);
    padding: var(--space-3) var(--space-4);
  }

  .new > :global(.field) {
    grid-area: 1 / 1;
  }

  ul + .new {
    border-top: 1px solid var(--color-border-subtle);
  }

  .button {
    grid-area: 1 / 2;
    display: flex;
    align-items: center;
    height: var(--control-height);
    margin-top: calc(var(--text-sm) + var(--space-2));
  }

  // On the line of the counter of the box, at its other end.
  .total {
    grid-area: 1 / 1;
    align-self: end;
    justify-self: start;
    font-size: var(--text-xs);
  }
</style>
