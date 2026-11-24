<script lang="ts">
  import { Badge } from "#lib/components/ui/index.ts";
  import { IepRunningText, IepWeeklyText } from "#lib/constants/copy.ts";
  import { iepReportRoute } from "#lib/constants/routes.ts";
  import { BadgeTone } from "#lib/constants/ui.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";
  import { REPORT_STATUS_LABEL, REPORT_STATUS_TONE } from "#lib/utils/iep-report.ts";

  // The weekly report of the week looked at: its state and the way to it, or why it is not there yet.
  let { studentId }: { studentId: string } = $props();

  const student = useIepStudent();
  const plan = $derived(student.plans.find((item) => item.id === student.design?.plan?.id) ?? null);
  const report = $derived(plan?.report ?? null);
</script>

{#if report}
  <p class="line">
    <Badge label={REPORT_STATUS_LABEL[report.status as keyof typeof REPORT_STATUS_LABEL] ?? report.status} tone={REPORT_STATUS_TONE[report.status as keyof typeof REPORT_STATUS_TONE] ?? BadgeTone.NEUTRAL} />
    <a class="link" href={iepReportRoute(studentId, report.id)}>{IepWeeklyText.OPEN}</a>
  </p>
{:else}
  <p class="line"><Badge label={IepRunningText.NO_REPORT} tone={BadgeTone.NEUTRAL} /> <span class="muted">{IepWeeklyText.NO_REPORT}</span></p>
{/if}

<style lang="scss">
  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
    margin: 0;
    font-size: var(--text-sm);
  }

  .muted {
    color: var(--color-text-muted);
  }

  .link {
    color: var(--color-primary);
    font-weight: 600;
  }
</style>
