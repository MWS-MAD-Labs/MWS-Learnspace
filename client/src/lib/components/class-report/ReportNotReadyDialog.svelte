<script lang="ts">
  import { Button, Dialog } from "#lib/components/ui/index.ts";
  import { ReportReviewText } from "#lib/constants/class-report.ts";
  import { classMonthlyReportStudentRoute } from "#lib/constants/routes.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { notReadyRows } from "#lib/utils/class-report.ts";
  import type { ReportOverview } from "#lib/validation/class-report.ts";

  // Why the report cannot be sent yet: each student who is not done, with the subjects and parts still to write, each a way to that student.
  let { overview, classId, month, onclose }: { overview: ReportOverview | null; classId: string; month: string; onclose: () => void } = $props();

  const rows = $derived(overview ? notReadyRows(overview) : []);
</script>

<Dialog id="report-not-ready" title={ReportReviewText.NOT_READY_TITLE} open={overview !== null} {onclose}>
  <p class="intro">{ReportReviewText.NOT_READY_INTRO}</p>
  <ul class="rows">
    {#each rows as row (row.id)}
      <li><a href={classMonthlyReportStudentRoute(classId, row.id, month)}>{row.name}</a><span class="missing">{row.missing.join(", ")}</span></li>
    {/each}
  </ul>
  {#snippet footer()}
    <Button label={ReportReviewText.CLOSE} variant={ButtonVariant.OUTLINE} onclick={onclose} />
  {/snippet}
</Dialog>

<style lang="scss">
  .intro {
    margin: 0 0 var(--space-3);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .rows {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  a {
    color: var(--color-primary);
    font-weight: 600;
    text-decoration: none;

    &:hover,
    &:focus-visible {
      text-decoration: underline;
    }
  }

  .missing {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
