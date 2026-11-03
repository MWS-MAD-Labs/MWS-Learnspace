<script lang="ts">
  import Spinner from "./Spinner.svelte";

  let { label }: { label: string } = $props();
</script>

<div class="loader" role="status" aria-live="polite">
  <span class="spinner"><Spinner /></span>
  <p>{label}</p>
</div>

<style lang="scss">
  .loader {
    display: grid;
    place-content: center;
    justify-items: center;
    gap: var(--space-3);
    min-height: 100vh;
    color: var(--color-text-muted);
  }

  .spinner {
    color: var(--color-primary);
  }
</style>
