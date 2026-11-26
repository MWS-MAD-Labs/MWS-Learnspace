<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import IepReportPanel from "#lib/components/iep/IepReportPanel.svelte";
  import IepWeekReviewBar from "#lib/components/iep/IepWeekReviewBar.svelte";
  import { ActionBar, Card, Textarea } from "#lib/components/ui/index.ts";
  import { IepRevisionText, IepWeeklyText } from "#lib/constants/copy.ts";
  import EvidencePage from "../evidence/+page.svelte";
  import { IepReportState } from "#lib/stores/iep-report.svelte.ts";
  import { IepRevisionDraftState } from "#lib/stores/iep-revision-draft.svelte.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";
  import { REVISE_PARAM } from "#lib/utils/iep-revision.ts";

  // The week of the IEP as a document of numbered sections: the evidence of the week, its notes, files and versions, and under them the
  // report the week makes. The decision on that report and the way to look at it are at the top of the page, so the one report is read here once
  // and given to both. A revision looks at the same page as a review, where the coordinator flags the fields to put right. The plan of the month
  // has its own tab.
  const student = useIepStudent();
  const design = $derived(student.design);
  const studentId = $derived(page.params.id ?? "");
  const plan = $derived(student.plans.find((item) => item.id === student.design?.plan?.id) ?? null);
  const found = $derived(plan?.units.find((unit) => unit.week_starting === student.weekLooked)?.report ?? null);
  const reportState = $derived(found ? new IepReportState(found.id) : null);

  $effect(() => {
    const current = reportState;
    if (current) untrack(() => void current.load());
  });

  // The review is for the one who may decide the report, and is asked for in the address.
  const draft = new IepRevisionDraftState(() => reportState);
  const reviewing = $derived(page.url.searchParams.get(REVISE_PARAM) === "1" && (reportState?.report?.can_review ?? false));
  $effect(() => {
    draft.active = reviewing;
    if (!reviewing) untrack(() => draft.reset());
  });

  // Send to Coordinator of the report of the week is at the right of the row of tabs.
  $effect(() => {
    const current = reportState;
    if (!student.barHosted || !current?.report?.can_submit) return;
    student.claimActions("weekly", [{ key: "send", label: IepWeeklyText.SEND, primary: true, loading: current.saving, disabled: false, run: () => void current.submit() }]);
    return () => student.releaseActions("weekly");
  });

  async function leaveReview() {
    const params = new URLSearchParams(page.url.search);
    params.delete(REVISE_PARAM);
    await goto(`${page.url.pathname}${params.size > 0 ? `?${params}` : ""}`, { replaceState: true });
  }

  async function sendRevision() {
    if (await draft.send()) await leaveReview();
  }

  onMount(() => {
    void student.refreshIfStale();
  });
</script>

{#snippet report()}
  <IepReportPanel {studentId} state={reportState} />
{/snippet}

{#snippet review()}
  <IepWeekReviewBar state={reportState} {studentId} sendHosted={student.holdsActions("weekly")} />
{/snippet}

{#if design}
  {#if reviewing}
    <Card>
      <section class="intro" aria-label={IepRevisionText.BAR}>
        <h2>{IepRevisionText.TITLE}</h2>
        <p>{IepRevisionText.INTRO}</p>
        <Textarea id="revision-note" label={IepRevisionText.NOTE_LABEL} rows={3} maxlength={draft.maxNote} value={draft.note} oninput={(value) => draft.setNote(value)} />
      </section>
    </Card>
  {/if}
  <EvidencePage {report} {review} {draft} />
  {#if reviewing}
    <ActionBar label={IepRevisionText.BAR} form="revision-note" cancelLabel={IepRevisionText.CANCEL} saveLabel={IepRevisionText.SEND} saving={reportState?.saving ?? false} disabled={!draft.canSend} onsave={() => void sendRevision()} oncancel={() => void leaveReview()}>
      {IepRevisionText.BAR}: {draft.count} {IepRevisionText.POINTS}
    </ActionBar>
  {/if}
{/if}

<style lang="scss">
  .intro {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);

    h2 {
      margin: 0;
      font-size: var(--text-md);
    }

    p {
      margin: 0;
      color: var(--color-text-muted);
      font-size: var(--text-sm);
    }
  }
</style>
