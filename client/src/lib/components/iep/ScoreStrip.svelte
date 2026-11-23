<script lang="ts">
  import { IepReportText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { scoreName, weekShortLabel } from "#lib/utils/iep-evidence.ts";
  import type { GoalScore } from "#lib/utils/iep-report.ts";

  // The scores of a goal week by week as small bars, the last one the boldest. A reader that does not see them hears every score.
  let { scores }: { scores: readonly GoalScore[] } = $props();

  const label = $derived(`${IepReportText.SCORES_BY_WEEK}: ${scores.map((item) => `${weekShortLabel(item.week)} ${item.score} ${scoreName(item.score)}`).join(", ")}`);
</script>

{#if scores.length > 0}
  <span class="strip" role="img" aria-label={label}>
    {#each scores as item, index (item.week)}
      <span class="bar" class:last={index === scores.length - 1} style:height="{(item.score / LIMITS.IEP_SCORE_MAX) * 100}%" title="{weekShortLabel(item.week)}: {item.score} {scoreName(item.score)}"></span>
    {/each}
  </span>
{/if}

<style lang="scss">
  .strip {
    display: inline-flex;
    align-items: flex-end;
    gap: 3px;
    height: 1.5rem;
  }

  .bar {
    width: 0.5rem;
    min-height: 0.2rem;
    border-radius: var(--radius-sm);
    background: var(--color-primary-soft);
    background: color-mix(in srgb, var(--color-primary) 35%, transparent);

    &.last {
      background: var(--color-primary);
    }
  }
</style>
