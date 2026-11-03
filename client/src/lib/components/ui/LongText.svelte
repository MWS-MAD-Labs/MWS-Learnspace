<script lang="ts">
  // Free text of any length: wraps anywhere, keeps line breaks, and scrolls inside its own box
  // so a long note never stretches the dialog or the page.
  let { text }: { text: string } = $props();
</script>

<!-- A box that scrolls must take focus, or a keyboard user can not reach its end. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="long-text" tabindex="0" role="group">{text}</div>

<style lang="scss">
  .long-text {
    max-height: 10rem;
    overflow-y: auto;
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);
    font-size: var(--text-sm);
    white-space: pre-wrap;
    overflow-wrap: anywhere;

    &:focus-visible {
      @include focus-ring;
    }
  }
</style>
