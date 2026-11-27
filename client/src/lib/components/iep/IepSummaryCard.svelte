<script lang="ts">
  import { IepProgressText } from "#lib/constants/copy.ts";
  import IepProgressRing from "./IepProgressRing.svelte";

  type Tile = { label: string; value: string };
  // The ring says how much is done; a report of a class gives its own words for it.
  type Props = { name: string; className: string | null; tiles: readonly Tile[]; submitted: number | null; expected: number | null; ringLabel?: string };

  let { name, className, tiles, submitted, expected, ringLabel }: Props = $props();
</script>

<section class="card" aria-labelledby="iep-summary">
  <IepProgressRing value={submitted} max={expected} label={ringLabel ?? `${IepProgressText.WEEKS_SUBMITTED}: ${submitted ?? "-"} ${IepProgressText.OF} ${expected ?? "-"}`} />
  <div class="body">
    <h2 id="iep-summary">{name}</h2>
    {#if className}<p class="muted">{className}</p>{/if}
    <dl>
      {#each tiles as tile (tile.label)}
        <div class="tile">
          <dt>{tile.label}</dt>
          <dd>{tile.value}</dd>
        </div>
      {/each}
    </dl>
  </div>
</section>

<style lang="scss">
  .card {
    display: flex;
    align-items: center;
    gap: var(--space-4);
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);

    @include mobile {
      flex-direction: column;
      align-items: flex-start;
    }
  }

  .body {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: var(--space-2);
    min-width: 0;
  }

  h2,
  p {
    margin: 0;
  }

  h2 {
    font-size: var(--text-lg);
  }

  .muted {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  dl {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr));
    gap: var(--space-3);
    margin: 0;
  }

  .tile {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  dt {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  dd {
    margin: 0;
    font-size: var(--text-lg);
    font-weight: 600;
  }
</style>
