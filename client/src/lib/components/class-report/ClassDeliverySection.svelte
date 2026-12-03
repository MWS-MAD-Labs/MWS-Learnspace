<script lang="ts">
  import DeliveryPanel from "#lib/components/review/DeliveryPanel.svelte";
  import { ReportReviewText } from "#lib/constants/class-report.ts";
  import type { ClassReportReviewState } from "#lib/stores/class-report-review.svelte.ts";
  import { classDeliveryBadge, classDeliveryTrack } from "#lib/utils/class-report-review.ts";

  // How the report of the class goes to the guardians: one delivery for every student of the class, whatever the kind of report. The words are the same for all.
  let { review, id }: { review: ClassReportReviewState; id: string } = $props();

  const delivery = $derived(review.report?.delivery ?? null);
</script>

{#if review.report}
  <DeliveryPanel
    bare
    {id}
    title={ReportReviewText.DELIVERY}
    badge={classDeliveryBadge(delivery)}
    action={delivery?.can_send ? { label: ReportReviewText.SEND_NOW, run: () => void review.sendNow() } : undefined}
    steps={classDeliveryTrack(review.report)}
    trackCaption={ReportReviewText.TRACK_CAPTION}
    resendLabel={ReportReviewText.RESEND}
    onresend={review.report.can_resend ? () => void review.resend() : undefined}
    saving={review.saving}
    note={ReportReviewText.RECEIVE_NOTE}
  />
{/if}
