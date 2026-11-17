<script lang="ts">
  import { Badge, Button, Dialog, PointList } from "#lib/components/ui/index.ts";
  import { ButtonLabel, MtssText } from "#lib/constants/copy.ts";
  import { BadgeTone, ButtonVariant } from "#lib/constants/ui.ts";
  import type { MtssStrategiesState } from "#lib/stores/mtss-strategies.svelte.ts";
  import { AREA_LABEL, TIER_LABEL, durationLabel } from "#lib/utils/mtss.ts";

  let { library }: { library: MtssStrategiesState } = $props();

  const strategy = $derived(library.viewing);
</script>

<Dialog id="mtss-strategy-view" title={strategy?.name ?? MtssText.VIEW_STRATEGY} open={strategy !== null} onclose={() => library.closeView()} wide>
  {#if strategy}
    <div class="view">
      <p class="lead">{strategy.overview}</p>
      <dl class="facts">
        <div>
          <dt>{MtssText.TIERS_LABEL}</dt>
          <dd>{strategy.tiers.map((tier) => TIER_LABEL[tier]).join(" ")}</dd>
        </div>
        <div>
          <dt>{MtssText.STRATEGY_AREAS_LABEL}</dt>
          <dd>{strategy.areas.map((area) => AREA_LABEL[area]).join(" ")}</dd>
        </div>
        {#if durationLabel(strategy)}
          <div>
            <dt>{MtssText.DURATION_LABEL}</dt>
            <dd>{durationLabel(strategy)}</dd>
          </div>
        {/if}
        <div>
          <dt>{MtssText.COLUMN_GROUP}</dt>
          <dd>{strategy.group_friendly ? MtssText.GROUP_FRIENDLY : MtssText.ONE_TO_ONE}</dd>
        </div>
        <div>
          <dt>{MtssText.COLUMN_ACTIVE}</dt>
          <dd><Badge label={strategy.is_active ? MtssText.ACTIVE : MtssText.RETIRED} tone={strategy.is_active ? BadgeTone.SUCCESS : BadgeTone.NEUTRAL} /></dd>
        </div>
      </dl>
      <section>
        <h3>{MtssText.HOW_LABEL}</h3>
        <p>{strategy.how_it_works}</p>
      </section>
      {#if strategy.best_for.length > 0}
        <section>
          <h3>{MtssText.BEST_FOR_LABEL}</h3>
          <PointList points={strategy.best_for} />
        </section>
      {/if}
      {#if strategy.steps.length > 0}
        <section>
          <h3>{MtssText.STEPS_LABEL}</h3>
          <PointList points={strategy.steps} />
        </section>
      {/if}
      {#if strategy.materials.length > 0}
        <section>
          <h3>{MtssText.MATERIALS_LABEL}</h3>
          <PointList points={strategy.materials} />
        </section>
      {/if}
      {#if strategy.tags.length > 0}
        <p class="meta">{MtssText.TAGS_LABEL}: {strategy.tags.join(" ")}</p>
      {/if}
      <p class="meta">{MtssText.CREATED_BY}: {strategy.created_by.name}</p>
    </div>
  {/if}
  {#snippet footer()}
    <Button label={ButtonLabel.CLOSE} variant={ButtonVariant.GHOST} onclick={() => library.closeView()} />
  {/snippet}
</Dialog>

<style lang="scss">
  .view {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .lead {
    margin: 0;
  }

  .facts {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
    gap: var(--space-3);
    margin: 0;

    dt {
      color: var(--color-text-muted);
      font-size: var(--text-sm);
    }

    dd {
      margin: 0;
      font-weight: 500;
    }
  }

  h3 {
    margin: 0 0 var(--space-1);
    font-size: var(--text-base);
  }

  section p {
    margin: 0;
  }

  .meta {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
