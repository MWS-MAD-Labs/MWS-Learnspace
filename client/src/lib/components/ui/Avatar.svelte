<script lang="ts">
  let { text }: { text: string } = $props();
</script>

<span class="avatar" aria-hidden="true">{text}</span>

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
</style>
