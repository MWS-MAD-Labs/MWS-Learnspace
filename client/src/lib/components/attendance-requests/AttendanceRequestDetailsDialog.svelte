<script lang="ts">
  import AttendanceStatusText from "#lib/components/attendance/AttendanceStatusText.svelte";
  import { Button, DetailItem, DetailList, Dialog, LongText } from "#lib/components/ui/index.ts";
  import { AttendanceRequestText, ButtonLabel, ClassText } from "#lib/constants/copy.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { AttendanceRequestsState } from "#lib/stores/attendance-requests.svelte.ts";

  let { requests }: { requests: AttendanceRequestsState } = $props();
</script>

<Dialog id="attendance-request-details" title={AttendanceRequestText.DETAILS_TITLE} open={requests.details !== null} onclose={() => requests.closeDetails()} wide>
  {#if requests.details}
    {@const item = requests.details}
    <DetailList>
      <DetailItem label={AttendanceRequestText.STUDENT}>{item.student.full_name}</DetailItem>
      <DetailItem label={AttendanceRequestText.CLASS}>{item.class.name}</DetailItem>
      <DetailItem label={AttendanceRequestText.DATE}>{item.attendance_date}</DetailItem>
      <DetailItem label={AttendanceRequestText.FROM}><AttendanceStatusText status={item.previous.status} /></DetailItem>
      <DetailItem label={AttendanceRequestText.TO}><AttendanceStatusText status={item.proposed.status} /></DetailItem>
      <DetailItem label={AttendanceRequestText.REQUESTED_BY}>{item.requested_by.full_name ?? item.requested_by.email}</DetailItem>
      <DetailItem label={AttendanceRequestText.DECIDED_BY}>{item.decided_by?.full_name ?? item.decided_by?.email ?? ClassText.EMPTY_VALUE}</DetailItem>
    </DetailList>
    <section><h3>{AttendanceRequestText.REASON}</h3><LongText text={item.reason} /></section>
    {#if item.decision_note}<section><h3>{AttendanceRequestText.DECISION_NOTE}</h3><LongText text={item.decision_note} /></section>{/if}
  {/if}
  {#snippet footer()}<Button label={ButtonLabel.CLOSE} variant={ButtonVariant.GHOST} onclick={() => requests.closeDetails()} />{/snippet}
</Dialog>

<style lang="scss">
  h3 { margin: 0; color: var(--color-text-muted); font-size: var(--text-xs); font-weight: 500; }
  section { display: grid; gap: var(--space-2); }
</style>
