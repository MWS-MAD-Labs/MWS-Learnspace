<script lang="ts">
  import DeliveryPanel from "#lib/components/review/DeliveryPanel.svelte";
  import { IepDeliveryText, IepPublishText } from "#lib/constants/copy.ts";
  import { DELIVERED_BY_SCHEDULE } from "#lib/constants/iep.ts";
  import type { IepReportState } from "#lib/stores/iep-report.svelte.ts";
  import { deliveryBadge, deliveryTrack } from "#lib/utils/iep-report-timeline.ts";

  // How the report reaches the guardians, in one card: where it stands and what can be done, what they receive, who sent it, and for each
  // guardian what became of the email and whether they read the report. The card is the one every shared report uses (components/review/DeliveryPanel.svelte);
  // this puts the IEP's words and stops in it.
  let { state }: { state: IepReportState } = $props();

  const report = $derived(state.report);
  const publication = $derived(report?.publication ?? null);
  const delivery = $derived(report?.delivery ?? null);
  const badge = $derived(report ? deliveryBadge(report) : null);
  const track = $derived(report ? deliveryTrack(report, state.publications[0]?.guardians ?? []) : []);
  const newerWaiting = $derived(!!report && !!publication && publication.report_version < report.current.version_number);
  // The SE teacher of the student sends it, once it is approved; nobody else has a button here.
  const action = $derived(delivery?.can_send ? { label: IepDeliveryText.SEND_NOW, run: () => state.sendNow() } : report?.can_publish ? { label: publication ? IepPublishText.PUBLISH_AGAIN : IepDeliveryText.SEND_NOW, run: () => state.publish() } : undefined);
</script>

{#if report && badge && (delivery || publication || report.can_publish || DELIVERED_BY_SCHEDULE.includes(report.report_type))}
  <DeliveryPanel
    id="report-delivery"
    title={IepDeliveryText.TITLE}
    badge={{ label: badge.label, tone: badge.tone }}
    {action}
    steps={track}
    trackCaption={IepDeliveryText.TRACK_CAPTION}
    resendLabel={IepDeliveryText.RESEND}
    onresend={report.can_resend ? () => state.resendEmail() : undefined}
    saving={state.saving}
    note={IepDeliveryText.RECEIVE_NOTE}
    warning={newerWaiting ? IepPublishText.NEWER_NOT_SHARED : null}
  />
{/if}
