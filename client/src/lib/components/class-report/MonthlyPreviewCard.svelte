<script lang="ts">
  import { untrack } from "svelte";
  import { Panel } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { MonthlyPageText, ReportReviewText } from "#lib/constants/class-report.ts";
  import { classMonthlyReportGuardianRoute } from "#lib/constants/routes.ts";
  import { PanelHeading } from "#lib/constants/ui.ts";
  import { ReportSheetState } from "#lib/stores/class-report-sheet.svelte.ts";
  import { monthLabel } from "#lib/utils/class-report.ts";

  // The start of the report of one student as the family reads it: the focus of the month and the first subject written, with the way to the whole of it.
  let { classId, month, studentId }: { classId: string; month: string; studentId: string } = $props();
  const loaded = $derived(new ReportSheetState(classId, month, studentId));

  $effect(() => {
    const current = loaded;
    untrack(() => void current.load());
  });

  const sheet = $derived(loaded.status === LoadStatus.OK ? loaded.sheet : null);
  const subject = $derived(sheet?.subjects.find((row) => row.highlight.trim() !== "") ?? null);
</script>

{#snippet open()}
  <a class="open" href={classMonthlyReportGuardianRoute(classId, studentId, month)} title={ReportReviewText.VIEW_GUARDIAN}>{MonthlyPageText.OPEN}</a>
{/snippet}

<Panel title={MonthlyPageText.PREVIEW} heading={PanelHeading.SECTION} aside={open}>
  {#if sheet}
    <article class="sheet">
      <div class="top">
        <span class="name">{sheet.student.full_name}</span>
        <span class="month">{monthLabel(sheet.month)}</span>
      </div>
      {#if sheet.focus_general?.trim()}
        <span class="label">{MonthlyPageText.LEARNING_FOCUS}</span>
        <p>{sheet.focus_general}</p>
      {/if}
      {#if subject}
        <span class="label">{subject.subject.name}</span>
        <p>{subject.highlight}</p>
      {/if}
    </article>
  {/if}
</Panel>

<style lang="scss">
  .open {
    font-weight: 500;
  }

  .sheet {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-5);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    font-family: var(--font-document);
    font-size: 0.8125rem;
    line-height: 1.55;
  }

  .top {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    padding-bottom: var(--space-2);
    border-bottom: 1px solid var(--color-text);
  }

  .name {
    font-size: var(--text-md);
    font-weight: 600;
  }

  .month {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-variant-numeric: tabular-nums;
  }

  .label {
    font-weight: 600;
  }

  p {
    display: -webkit-box;
    margin: 0;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 4;
    line-clamp: 4;
  }
</style>
