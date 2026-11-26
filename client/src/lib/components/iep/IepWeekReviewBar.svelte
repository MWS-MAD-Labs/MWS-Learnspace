<script lang="ts">
  import { Eye } from "@lucide/svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { ActionsMenu, Badge, Button, IconButton } from "#lib/components/ui/index.ts";
  import { IepReportText, IepViewText, IepWeeklyText } from "#lib/constants/copy.ts";
  import { iepReportViewRoute } from "#lib/constants/routes.ts";
  import { ButtonSize, ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import type { IepReportState } from "#lib/stores/iep-report.svelte.ts";
  import { REVISE_PARAM } from "#lib/utils/iep-revision.ts";
  import { REPORT_STATUS_LABEL, REPORT_STATUS_TONE } from "#lib/utils/iep-report.ts";

  // What is done with the report of the week, at the top of the page of the week where the one who decides looks first: where it stands, the way
  // to look at it, and Approve or Revision for the one who may decide. Revision opens the week as a review, to say which fields to put right.
  // `onrevise` is what Revision does for a report that is revised in words (the month): the week opens as a review instead.
  // `sheet` is given by the report of a semester, which has the IEP of the semester beside its progress report: View then asks which of the two.
  // `sendHosted` is true while Send to Coordinator is shown at the right of the row of tabs, so it is not drawn twice.
  let { state, studentId, onrevise, sheet, sendHosted = false }: { state: IepReportState | null; studentId: string; onrevise?: () => void; sheet?: { href: string }; sendHosted?: boolean } = $props();

  const shown = $derived(state?.report ?? null);

  function revise() {
    const params = new URLSearchParams(page.url.search);
    params.set(REVISE_PARAM, "1");
    void goto(`${page.url.pathname}?${params}`);
  }
</script>

{#if state && shown}
  <div class="review" aria-label={IepReportText.REVIEW_BAR}>
    <Badge label={REPORT_STATUS_LABEL[shown.status]} tone={REPORT_STATUS_TONE[shown.status]} />
    {#if sheet}
      <ActionsMenu
        id="view-{shown.id}"
        label={IepViewText.VIEW}
        icon={Eye}
        items={[
          { label: IepViewText.IEP_SEMESTER, action: () => void goto(sheet.href) },
          { label: IepViewText.PROGRESS_REPORT, action: () => void goto(iepReportViewRoute(studentId, shown.id)) },
        ]}
      />
    {:else}
      <IconButton label={IepViewText.VIEW} icon={Eye} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => goto(iepReportViewRoute(studentId, shown.id))} />
    {/if}
    {#if shown.can_review}
      <Button label={IepReportText.REQUEST_REVISION} variant={ButtonVariant.OUTLINE} size={ButtonSize.COMPACT} disabled={state.saving} onclick={onrevise ?? revise} />
      <Button label={IepReportText.APPROVE} size={ButtonSize.COMPACT} loading={state.saving} onclick={() => state.approve()} />
    {/if}
    <!-- Sent with the week, so this is only its way out when that could not be done. -->
    {#if shown.can_submit && !sendHosted}
      <Button label={IepWeeklyText.SEND} size={ButtonSize.COMPACT} loading={state.saving} onclick={() => state.submit()} />
    {/if}
  </div>
{/if}

<style lang="scss">
  .review {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: var(--space-2);
  }
</style>
