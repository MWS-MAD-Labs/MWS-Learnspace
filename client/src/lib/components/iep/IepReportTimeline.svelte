<script lang="ts">
  import { IepTimelineText } from "#lib/constants/copy.ts";
  import { reportTimeline } from "#lib/utils/iep-report-timeline.ts";
  import type { IepReport } from "#lib/validation/iep-report.ts";

  // What happened to the report, step by step, with who and when; the step that has not come is dimmed.
  let { report }: { report: IepReport } = $props();
  const steps = $derived(reportTimeline(report));
</script>

<ol class="timeline" aria-label={IepTimelineText.LABEL}>
  {#each steps as step (step.key)}
    <li class:waiting={!step.done}>
      <span class="title">{step.title}</span>
      {#if step.detail}<span class="detail">{step.detail}</span>{/if}
      {#if step.comment}<span class="comment">{step.comment}</span>{/if}
    </li>
  {/each}
</ol>

<style lang="scss">
  .timeline {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: var(--text-sm);
  }

  li {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding-inline-start: var(--space-3);
    border-inline-start: 2px solid var(--color-primary);

    &.waiting {
      border-inline-start-color: var(--color-border);
      color: var(--color-text-muted);
    }
  }

  .title {
    font-weight: 600;
  }

  .detail {
    color: var(--color-text-muted);
  }

  .comment {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
</style>
