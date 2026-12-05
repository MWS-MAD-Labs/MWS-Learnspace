<script lang="ts">
  import { Eye } from "@lucide/svelte";
  import { goto } from "$app/navigation";
  import ReviewBar from "#lib/components/review/ReviewBar.svelte";
  import { ActionsMenu } from "#lib/components/ui/index.ts";
  import { IepReportText, IepViewText } from "#lib/constants/copy.ts";
  import { IepReportStatus } from "#lib/constants/iep.ts";
  import { IepNarrativeText } from "#lib/constants/iep-report-narrative.ts";
  import { iepNarrativeRoute, iepReportViewRoute } from "#lib/constants/routes.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import type { IepReportState } from "#lib/stores/iep-report.svelte.ts";
  import { REPORT_STATUS_LABEL, REPORT_STATUS_TONE, canWriteReports } from "#lib/utils/iep-report.ts";

  // What is done with the report of a period, at the top of its page: where it stands, the way to look at it, and the way to its narrative, which is
  // where it is written, sent for review, decided on and sent to the guardians. `sheet` is given by the report of a semester, which has the IEP of the
  // semester beside its progress report: View then asks which of the two.
  // The bar itself is the one every reviewed report uses (components/review/ReviewBar.svelte); this puts the IEP's words and state in it.
  let { state, studentId, sheet }: { state: IepReportState | null; studentId: string; sheet?: { href: string } } = $props();

  const shown = $derived(state?.report ?? null);
  const mayWrite = $derived(canWriteReports(session.user?.permissions ?? []));
  // The teacher writes it, the reviewers read it where it waits, and anyone sees it once it is approved.
  const toWrite = $derived(shown?.status === IepReportStatus.GENERATED || shown?.status === IepReportStatus.REVISION_REQUESTED);
  const sendLabel = $derived(toWrite ? IepNarrativeText.WRITE : shown?.status === IepReportStatus.EDITOR_REVIEW ? IepNarrativeText.REVIEW : IepNarrativeText.OPEN);
  const labels = $derived({ region: IepReportText.REVIEW_BAR, view: IepViewText.VIEW, revise: IepReportText.REQUEST_REVISION, approve: IepReportText.APPROVE, send: sendLabel });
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
    canReview={false}
    canSubmit={!toWrite || mayWrite}
    saving={false}
    onapprove={() => undefined}
    onrevise={() => undefined}
    onsend={() => void goto(iepNarrativeRoute(shown.id))}
  />
{/if}
