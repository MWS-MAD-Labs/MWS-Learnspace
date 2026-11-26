<script lang="ts">
  import { Eye, FileText } from "@lucide/svelte";
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { Badge, Button } from "#lib/components/ui/index.ts";
  import { IepReportText, IepRunningText, IepViewText, IepWeeklyText } from "#lib/constants/copy.ts";
  import { IepReportStatus, IepReportType } from "#lib/constants/iep.ts";
  import { iepReportViewRoute } from "#lib/constants/routes.ts";
  import { BadgeTone, ButtonSize, ButtonVariant } from "#lib/constants/ui.ts";
  import { IepReportState } from "#lib/stores/iep-report.svelte.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";
  import { REPORT_STATUS_LABEL, REPORT_STATUS_TONE } from "#lib/utils/iep-report.ts";
  import IepReportNarrative from "./IepReportNarrative.svelte";
  import IepReportPublication from "./IepReportPublication.svelte";
  import IepReportRevisionDialog from "./IepReportRevisionDialog.svelte";
  import IepReportTrail from "./IepReportTrail.svelte";

  // The report of a period where the period is told, in one place for everyone who has a part in it: the way to the sheet for print at the top
  // with the decision and the sending that the viewer may make, then the narrative of a semester, the review trail, and the delivery to the
  // guardians. What each viewer may press comes from the report itself, so the SE teacher, the coordinator and the director each see theirs.
  // `report` is the one of another period such as the month or the semester; left out, it is the report of the week looked at.
  // `state` is given by a page that owns the report and shows its decision and sending elsewhere (the bar at the top of the week), so the two stay
  // the same report; then the row of buttons is not drawn here.
  let { studentId, report: given, empty, withNarrative = false, sheet, state: shared, onchanged }: { studentId: string; report?: { id: string; status: string } | null; empty?: string; withNarrative?: boolean; sheet?: { href: string }; state?: IepReportState | null; onchanged?: () => void } = $props();

  const student = useIepStudent();
  const plan = $derived(student.plans.find((item) => item.id === student.design?.plan?.id) ?? null);
  const found = $derived(given !== undefined ? given : (plan?.units.find((unit) => unit.week_starting === student.weekLooked)?.report ?? null));
  const own = $derived(shared === undefined && found ? new IepReportState(found.id) : null);
  const state = $derived(shared !== undefined ? shared : own);

  $effect(() => {
    const current = own;
    if (current) untrack(() => void current.load());
  });

  // What was decided or sent here changes the week, the month and the reports around it: the page of the student reads them again.
  let seen: string | undefined;
  $effect(() => {
    const now = state?.report?.status;
    if (seen !== undefined && now !== undefined && now !== seen) {
      student.markStale();
      void student.refreshIfStale();
      onchanged?.();
    }
    seen = now;
  });

  const shown = $derived(state?.report ?? null);
  // Said to the ones who cannot decide: who the report waits for.
  const waitingFor = $derived(!shown || shown.can_review ? null : shown.status === IepReportStatus.COORDINATOR_REVIEW ? IepWeeklyText.WAITING : shown.status === IepReportStatus.DIRECTOR_REVIEW ? IepWeeklyText.WAITING_DIRECTOR : null);
</script>

{#if state}
  {#if shown}
    <div class="panel">
      <div class="top" class:hidden={shared !== undefined}>
        <Badge label={REPORT_STATUS_LABEL[shown.status]} tone={REPORT_STATUS_TONE[shown.status]} />
        <div class="actions">
          <!-- One way to look at the report; there, a toggle moves between the sheet as it is printed and as the guardians read it. The report of a
               semester also has the IEP of the semester beside it. -->
          {#if sheet}
            <Button label={IepViewText.IEP_SEMESTER} icon={FileText} size={ButtonSize.COMPACT} onclick={() => goto(sheet.href)} />
            <Button label={IepViewText.PROGRESS_REPORT} icon={Eye} size={ButtonSize.COMPACT} onclick={() => goto(iepReportViewRoute(studentId, shown.id))} />
          {:else}
            <Button label={IepViewText.VIEW} icon={Eye} size={ButtonSize.COMPACT} onclick={() => goto(iepReportViewRoute(studentId, shown.id))} />
          {/if}
          {#if shown.can_review}
            <Button label={IepReportText.REQUEST_REVISION} variant={ButtonVariant.OUTLINE} size={ButtonSize.COMPACT} disabled={state.saving} onclick={() => state.openRevision()} />
            <Button label={IepReportText.APPROVE} size={ButtonSize.COMPACT} loading={state.saving} onclick={() => state.approve()} />
          {/if}
          <!-- Sent with the week for a weekly report, so this is only its way out when that could not be done; the others are sent by hand. -->
          {#if shown.can_submit}
            <Button label={IepWeeklyText.SEND} size={ButtonSize.COMPACT} loading={state.saving} onclick={() => state.submit()} />
          {/if}
        </div>
      </div>
      {#if shown.is_stale}<p class="warning" role="status">{IepReportText.STALE_REPORT}</p>{/if}
      {#if waitingFor}<p class="muted" role="status">{waitingFor}</p>{/if}

      {#if withNarrative && shown.report_type !== IepReportType.WEEKLY}
        <section class="part" aria-label={IepReportText.NARRATIVE_TITLE}>
          <h3>{IepReportText.NARRATIVE_TITLE}</h3>
          <IepReportNarrative {state} />
        </section>
      {/if}

      <IepReportPublication {state} />

      <!-- The trail is the last of the panel, the same on every page where a report is told. -->
      <section class="part" aria-label={IepReportText.REVIEW_TRAIL}>
        <h3>{IepReportText.REVIEW_TRAIL}</h3>
        <IepReportTrail reviews={shown.reviews} titled={false} />
      </section>
      <IepReportRevisionDialog {state} />
    </div>
  {/if}
{:else}
  <p class="line"><Badge label={IepRunningText.NO_REPORT} tone={BadgeTone.NEUTRAL} /> <span class="muted">{empty ?? IepWeeklyText.NO_REPORT}</span></p>
{/if}

<style lang="scss">
  .panel {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .top.hidden {
    display: none;
  }

  .top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .part {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  h3 {
    margin: 0;
    font-size: var(--text-md);
  }

  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
    margin: 0;
    font-size: var(--text-sm);
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .warning {
    margin: 0;
    padding: var(--space-3);
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);
    font-size: var(--text-sm);
  }
</style>
