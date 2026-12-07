<script lang="ts">
  import { IepReportText } from "#lib/constants/copy.ts";
  import { isClamped } from "#lib/utils/iep-report.ts";

  // A long text cut to a few lines, with a button that opens the whole. A short text is shown whole, with no button.
  // `wide` lets the text fill the width it is given, for a cell or a block that has the room.
  let { text, lines = 3, expandable = true, wide = false }: { text: string; lines?: number; expandable?: boolean; wide?: boolean } = $props();

  let open = $state(false);
  let box = $state<HTMLElement>();
  // A wide text is cut by the room it has, not by its length, so the button shows only when the text really is cut.
  let overflowing = $state(false);
  const clamped = $derived(wide ? overflowing || open : isClamped(text));

  $effect(() => {
    if (!wide || !box || open) return;
    const element = box;
    const measure = () => (overflowing = element.scrollHeight > element.clientHeight + 1);
    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(element);
    return () => watcher.disconnect();
  });
</script>

<span class="clamp">
  <span class="text" bind:this={box} class:cut={clamped && !open} class:wide style:--lines={lines} title={clamped && !expandable ? text : undefined}>{text}</span>
  {#if clamped && expandable}
    <button type="button" class="more" aria-expanded={open} onclick={() => (open = !open)}>{open ? IepReportText.SHOW_LESS : IepReportText.READ_MORE}</button>
  {/if}
</span>

<style lang="scss">
  .clamp {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-1);
    min-width: 0;
  }

  .text {
    max-width: 70ch;
    white-space: pre-line;
    overflow-wrap: anywhere;
    line-height: 1.6;

    &.wide {
      max-width: none;
    }

    &.cut {
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: var(--lines);
      line-clamp: var(--lines);
      overflow: hidden;
    }
  }

  .more {
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-primary);
    font: inherit;
    font-weight: 600;
    cursor: pointer;

    &:hover,
    &:focus-visible {
      text-decoration: underline;
      text-underline-offset: 2px;
    }

    &:focus-visible {
      @include focus-ring;
    }
  }
</style>
