<script lang="ts">
  import { goalTagLabel } from "#lib/utils/iep.ts";

  // "Goal 1": the short name of a goal, the same in every week, so a long sentence is not what tells two goals apart.
  let { number }: { number: number } = $props();
</script>

<span class="tag">{goalTagLabel(number)}</span>

<style lang="scss">
  .tag {
    display: inline-flex;
    align-items: center;
    padding: 0 var(--space-2);
    border-radius: var(--radius-sm);
    background: var(--color-primary);
    color: var(--color-text-inverse);
    font-size: var(--text-xs);
    font-weight: 700;
    line-height: 1.5rem;
    white-space: nowrap;
  }
</style>
