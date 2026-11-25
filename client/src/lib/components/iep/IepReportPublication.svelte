<script lang="ts">
  import { Eye } from "@lucide/svelte";
  import { goto } from "$app/navigation";
  import { Badge, Button, Card } from "#lib/components/ui/index.ts";
    import { IepDeliveryText, IepPublishText } from "#lib/constants/copy.ts";
  import { IepDeliveryState } from "#lib/constants/iep.ts";
  import { iepReportGuardianRoute } from "#lib/constants/routes.ts";
  import type { IepReportState } from "#lib/stores/iep-report.svelte.ts";
  import { ButtonSize, ButtonVariant } from "#lib/constants/ui.ts";
  import { deliveryBadge, deliveryTrack } from "#lib/utils/iep-report-timeline.ts";
  import IepDeliveryDialog from "./IepDeliveryDialog.svelte";
  import IepDeliveryTrack from "./IepDeliveryTrack.svelte";

  // How the report reaches the guardians, in one card: where it stands and what can be done, what they receive, who sent it, and for each
  // guardian what became of the email and whether they read the report.
  // `preview` is the page where the staff look at what guardians read: the way to it is not offered again there.
  let { state, preview = false }: { state: IepReportState; preview?: boolean } = $props();

  const report = $derived(state.report);
  const publication = $derived(report?.publication ?? null);
  const delivery = $derived(report?.delivery ?? null);
  const badge = $derived(report ? deliveryBadge(report) : null);
  const track = $derived(report ? deliveryTrack(report, state.publications[0]?.guardians ?? []) : []);
  const newerWaiting = $derived(!!report && !!publication && publication.report_version < report.current.version_number);
</script>

{#if report && badge && (delivery || publication || report.can_publish)}
  <Card>
    <section class="delivery" aria-labelledby="report-delivery">
      <header class="head">
        <div class="title">
          <h2 id="report-delivery">{IepDeliveryText.TITLE}</h2>
          <Badge label={badge.label} tone={badge.tone} />
        </div>
        <div class="tools">
          {#if delivery?.can_manage}
            <Button label={IepDeliveryText.SEND_NOW} size={ButtonSize.COMPACT} loading={state.saving} onclick={() => state.sendNow()} />
            {#if delivery.state !== IepDeliveryState.HELD}
              <Button label={IepDeliveryText.HOLD} variant={ButtonVariant.OUTLINE} size={ButtonSize.COMPACT} disabled={state.saving} onclick={() => state.hold()} />
            {/if}
            <Button label={IepDeliveryText.RESCHEDULE} variant={ButtonVariant.OUTLINE} size={ButtonSize.COMPACT} disabled={state.saving} onclick={() => state.openSchedule()} />
          {:else if report.can_publish}
            <Button label={publication ? IepPublishText.PUBLISH_AGAIN : IepPublishText.PUBLISH} size={ButtonSize.COMPACT} loading={state.saving} onclick={() => state.publish()} />
          {/if}
          {#if !preview}<Button label={IepDeliveryText.PREVIEW} icon={Eye} size={ButtonSize.COMPACT} onclick={() => goto(iepReportGuardianRoute(report.student.id, report.id))} />{/if}
        </div>
      </header>

      <IepDeliveryTrack steps={track} onresend={report.can_resend ? () => state.resendEmail() : undefined} resending={state.saving} />

      <p class="receive">{IepDeliveryText.RECEIVE_NOTE}</p>

      {#if newerWaiting}<p class="warning" role="status">{IepPublishText.NEWER_NOT_SHARED}</p>{/if}

    </section>
  </Card>
  <IepDeliveryDialog {state} />
{/if}

<style lang="scss">
  .delivery {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .title,
  .tools {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
  }

  .tools {
    gap: var(--space-2);
  }

  h2,
  p {
    margin: 0;
  }

  h2 {
    font-size: var(--text-md);
  }

  .receive {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .warning {
    padding: var(--space-2) var(--space-3);
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);
    font-size: var(--text-sm);
  }
</style>
