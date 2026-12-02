<script lang="ts">
  import { Eye } from "@lucide/svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import ReviewBar from "#lib/components/review/ReviewBar.svelte";
  import { ActionsMenu } from "#lib/components/ui/index.ts";
  import { IepReportText, IepViewText, IepWeeklyText } from "#lib/constants/copy.ts";
  import { iepReportViewRoute } from "#lib/constants/routes.ts";
  import type { IepReportState } from "#lib/stores/iep-report.svelte.ts";
  import { REVISE_PARAM } from "#lib/utils/iep-revision.ts";
  import { REPORT_STATUS_LABEL, REPORT_STATUS_TONE } from "#lib/utils/iep-report.ts";

  // What is done with the report of the week, at the top of the page of the week where the one who decides looks first: where it stands, the way
  // to look at it, and Approve or Revision for the one who may decide. Revision opens the week as a review, to say which fields to put right.
  // `onrevise` is what Revision does for a report that is revised in words (the month): the week opens as a review instead.
  // `sheet` is given by the report of a semester, which has the IEP of the semester beside its progress report: View then asks which of the two.
  // `sendHosted` is true while Send to Coordinator is shown at the right of the row of tabs, so it is not drawn twice.
  // The bar itself is the one every reviewed report uses (components/review/ReviewBar.svelte); this puts the IEP's words and state in it.
  let { state, studentId, onrevise, sheet, sendHosted = false }: { state: IepReportState | null; studentId: string; onrevise?: () => void; sheet?: { href: string }; sendHosted?: boolean } = $props();

  const shown = $derived(state?.report ?? null);
  const labels = { region: IepReportText.REVIEW_BAR, view: IepViewText.VIEW, revise: IepReportText.REQUEST_REVISION, approve: IepReportText.APPROVE, send: IepWeeklyText.SEND };

  function revise() {
    const params = new URLSearchParams(page.url.search);
    params.set(REVISE_PARAM, "1");
    void goto(`${page.url.pathname}?${params}`);
  }
</script>

{#snippet sheetMenu(id: string, href: string)}
  <ActionsMenu
    id="view-{id}"
    label={IepViewText.VIEW}
    icon={Eye}
    items={[
      { label: IepViewText.IEP_SEMESTER, action: () => void goto(href) },
      { label: IepViewText.PROGRESS_REPORT, action: () => void goto(iepReportViewRoute(studentId, id)) },
    ]}
  />
{/snippet}

{#if state && shown}
  <!-- A snippet is drawn only with {@render}, so the menu of the semester is wrapped in one that takes nothing. -->
  {#snippet viewMenu()}
    {#if sheet}{@render sheetMenu(shown.id, sheet.href)}{/if}
  {/snippet}
  <ReviewBar
    {labels}
    status={{ label: REPORT_STATUS_LABEL[shown.status], tone: REPORT_STATUS_TONE[shown.status] }}
    onview={() => goto(iepReportViewRoute(studentId, shown.id))}
    view={sheet ? viewMenu : undefined}
    canReview={shown.can_review}
    canSubmit={shown.can_submit}
    saving={state.saving}
    onapprove={() => state.approve()}
    onrevise={onrevise ?? revise}
    onsend={() => state.submit()}
    {sendHosted}
  />
{/if}
