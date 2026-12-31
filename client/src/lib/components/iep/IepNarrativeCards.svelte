<script lang="ts">
  import { untrack } from "svelte";
  import IepReportPublication from "#lib/components/iep/IepReportPublication.svelte";
  import RevisionDialog from "#lib/components/review/RevisionDialog.svelte";
  import ReviewTrail from "#lib/components/review/ReviewTrail.svelte";
  import { Badge, Button, Card, ErrorState, InlineLoader, StepList, Textarea } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IEP_NARRATIVE_PART_LABEL, IEP_NARRATIVE_STATUS_LABEL, IepNarrativePart, IepNarrativeText } from "#lib/constants/iep-report-narrative.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import IepNarrativeInsert from "#lib/components/iep/IepNarrativeInsert.svelte";
  import { trackSteps } from "#lib/utils/delivery-track.ts";
  import { narrativeValues } from "#lib/utils/iep-narrative-tokens.ts";
  import { waitingFor } from "#lib/utils/class-narrative.ts";
  import { reportPeriodLabel } from "#lib/utils/iep-report.ts";
  import { IepReportState } from "#lib/stores/iep-report.svelte.ts";
  import { IepNarrativeState } from "#lib/stores/iep-report-narrative.svelte.ts";
  import { iepNarrativeTrack, iepNarrativeTrail, isPointsPart, narrativeNote, partMax } from "#lib/utils/iep-report-narrative.ts";

  // The cards of the narrative of one IEP report: a card for each part, written by the SE teacher and marked as done one by one, then reviewed by the phases of
  // the unit. The report itself is read only except its photos.
  let { reportId }: { reportId: string } = $props();
  const state = $derived(new IepNarrativeState(reportId));

  // Once approved the report is scheduled for the guardians, and the SE teacher may send it now: the card is the one the report uses.
  const delivery = $derived(new IepReportState(reportId));

  $effect(() => {
    const current = state;
    untrack(() => void current.load());
  });
  // The report is read for the words of the student that the texts of Insert From Narrative Texts fill in, and for the delivery once approved.
  $effect(() => {
    const current = delivery;
    untrack(() => void current.load());
  });
  const values = $derived(delivery.report ? narrativeValues(delivery.report, reportPeriodLabel(delivery.report.period_start, delivery.report.period_end)) : undefined);
  const insertable = (part: IepNarrativePart) => part === IepNarrativePart.NARRATIVE;

  const hint = (part: IepNarrativePart) => (isPointsPart(part) ? IepNarrativeText.POINTS_HINT : "");
</script>

<section class="page">
  {#if state.status === LoadStatus.LOADING}
    <InlineLoader label={IepNarrativeText.LOADING} />
  {:else if state.status !== LoadStatus.OK || !state.narrative}
    <ErrorState title={IepNarrativeText.FAILED} onretry={() => void state.load()} />
  {:else}
    {@const narrative = state.narrative}
    <div class="bar">
      <Badge label={IEP_NARRATIVE_STATUS_LABEL[narrative.status]} />
      {#if state.editable}<span class="muted">{state.progress.done}/{state.progress.total} {IepNarrativeText.PROGRESS}</span>{/if}
      {#if waitingFor(narrative.review)}<span class="muted">{waitingFor(narrative.review)}</span>{/if}
      {#if narrative.can_decide}
        <Button label={IepNarrativeText.REQUEST_REVISION} variant={ButtonVariant.OUTLINE} disabled={state.working !== null} onclick={() => state.openRevision()} />
        <Button label={IepNarrativeText.APPROVE} disabled={state.working !== null} loading={state.working === "APPROVE"} onclick={() => void state.approve()} />
      {/if}
    </div>

    {#if narrativeNote(narrative)}<p class="blocked" role="status">{narrativeNote(narrative)}</p>{/if}

    {#each narrative.sections as row (row.part)}
      {@const part = row.part as IepNarrativePart}
      <Card>
        <section class="card" aria-labelledby="part-{part}">
          <div class="head">
            <h2 id="part-{part}">{IEP_NARRATIVE_PART_LABEL[part]}</h2>
            {#if row.done}<Badge label={IepNarrativeText.PROGRESS} />{/if}
          </div>
          {#if part === IepNarrativePart.GOAL_NOTES}
            {#each state.goals as goal (goal.id)}
              {#if row.can_write}
                <div class="helpers"><IepNarrativeInsert snapshot={delivery.report?.current.snapshot} {values} current={state.notes[goal.id] ?? ""} oninsert={(words) => state.setNote(goal.id, words)} /></div>
              {/if}
              <Textarea id="note-{goal.id}" label={goal.label} value={state.notes[goal.id] ?? ""} maxlength={3000} disabled={!row.can_write} oninput={(value) => state.setNote(goal.id, value)} />
            {/each}
          {:else}
            {#if row.can_write && insertable(part)}
              <div class="helpers"><IepNarrativeInsert snapshot={delivery.report?.current.snapshot} {values} current={state.text(part)} oninsert={(words) => state.setText(part, words)} /></div>
            {/if}
            <Textarea id="field-{part}" label={IEP_NARRATIVE_PART_LABEL[part]} value={state.text(part)} maxlength={isPointsPart(part) ? partMax(part) * 8 : partMax(part)} rows={isPointsPart(part) ? 5 : 6} disabled={!row.can_write} error={state.problem(part) ?? undefined} oninput={(value) => state.setText(part, value)} />
            {#if hint(part)}<p class="muted">{hint(part)}</p>{/if}
          {/if}
          <div class="actions">
            {#if row.can_write}
              <Button label={IepNarrativeText.SAVE} variant={ButtonVariant.OUTLINE} disabled={!state.canSave(part)} loading={state.working === part} onclick={() => void state.save(part)} />
              <Button label={IepNarrativeText.MARK_DONE} disabled={!state.canDone(part)} onclick={() => void state.done(part)} />
            {:else if row.done && state.editable}
              <Button label={IepNarrativeText.REOPEN} variant={ButtonVariant.OUTLINE} disabled={state.working !== null} onclick={() => void state.reopen(part)} />
            {/if}
          </div>
        </section>
      </Card>
    {/each}

    <Card>
      <section aria-labelledby="iep-narrative-next">
        <h2 id="iep-narrative-next">{IepNarrativeText.NEXT_TITLE}</h2>
        <StepList steps={trackSteps(iepNarrativeTrack(narrative))} label={IepNarrativeText.NEXT_CAPTION} />
      </section>
    </Card>
    {#if narrative.status === "APPROVED" && delivery.report}<IepReportPublication state={delivery} />{/if}
    <Card>
      <section aria-labelledby="iep-narrative-trail">
        <h2 id="iep-narrative-trail">{IepNarrativeText.TRAIL}</h2>
        <ReviewTrail steps={iepNarrativeTrail(state.reviews, narrative.review.phases)} empty={IepNarrativeText.TRAIL_NONE} />
      </section>
    </Card>

    <RevisionDialog
      id="iep-narrative-revision"
      title={IepNarrativeText.REVISION_TITLE}
      commentLabel={IepNarrativeText.COMMENT_LABEL}
      closeLabel={IepNarrativeText.CLOSE}
      confirmLabel={IepNarrativeText.CONFIRM_REVISION}
      open={state.asking}
      comment={state.comment}
      maxLength={state.maxComment}
      saving={state.working === "REQUEST_REVISION"}
      canSubmit={state.canRequestRevision}
      oncomment={(value) => state.setComment(value)}
      onsubmit={() => void state.requestRevision()}
      onclose={() => state.closeRevision()}
    />
  {/if}
</section>

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .blocked {
    margin: 0;
    color: var(--color-warning);
    font-size: var(--text-sm);
  }

  .bar,
  .head,
  .helpers {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: var(--space-3);
  }

  .head {
    justify-content: space-between;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
  }

  .card {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  h2 {
    margin: 0;
    font-size: var(--text-md);
    font-weight: 600;
  }
</style>
