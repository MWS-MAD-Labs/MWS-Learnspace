<script lang="ts">
  import { Checkbox, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { InterventionStepText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import type { MtssInterventionFormState } from "#lib/stores/mtss-intervention-form.svelte.ts";

  let { intake, error }: { intake: MtssInterventionFormState; error?: string } = $props();

  const full = $derived(intake.form.strategy_ids.length >= LIMITS.MTSS_STRATEGIES_MAX);
</script>

{#if intake.strategyStatus === LoadStatus.LOADING}
  <InlineLoader label={InterventionStepText.STRATEGY_LOADING} />
{:else if intake.strategies.length === 0}
  <p class="muted">{InterventionStepText.STRATEGY_NONE}</p>
{:else}
  <fieldset class="group">
    <legend>{InterventionStepText.STRATEGY_LEGEND} ({intake.form.strategy_ids.length}/{LIMITS.MTSS_STRATEGIES_MAX})</legend>
    <ul class="list">
      {#each intake.strategies as strategy (strategy.id)}
        {@const checked = intake.form.strategy_ids.includes(strategy.id)}
        <li class="item">
          <Checkbox id="intervention-strategy-{strategy.id}" label={strategy.name} {checked} disabled={full && !checked} onchange={() => intake.toggleStrategy(strategy.id)} />
          <p class="about">{strategy.overview}</p>
          <p class="meta">
            {#if strategy.duration_minutes}{strategy.duration_minutes} {InterventionStepText.STRATEGY_MINUTES}{/if}
            {#if strategy.group_friendly}{strategy.duration_minutes ? ", " : ""}{InterventionStepText.STRATEGY_GROUP}{/if}
          </p>
        </li>
      {/each}
    </ul>
  </fieldset>
{/if}
{#if error}
  <p class="error" role="alert">{error}</p>
{/if}

<style lang="scss">
  .group {
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }

  legend {
    margin-bottom: var(--space-2);
    font-weight: 500;
  }

  .list {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .item {
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface);
  }

  .about,
  .meta,
  .muted {
    margin: var(--space-1) 0 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .error {
    margin: var(--space-2) 0 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
