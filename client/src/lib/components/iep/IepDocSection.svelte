<script lang="ts">
  import { Pencil } from "@lucide/svelte";
  import type { Snippet } from "svelte";
  import { Card, IconButton } from "#lib/components/ui/index.ts";
  import { IepWeeklySectionText } from "#lib/constants/copy.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";

  // One numbered section of a document of the IEP, the same card as the sections of the semester: read as it was saved, written in place
  // with the pencil, a thin border in the warning colour while something it asks for is still empty.
  type Props = {
    id: string;
    number: number;
    title: string;
    // Something this section asks for is still empty.
    needed?: boolean;
    // The section is being written: its content sits in a form that Save sends.
    editing?: boolean;
    // The pencil is offered.
    canEdit?: boolean;
    formId?: string;
    refusal?: string | null;
    onedit?: () => void;
    onsubmit?: () => void;
    // The content is laid out as the sections of the IEP of the semester are: rows of a label and its words, plain text in the colour of the text.
    plain?: boolean;
    children: Snippet;
  };

  let { id, number, title, needed = false, editing = false, canEdit = false, formId = "weekly-form", refusal = null, onedit, onsubmit, plain = false, children }: Props = $props();
</script>

<div class="card" class:editing class:needed id={id}>
  <Card>
    <section class="section" aria-labelledby="{id}-title">
      <header class="head">
        <h2 id="{id}-title"><span class="number">{number}</span>{title}</h2>
        {#if canEdit && onedit}
          <IconButton label="{IepWeeklySectionText.EDIT}: {title}" icon={Pencil} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={onedit} />
        {/if}
      </header>
      {#if editing}
        <form
          id={formId}
          class="body"
          class:plain
          onsubmit={(event) => {
            event.preventDefault();
            onsubmit?.();
          }}
        >
          {@render children()}
          {#if refusal}<p class="refusal" role="alert">{refusal}</p>{/if}
        </form>
      {:else}
        <div class="body" class:plain>{@render children()}</div>
      {/if}
    </section>
  </Card>
</div>

<style lang="scss">
  .card {
    scroll-margin-top: var(--space-4);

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
    min-width: 0;
  }

  // The rows of a label and its words, and the small heading, as the sections of the IEP of the semester have them; not the form parts of the mixin,
  // whose row and stack would reach the tables inside.
  .body.plain :global {
    .read {
      @include iep-detail-list(12rem);

      dd {
        color: var(--color-text);
        font-size: var(--text-sm);
        white-space: pre-line;
        overflow-wrap: anywhere;
      }
    }

    .sub {
      margin: 0;
      color: var(--color-text);
      font-size: var(--text-sm);
      font-weight: 700;
    }
  }

  .refusal {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
