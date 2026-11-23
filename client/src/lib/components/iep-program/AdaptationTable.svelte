<script lang="ts">
  import { Check, X } from "@lucide/svelte";
  import { IconButton } from "#lib/components/ui/index.ts";
  import { IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";
  import { IepAdaptation } from "#lib/constants/iep-program.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import { ADAPTATION_LABEL } from "#lib/utils/iep-program.ts";

  // The items of a list in rows and the three ways to adapt in columns, as the school's form has them: one mark in a row, or none.
  // Read, only the rows with a mark show; edited, every item of the list is a row.
  type Row = { name: string; adaptation: IepAdaptation | null };
  type Props = { id: string; legend: string; column: string; rows: Row[]; readonly?: boolean; onchange?: (name: string, adaptation: IepAdaptation | null) => void };

  let { id, legend, column, rows, readonly = false, onchange }: Props = $props();

  const adaptations = Object.values(IepAdaptation);
  const shown = $derived(readonly ? rows.filter((row) => row.adaptation !== null) : rows);
</script>

{#if shown.length === 0}
  <p class="empty">{IepProgramText.NOTHING_YET}</p>
{:else}
  <table class="matrix" aria-label={legend}>
    <thead>
      <tr>
        <th scope="col" class="name">{column}</th>
        {#each adaptations as adaptation (adaptation)}
          <th scope="col" class="mark">{ADAPTATION_LABEL[adaptation]}</th>
        {/each}
        {#if !readonly}<th scope="col" class="clear"><span class="visually-hidden">{IepProgramFieldText.CLEAR}</span></th>{/if}
      </tr>
    </thead>
    <tbody>
      {#each shown as row, index (row.name)}
        <tr>
          <th scope="row" class="name">{row.name}</th>
          {#each adaptations as adaptation (adaptation)}
            <td class="mark">
              {#if readonly}
                {#if row.adaptation === adaptation}<Check size={16} aria-label={ADAPTATION_LABEL[adaptation]} />{/if}
              {:else}
                <input type="radio" name="{id}-{index}" checked={row.adaptation === adaptation} aria-label="{row.name}: {ADAPTATION_LABEL[adaptation]}" onchange={() => onchange?.(row.name, adaptation)} />
              {/if}
            </td>
          {/each}
          {#if !readonly}
            <td class="clear">
              {#if row.adaptation !== null}
                <IconButton label="{IepProgramFieldText.CLEAR}: {row.name}" icon={X} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => onchange?.(row.name, null)} />
              {/if}
            </td>
          {/if}
        </tr>
      {/each}
    </tbody>
  </table>
{/if}

<style lang="scss">
  .empty {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .matrix {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--text-sm);
  }

  th,
  td {
    padding: var(--space-2) var(--space-3);
    border-top: 1px solid var(--color-border-subtle);
    text-align: center;
  }

  thead th {
    border-top: 0;
    border-bottom: 1px solid var(--color-border-subtle);
    background: var(--color-surface-sunken);
    color: var(--color-text-muted);
    font-weight: 600;
  }

  .name {
    text-align: left;
  }

  tbody th.name {
    font-weight: 500;
  }

  .mark {
    width: 7.5rem;
    color: var(--color-primary);
  }

  .clear {
    width: 2.5rem;
  }

  input[type="radio"] {
    width: 1.1rem;
    height: 1.1rem;
    accent-color: var(--color-primary);
    cursor: pointer;
  }

  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
</style>
