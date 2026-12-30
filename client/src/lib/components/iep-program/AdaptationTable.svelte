<script lang="ts">
  import { Check, Trash2 } from "@lucide/svelte";
  import type { Snippet } from "svelte";
  import { IconButton } from "#lib/components/ui/index.ts";
  import { IepProgramText } from "#lib/constants/copy.ts";
  import { IepAdaptation } from "#lib/constants/iep-program.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import { ADAPTATION_LABEL } from "#lib/utils/iep-program.ts";

  // What is adapted in rows and the three ways to adapt in columns, as the school's form has them: one mark in a row, or none yet.
  // With `onmark` and `onremove` it is written; `nameInput` writes the name of a row in its cell.
  type Row = { name: string; adaptation: IepAdaptation | null };
  type Props = { id: string; legend: string; column: string; rows: Row[]; removeLabel?: string; nameInput?: Snippet<[number]>; onmark?: (index: number, adaptation: IepAdaptation) => void; onremove?: (index: number) => void };

  let { id, legend, column, rows, removeLabel = IepProgramText.REMOVE, nameInput, onmark, onremove }: Props = $props();

  const adaptations = Object.values(IepAdaptation);
  const nameOf = (row: Row, index: number) => row.name.trim() || `${column} ${index + 1}`;
</script>

{#if rows.length === 0}
  <p class="empty">{IepProgramText.NOTHING_YET}</p>
{:else}
  <div>
    <p class="key" aria-hidden="true">{#each adaptations as adaptation (adaptation)}<span><b>{ADAPTATION_LABEL[adaptation][0]}</b> {ADAPTATION_LABEL[adaptation]}</span>{/each}</p>
    <table class="matrix" aria-label={legend}>
      <thead>
        <tr>
          <th scope="col" class="name">{column}</th>
          {#each adaptations as adaptation (adaptation)}
            <th scope="col" class="mark"><span class="word">{ADAPTATION_LABEL[adaptation]}</span><span class="letter" aria-hidden="true">{ADAPTATION_LABEL[adaptation][0]}</span></th>
          {/each}
          {#if onremove}<th scope="col" class="remove"><span class="hidden">{IepProgramText.REMOVE}</span></th>{/if}
        </tr>
      </thead>
      <tbody>
        {#each rows as row, index (index)}
          <tr>
            <th scope="row" class="name">{#if nameInput}{@render nameInput(index)}{:else}{row.name}{/if}</th>
            {#each adaptations as adaptation (adaptation)}
              <td class="mark">
                {#if onmark}
                  <input type="radio" name="{id}-{index}" checked={row.adaptation === adaptation} aria-label="{nameOf(row, index)}: {ADAPTATION_LABEL[adaptation]}" onchange={() => onmark(index, adaptation)} />
                {:else if row.adaptation === adaptation}
                  <Check size={16} aria-label={ADAPTATION_LABEL[adaptation]} />
                {/if}
              </td>
            {/each}
            {#if onremove}
              <td class="remove">
                <IconButton label="{removeLabel}: {nameOf(row, index)}" icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => onremove(index)} />
              </td>
            {/if}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{/if}

<style lang="scss">
  .empty {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .matrix {
    width: 100%;
    border: 1px solid var(--color-border-subtle);
    border-collapse: separate;
    border-spacing: 0;
    border-radius: var(--radius-md);
    overflow: clip;
    font-size: var(--text-sm);
    table-layout: fixed;
  }

  th,
  td {
    padding: var(--space-2) var(--space-4);
    text-align: center;
  }

  thead th {
    background: var(--color-surface-sunken);
    color: var(--color-text-muted);
    font-weight: 500;
  }

  tbody th,
  tbody td {
    border-top: 1px solid var(--color-border-subtle);
  }

  .name {
    text-align: left;
    overflow-wrap: anywhere;
  }

  tbody th.name {
    font-weight: 500;
  }

  .mark {
    width: 18%;

    :global(svg) {
      color: var(--color-primary);
      vertical-align: middle;
    }
  }

  .remove {
    width: 4rem;
  }

  input[type="radio"] {
    width: 1.1rem;
    height: 1.1rem;
    margin: 0;
    vertical-align: middle;
    accent-color: var(--color-primary);
    cursor: pointer;
  }

  .hidden {
    @include visually-hidden;
  }

  // On a phone a column is headed by its letter, and the letters are told over the table.
  .key,
  .letter {
    display: none;
  }

  @media (max-width: 40rem) {
    .key {
      display: flex;
      flex-wrap: wrap;
      gap: 0 var(--space-3);
      margin: 0 0 var(--space-2);
      color: var(--color-text-muted);
      font-size: var(--text-xs);
    }

    .letter {
      display: inline;
    }

    .word {
      @include visually-hidden;
    }

    th,
    td {
      padding: var(--space-2);
    }

    .mark {
      width: 13%;
    }

    .remove {
      width: 3rem;
    }
  }
</style>
