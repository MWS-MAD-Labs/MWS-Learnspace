<script lang="ts">
  // The points of a goal: one is plain text, more are bullets.
  let { points }: { points: readonly string[] } = $props();
</script>

{#if points.length === 1}
  <p class="single">{points[0]}</p>
{:else if points.length > 1}
  <ul class="points">
    {#each points as point, index (index)}
      <li>{point}</li>
    {/each}
  </ul>
{/if}

<style lang="scss">
  .single {
    margin: 0;
    overflow-wrap: anywhere;
  }

  .points {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    margin: 0;
    padding-left: var(--space-5, var(--space-4));
    overflow-wrap: anywhere;
  }
</style>
