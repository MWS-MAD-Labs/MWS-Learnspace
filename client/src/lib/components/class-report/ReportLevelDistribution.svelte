<script lang="ts">
  import { ReportProgressText } from "#lib/constants/class-report.ts";
  import { levelLines, levelShares } from "#lib/utils/class-report-progress.ts";
  import type { ReportProgressMonth } from "#lib/validation/class-report.ts";

  // For each subject of the month a bar that divides its students among the three levels, and under it each level with its number, one to a line.
  let { month }: { month: ReportProgressMonth } = $props();
</script>

<div class="rows">
  {#each month.subjects as subject (subject.subject_id)}
    {@const shares = levelShares(subject)}
    <section class="subject" aria-label={subject.name}>
      <h3>{subject.name}</h3>
      {#if subject.marked_students === 0}
        <p class="muted">{ReportProgressText.NO_POINTS}</p>
      {:else}
        <div class="bar" aria-hidden="true">
          {#each shares as share, index (index)}
            <span class="part level-{index + 1}" style="width: {share}%"></span>
          {/each}
        </div>
        <ul>
          {#each levelLines(subject) as line, index (line.name)}
            <li><span class="swatch level-{index + 1}" aria-hidden="true"></span>{line.text}</li>
          {/each}
          {#if subject.average !== null}<li class="muted">{ReportProgressText.AVERAGE} {ReportProgressText.LEVEL}: {subject.average}</li>{/if}
        </ul>
      {/if}
    </section>
  {/each}
</div>

<style lang="scss">
  .rows {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
    gap: var(--space-5);
  }

  .subject {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    min-width: 0;
  }

  h3 {
    margin: 0;
    font-size: var(--text-sm);
    font-weight: 700;
  }

  .bar {
    display: flex;
    height: 0.75rem;
    overflow: hidden;
    border-radius: var(--radius-sm);
    background: var(--color-surface-sunken);
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: var(--text-sm);
  }

  li {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .swatch {
    flex: none;
    width: 0.6rem;
    height: 0.6rem;
    border-radius: var(--radius-sm);
  }

  .level-1 {
    background: color-mix(in srgb, var(--color-primary) 30%, transparent);
  }

  .level-2 {
    background: color-mix(in srgb, var(--color-primary) 62%, transparent);
  }

  .level-3 {
    background: var(--color-primary);
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
