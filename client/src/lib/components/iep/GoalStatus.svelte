<script lang="ts">
  // The status of a goal as a filled pill, so it reads from the side of a long sentence: blue while it is worked on, green once reached.
  let { label, achieved = false }: { label: string; achieved?: boolean } = $props();
</script>

<span class="status" class:achieved>{label}</span>

<style lang="scss">
  .status {
    display: inline-flex;
    align-items: center;
    padding: 0 var(--space-3);
    border-radius: var(--radius-sm);
    background: var(--color-info);
    color: var(--color-text-inverse);
    font-size: var(--text-xs);
    font-weight: 700;
    line-height: 1.5rem;
    white-space: nowrap;

    &.achieved {
      background: var(--color-success);
    }
  }
</style>
