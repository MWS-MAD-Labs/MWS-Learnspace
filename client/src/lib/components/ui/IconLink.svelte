<script lang="ts">
  import type { Component } from "svelte";

  let { href, label, icon: Icon }: { href: string; label: string; icon: Component } = $props();
</script>

<a {href} class="icon-link" aria-label={label} title={label}>
  <Icon size={20} aria-hidden="true" />
</a>

<style lang="scss">
  .icon-link {
    @include button-base;
    flex-shrink: 0;
    min-width: 3rem;
    padding: 0 var(--space-3);
    background: transparent;
    color: var(--color-primary);

    &:hover {
      color: var(--color-primary-hover);
    }
  }
</style>
