<script lang="ts">
  import { InterventionText } from "#lib/constants/copy.ts";
  import { MtssInterventionStatus } from "#lib/constants/mtss.ts";
  import type { MtssInterventionsState } from "#lib/stores/mtss-interventions.svelte.ts";
  import { STATUS_LABEL } from "#lib/utils/mtss-intervention.ts";

  let { list }: { list: MtssInterventionsState } = $props();

  const tiles = Object.values(MtssInterventionStatus);
</script>

{#if list.counts}
  <dl class="stats" aria-label={InterventionText.STATS}>
    {#each tiles as status (status)}
      <div class="stat {status.toLowerCase()}">
        <dt>{STATUS_LABEL[status]}</dt>
        <dd>{list.counts[status]}</dd>
      </div>
    {/each}
  </dl>
{/if}

<style lang="scss">
  .stats {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
    gap: var(--space-3);
    margin: 0;
  }

  .stat {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-inline-start: 4px solid var(--accent, var(--color-border));
    border-radius: var(--radius-lg);
    background: var(--color-surface-card);
  }

  .active {
    --accent: var(--color-success);
  }

  .paused {
    --accent: var(--color-warning);
  }

  .completed {
    --accent: var(--color-primary);
  }

  dt {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  dd {
    margin: 0;
    font-family: var(--font-heading);
    font-size: var(--text-2xl);
    font-weight: 700;
  }
</style>
