<script lang="ts">
  // `person` is the signed in person: smaller, in the soft burgundy of the brand.
  let { text, person = false }: { text: string; person?: boolean } = $props();
</script>

<span class="avatar" class:person aria-hidden="true">{text}</span>

<style lang="scss">
  .avatar {
    display: inline-grid;
    place-items: center;
    flex-shrink: 0;
    width: 2.25rem;
    height: 2.25rem;
    border-radius: var(--radius-full);
    background: var(--color-accent);
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 500;
  }

  .person {
    width: 2rem;
    height: 2rem;
    background: var(--color-primary-soft);
    color: var(--color-primary);
    font-weight: 600;
  }
</style>
