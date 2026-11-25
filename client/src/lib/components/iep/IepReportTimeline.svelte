<script lang="ts">
  import { IepTimelineText } from "#lib/constants/copy.ts";
  import IepPersonTag from "./IepPersonTag.svelte";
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
      {#if step.person || step.when || step.detail}
        <span class="detail">
          {#if step.person}<span class="who"><IepPersonTag person={step.person} /></span>{/if}
          {#each [step.when, step.detail].filter(Boolean) as part (part)}<span class="part">{part}</span>{/each}
        </span>
      {/if}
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
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2) var(--space-3);
    color: var(--color-text-muted);
  }

  .part + .part::before,
  .who + .part::before {
    content: "";
    display: inline-block;
    width: 3px;
    height: 3px;
    margin-inline-end: var(--space-3);
    vertical-align: middle;
    background: var(--color-border-strong);
  }

  .comment {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
</style>
