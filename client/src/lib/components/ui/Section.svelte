<script lang="ts">
  import type { Snippet } from "svelte";
  import { ButtonSize } from "#lib/constants/ui.ts";
  import AddButton from "./AddButton.svelte";

  // A part of a page: an h2, filters next to it, other controls and then Add at the far right, and the content below.
  // The content follows directly, parted from the next section by space, not by a card. `sub`: a part inside another one, under an h3.
  type Props = {
    title: string;
    sub?: boolean;
    add?: { label: string; disabled?: boolean; onclick: () => void };
    filters?: Snippet;
    actions?: Snippet;
    children: Snippet;
  };

  let { title, sub = false, add, filters, actions, children }: Props = $props();

  const headingId = $props.id();
</script>

<section class="section" aria-labelledby={headingId}>
  <div class="head">
    {#if sub}<h3 id={headingId}>{title}</h3>{:else}<h2 id={headingId}>{title}</h2>{/if}
    {#if filters}<div class="filters">{@render filters()}</div>{/if}
    {#if actions || add}
      <div class="end">
        {#if actions}{@render actions()}{/if}
        {#if add}<AddButton label={add.label} size={ButtonSize.COMPACT} disabled={add.disabled} onclick={add.onclick} />{/if}
      </div>
    {/if}
  </div>
  {@render children()}
</section>

<style lang="scss">
  .section {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    min-width: 0;
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
    min-height: 2.25rem;
  }

  h2 {
    font-size: var(--text-lg);
  }

  h3 {
    font-size: var(--text-base);
  }

  .filters {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
  }

  .end {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
    margin-left: auto;
  }
</style>
