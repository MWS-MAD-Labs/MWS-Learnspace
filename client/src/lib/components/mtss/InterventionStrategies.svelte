<script lang="ts">
  import { InterventionDetailText, InterventionStepText, StrategyCatalogText } from "#lib/constants/copy.ts";
  import type { MtssIntervention } from "#lib/validation/mtss.ts";

  let { intervention }: { intervention: MtssIntervention } = $props();
</script>

{#if intervention.strategies.length === 0}
  <p class="muted">{InterventionDetailText.STRATEGIES_NONE}</p>
{:else}
  <ul class="strategies">
    {#each intervention.strategies as strategy (strategy.id)}
      <li>
        <p class="name">{strategy.name}</p>
        <p class="muted">{strategy.overview}</p>
        <p class="muted">{strategy.duration_minutes ? `${strategy.duration_minutes} ${StrategyCatalogText.MINUTES}` : ""}</p>
        <p class="muted">{strategy.group_friendly ? InterventionStepText.FORMAT_GROUP : InterventionStepText.FORMAT_INDIVIDUAL}</p>
      </li>
    {/each}
  </ul>
{/if}

<style lang="scss">
  .strategies {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  p {
    margin: 0;

    &:empty {
      display: none;
    }
  }

  .name {
    color: var(--color-primary);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .muted {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
