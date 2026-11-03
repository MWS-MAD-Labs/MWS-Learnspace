<script lang="ts">
  import Spinner from "./Spinner.svelte";

  let { label }: { label: string } = $props();
</script>

<div class="inline-loader" role="status">
  <Spinner />
  <span>{label}</span>
</div>

<style lang="scss">
  .inline-loader {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-3);
    padding: var(--space-8) 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
