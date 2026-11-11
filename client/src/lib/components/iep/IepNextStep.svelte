<script lang="ts">
  import type { IepNextStep } from "#lib/utils/iep.ts";

  let { next }: { next: IepNextStep } = $props();
</script>

<p class="next" role="status">{next.message}</p>

<style lang="scss">
  .next {
    margin: 0;
    padding: var(--space-3) var(--space-4);
    border: 1px solid transparent;
    border-radius: var(--radius-md);
    background: var(--color-primary-soft);
    font-size: var(--text-sm);
  }
</style>
