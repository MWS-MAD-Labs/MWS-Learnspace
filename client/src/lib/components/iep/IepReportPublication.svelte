<script lang="ts">
  import { Badge, Button, Card, Table } from "#lib/components/ui/index.ts";
  import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
  import { IepDeliveryText, IepPublishText } from "#lib/constants/copy.ts";
  import { IepDeliveryState } from "#lib/constants/iep.ts";
  import type { IepReportState } from "#lib/stores/iep-report.svelte.ts";
  import { ButtonSize, ButtonVariant, type TableColumn } from "#lib/constants/ui.ts";
  import { deliveryBadge, deliveryGuardianRows, deliveryLine, type DeliveryGuardianRow } from "#lib/utils/iep-report-timeline.ts";
  import { formatSchoolDateTime } from "#lib/utils/school-date.ts";
  import IepDeliveryDialog from "./IepDeliveryDialog.svelte";
  import IepGuardianPreviewDialog from "./IepGuardianPreviewDialog.svelte";
  import IepPersonTag from "./IepPersonTag.svelte";

  // How the report reaches the guardians, in one card: where it stands and what can be done, what they receive, who sent it, and for each
  // guardian what became of the email and whether they read the report.
  let { state }: { state: IepReportState } = $props();

  const report = $derived(state.report);
  const publication = $derived(report?.publication ?? null);
  const delivery = $derived(report?.delivery ?? null);
  const badge = $derived(report ? deliveryBadge(report) : null);
  const rows = $derived(deliveryGuardianRows(state.publications[0]?.guardians ?? []));
  const newerWaiting = $derived(!!report && !!publication && publication.report_version < report.current.version_number);
  const columns: readonly TableColumn[] = [
    { key: "name", label: IepDeliveryText.COL_GUARDIAN },
    { key: "relationship", label: IepDeliveryText.COL_RELATIONSHIP },
    { key: "email", label: IepDeliveryText.COL_EMAIL },
    { key: "read", label: IepDeliveryText.COL_READ },
  ];
  const cellOf = (row: DeliveryGuardianRow, key: string) => row[key as keyof DeliveryGuardianRow];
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
          <Button label={IepDeliveryText.PREVIEW} variant={ButtonVariant.OUTLINE} size={ButtonSize.COMPACT} onclick={() => state.openPreview()} />
        </div>
      </header>

      <dl class="read">
        <div>
          <dt>{IepDeliveryText.STATUS}</dt>
          <dd>{delivery ? deliveryLine(delivery) : publication ? `${IepPublishText.SHARED} ${formatSchoolDateTime(publication.published_at, SCHOOL_TIME_ZONE)}` : IepPublishText.NOT_SHARED}</dd>
        </div>
        {#if delivery?.note}
          <div>
            <dt>{IepDeliveryText.FAILED}</dt>
            <dd>{delivery.note}</dd>
          </div>
        {/if}
        {#if publication}
          <div>
            <dt>{IepDeliveryText.SENT_BY}</dt>
            <dd class="who"><IepPersonTag person={publication.published_by} /><span class="muted">{formatSchoolDateTime(publication.published_at, SCHOOL_TIME_ZONE)}</span></dd>
          </div>
        {/if}
        <div>
          <dt>{IepDeliveryText.RECEIVE_TITLE}</dt>
          <dd>
            <ul class="receive">
              <li>{IepDeliveryText.RECEIVE_EMAIL}</li>
              <li>{IepDeliveryText.RECEIVE_PORTAL}</li>
            </ul>
            <p class="muted">{IepDeliveryText.NOT_SHARED}</p>
          </dd>
        </div>
      </dl>

      {#if newerWaiting}<p class="warning" role="status">{IepPublishText.NEWER_NOT_SHARED}</p>{/if}

      {#if rows.length > 0}
        <Table {columns} {rows} rowKey={(row) => row.id} caption={IepDeliveryText.TABLE_CAPTION}>
          {#snippet cell(row, column)}{cellOf(row, column.key)}{/snippet}
        </Table>
      {/if}
    </section>
  </Card>
  <IepDeliveryDialog {state} />
  <IepGuardianPreviewDialog {state} />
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
  .tools,
  .who {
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

  .read {
    @include iep-detail-list(12rem);

    dd {
      color: var(--color-text);
      font-size: var(--text-sm);
    }
  }

  .receive {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    margin: 0 0 var(--space-2);
    padding-inline-start: var(--space-4);
  }

  .muted {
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
