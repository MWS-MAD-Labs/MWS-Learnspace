<script lang="ts">
  import { ChevronDown, ChevronRight, Trash2 } from "@lucide/svelte";
  import type { Snippet } from "svelte";
  import { AttentionDot, IconButton } from "#lib/components/ui/index.ts";
  import { IepProgramText } from "#lib/constants/copy.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";

  // One row of a numbered list that folds. Closed it shows its own words, open its `name` over the form; a dot says it is not finished.
  type Props = { id: string; level: 3 | 4 | 5; number: string; name: string; text: string; aside?: string; finished: boolean; open: boolean; removeLabel: string; ontoggle: () => void; onremove: () => void; children: Snippet };

  let { id, level, number, name, text, aside, finished, open, removeLabel, ontoggle, onremove, children }: Props = $props();
  const Icon = $derived(open ? ChevronDown : ChevronRight);
  const words = $derived(text.trim());
</script>

<div class="fold" role="group" aria-label="{name} {number}">
  <div class="bar" class:open>
    <svelte:element this={`h${level}`} class="heading">
      <button type="button" class="toggle" aria-expanded={open} aria-controls="{id}-body" onclick={ontoggle}>
        <Icon size={16} aria-hidden="true" />
        <span class="number">{number}</span>
        {#if open}<span class="name">{name}</span>{:else}<span class="words" class:blank={words === ""}>{words || IepProgramText.NOTHING_YET}</span>{/if}
        {#if !finished}<AttentionDot />{/if}
        {#if aside}<span class="aside">{aside}</span>{/if}
      </button>
    </svelte:element>
    <IconButton label={removeLabel} icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={onremove} />
  </div>
  <div id="{id}-body" class="body" hidden={!open}>
    {#if open}{@render children()}{/if}
  </div>
</div>

<style lang="scss">
  .fold + :global(.fold) {
    border-top: 1px solid var(--color-border-subtle);
  }

  .bar {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding-inline-end: var(--space-3);

    &.open {
      border-bottom: 1px solid var(--color-border-subtle);
      background: var(--color-surface-sunken);
    }
  }

  .heading {
    flex: 1;
    min-width: 0;
    margin: 0;
    font-family: var(--font-body);
    font-size: var(--text-sm);
    font-weight: 400;
  }

  .toggle {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    width: 100%;
    min-height: 3rem;
    padding: var(--space-2) var(--space-3);
    border: 0;
    background: none;
    color: var(--color-text);
    font: inherit;
    line-height: 1.5;
    text-align: start;
    cursor: pointer;

    :global(svg) {
      flex: none;
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  .number {
    color: var(--color-primary);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .name {
    font-weight: 600;
  }

  .words {
    display: -webkit-box;
    min-width: 0;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow-wrap: anywhere;
  }

  .blank,
  .aside {
    color: var(--color-text-muted);
  }

  .aside {
    flex: none;
    margin-inline-start: auto;
    font-size: var(--text-xs);
  }

  .body {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    padding: var(--space-4) var(--space-4) var(--space-4) 2.75rem;

    &[hidden] {
      display: none;
    }
  }

  @media (max-width: 40rem) {
    .body {
      padding: var(--space-4) var(--space-3);
    }

    .aside {
      display: none;
    }
  }
</style>
