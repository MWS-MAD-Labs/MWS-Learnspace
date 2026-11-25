<script lang="ts">
  import { IepReportText } from "#lib/constants/copy.ts";

  // The months a report of a month or a semester covers, to go to the notes of each, the first month first.
  let { months }: { months: { month: string; title: string }[] } = $props();
</script>

<nav class="months" aria-label={IepReportText.MONTHS}>
  <span class="label">{IepReportText.MONTHS}</span>
  <ul>
    {#each months as item (item.month)}
      <li><a href="#report-month-{item.month}">{item.title}</a></li>
    {/each}
  </ul>
</nav>

<style lang="scss">
  .months {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2) var(--space-3);
    font-size: var(--text-sm);
  }

  .label {
    color: var(--color-text-muted);
  }

  ul {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  a {
    display: inline-block;
    padding: var(--space-1) var(--space-3);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-lg);
    background: var(--color-surface-card);
    color: var(--color-primary);
    font-weight: 600;

    &:hover {
      background: var(--color-primary-soft);
    }

    &:focus-visible {
      @include focus-ring;
    }
  }
</style>
