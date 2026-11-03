<script lang="ts">
  let { label }: { label: string } = $props();
</script>

<span class="badge">{label}</span>

<style lang="scss">
  .badge {
    display: inline-flex;
    align-items: center;
    min-height: 1.25rem;
    padding: 0 var(--space-2);
    border-radius: var(--radius-sm);
    background: var(--color-accent);
    color: var(--color-text);
    font-size: var(--text-xs);
    font-weight: 600;
    white-space: nowrap;
  }
</style>
