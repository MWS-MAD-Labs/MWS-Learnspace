<script lang="ts">
  import { Badge, Button, Card } from "#lib/components/ui/index.ts";
  import { IepGoalStatusLabel, IepRunningText } from "#lib/constants/copy.ts";
  import { iepReportRoute } from "#lib/constants/routes.ts";
  import { BadgeTone } from "#lib/constants/ui.ts";
  import { REPORT_STATUS_LABEL, REPORT_STATUS_TONE, reportPeriodLabel, reportPeriodShort } from "#lib/utils/iep-report.ts";
  import { runningGoals, sendsAfterEnd, type RunningSlot } from "#lib/utils/iep-running.ts";
  import { shortDateLabel } from "#lib/utils/school-date.ts";
  import ClampedText from "./ClampedText.svelte";
  import ScoreStrip from "./ScoreStrip.svelte";
  import type { IepReport } from "#lib/validation/iep-report.ts";

  type Props = {
    studentId: string;
    slot: RunningSlot;
    // The whole report, when it was read; the card shows what the family would read of it.
    report: IepReport | null;
    // Whether the person may send it for review, and the action that does.
    mayWrite?: boolean;
    saving?: boolean;
    // Shown when there is no report yet, so the card says why.
    emptyHint?: string;
    onsend?: (report: IepReport) => void;
  };

  let { studentId, slot, report, mayWrite = false, saving = false, emptyHint = IepRunningText.NO_REPORT_HINT, onsend }: Props = $props();

  const goals = $derived(report ? runningGoals(report) : []);
  const waiting = $derived(sendsAfterEnd(report));
</script>

<Card>
  <article class="card" aria-label={slot.title}>
    <header class="head">
      <div class="titles">
        <h3>{slot.title}</h3>
        {#if slot.item}
          <p class="chips"><span class="chip" title={reportPeriodLabel(slot.item.period_start, slot.item.period_end)}>{reportPeriodShort(slot.item.period_start, slot.item.period_end)}</span></p>
        {/if}
      </div>
      {#if slot.item}
        {#if slot.item.in_progress}
          <Badge label={IepRunningText.IN_PROGRESS} tone={BadgeTone.INFO} />
        {:else}
          <Badge label={REPORT_STATUS_LABEL[slot.item.status]} tone={REPORT_STATUS_TONE[slot.item.status]} />
        {/if}
      {/if}
    </header>

    {#if !slot.item}
      <p class="muted">{IepRunningText.NO_REPORT}. {emptyHint}</p>
    {:else if report}
      {#if slot.item.in_progress}<p class="muted"><Badge label={REPORT_STATUS_LABEL[slot.item.status]} tone={REPORT_STATUS_TONE[slot.item.status]} /></p>{/if}
      {#if goals.length === 0}
        <p class="muted">{IepRunningText.NO_GOALS}</p>
      {/if}
      <ul class="goals">
        {#each goals as goal (goal.id)}
          <li class="goal">
            <div class="goal-head">
              <h4>{goal.title}</h4>
              <Badge label={goal.achieved ? IepGoalStatusLabel.ACHIEVED : IepGoalStatusLabel.ACTIVE} tone={goal.achieved ? BadgeTone.ACCENT : BadgeTone.INFO} />
            </div>
            <p class="muted line">
              <ScoreStrip scores={goal.scores} />
              <span>{IepRunningText.BASED_ON} {goal.weeks} {goal.weeks === 1 ? IepRunningText.WEEK_NOTES_ONE : IepRunningText.WEEK_NOTES_MANY}</span>
            </p>
            {#if goal.progress}
              <div class="story">
                <p class="label">{IepRunningText.PROGRESS}</p>
                <p class="narrative"><ClampedText text={goal.progress} lines={1} expandable={false} /></p>
              </div>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}

    {#if slot.item}
      <footer class="foot">
        <a class="open" href={iepReportRoute(studentId, slot.item.id)}>{IepRunningText.OPEN}</a>
        {#if mayWrite && report && onsend && (report.can_submit || waiting)}
          <Button label={IepRunningText.SEND} loading={saving} disabled={!report.can_submit} onclick={() => onsend(report)} />
          {#if waiting}<span class="muted wait">{IepRunningText.SEND_AFTER} {shortDateLabel(report.period_end)}</span>{/if}
        {/if}
      </footer>
    {/if}
  </article>
</Card>

<style lang="scss">
  .card {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  h3,
  h4,
  p {
    margin: 0;
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-3);
  }

  h3 {
    font-size: var(--text-base);
  }

  h4 {
    color: var(--color-primary);
    font-size: var(--text-sm);
    font-weight: 700;
    overflow-wrap: anywhere;
  }

  .titles {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .chip {
    color: var(--color-primary);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .muted {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .goals {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .goal {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);

    & + & {
      padding-top: var(--space-4);
      border-top: 1px solid var(--color-border-subtle);
    }
  }

  .goal-head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
  }

  .story {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .label {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .narrative {
    max-width: 70ch;
    color: var(--color-primary);
    font-size: var(--text-sm);
    line-height: 1.6;
    overflow-wrap: anywhere;
    white-space: pre-line;
  }

  .foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
  }

  // A link that looks like the outline Button next to it, so the two actions match.
  .open {
    @include button-base;
    @include button-outline;
    padding: 0 var(--space-4);
    text-decoration: none;
  }

  .wait {
    flex-basis: 100%;
  }
</style>
