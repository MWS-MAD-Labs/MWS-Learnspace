<script lang="ts">
  import { onMount } from "svelte";
  import { Card } from "#lib/components/ui/index.ts";
  import { IepReportState } from "#lib/stores/iep-report.svelte.ts";
  import { IepWeeklyText } from "#lib/constants/copy.ts";
  import { REPORT_TYPE_LABEL, reportPeriodShort } from "#lib/utils/iep-report.ts";
  import type { IepReportItem } from "#lib/validation/iep-report.ts";
  import IepReportPanel from "./IepReportPanel.svelte";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";
  import IepWeekReviewBar from "./IepWeekReviewBar.svelte";

  // One report of the semester as the weekly one is told: its name and period with what is done to it in the corner (View, Revision, Approve),
  // and under it the narrative, the delivery to the guardians and the review trail, all from the one state of the report.
  let { studentId, item, sheetHref }: { studentId: string; item: IepReportItem; sheetHref: string } = $props();
  // svelte-ignore state_referenced_locally
  const state = new IepReportState(item.id);

  const student = useIepStudent();
  // Send to Coordinator of a report that is to be sent is at the right of the row of tabs.
  const sendable = $derived(state.report?.can_submit ?? false);
  $effect(() => {
    if (!student.barHosted || !sendable) return;
    student.claimActions(item.id, [{ key: `send-${item.id}`, label: `${IepWeeklyText.SEND}: ${REPORT_TYPE_LABEL[item.report_type]}`, primary: true, loading: state.saving, disabled: false, run: () => void state.submit() }]);
    return () => student.releaseActions(item.id);
  });

  onMount(() => {
    void state.load();
  });
</script>

<Card>
  <article class="report" id="report-{item.id}" aria-label="{REPORT_TYPE_LABEL[item.report_type]} {reportPeriodShort(item.period_start, item.period_end)}">
    <header class="head">
      <div class="title">
        <h2>{REPORT_TYPE_LABEL[item.report_type]}</h2>
        <span class="muted">{reportPeriodShort(item.period_start, item.period_end)}</span>
      </div>
      <IepWeekReviewBar {state} {studentId} sheet={{ href: sheetHref }} onrevise={() => state.openRevision()} sendHosted={student.holdsActions(item.id)} />
    </header>
    <IepReportPanel {studentId} {state} withNarrative />
  </article>
</Card>

<style lang="scss">
  .report {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    scroll-margin-top: var(--space-4);
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .title {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--space-3);
  }

  h2 {
    margin: 0;
    font-size: var(--text-md);
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
