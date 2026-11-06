<script lang="ts">
  import AttendanceStatusText from "#lib/components/attendance/AttendanceStatusText.svelte";
  import { Button, Dialog, LongText } from "#lib/components/ui/index.ts";
  import { AttendanceRequestText, ButtonLabel, ClassText } from "#lib/constants/copy.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { AttendanceRequestsState } from "#lib/stores/attendance-requests.svelte.ts";

  let { requests }: { requests: AttendanceRequestsState } = $props();
</script>

<Dialog id="attendance-request-details" title={AttendanceRequestText.DETAILS_TITLE} open={requests.details !== null} onclose={() => requests.closeDetails()} wide>
  {#if requests.details}
    {@const item = requests.details}
    <dl>
      <div><dt>{AttendanceRequestText.STUDENT}</dt><dd>{item.student.full_name}</dd></div>
      <div><dt>{AttendanceRequestText.CLASS}</dt><dd>{item.class.name}</dd></div>
      <div><dt>{AttendanceRequestText.DATE}</dt><dd>{item.attendance_date}</dd></div>
      <div><dt>{AttendanceRequestText.FROM}</dt><dd><AttendanceStatusText status={item.previous.status} /></dd></div>
      <div><dt>{AttendanceRequestText.TO}</dt><dd><AttendanceStatusText status={item.proposed.status} /></dd></div>
      <div><dt>{AttendanceRequestText.REQUESTED_BY}</dt><dd>{item.requested_by.full_name ?? item.requested_by.email}</dd></div>
      <div><dt>{AttendanceRequestText.DECIDED_BY}</dt><dd>{item.decided_by?.full_name ?? item.decided_by?.email ?? ClassText.EMPTY_VALUE}</dd></div>
    </dl>
    <section><h3>{AttendanceRequestText.REASON}</h3><LongText text={item.reason} /></section>
    {#if item.decision_note}<section><h3>{AttendanceRequestText.DECISION_NOTE}</h3><LongText text={item.decision_note} /></section>{/if}
  {/if}
  {#snippet footer()}<Button label={ButtonLabel.CLOSE} variant={ButtonVariant.GHOST} onclick={() => requests.closeDetails()} />{/snippet}
</Dialog>

<style lang="scss">
  dl { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-4); margin: 0; }
  dl div { display: grid; gap: var(--space-1); }
  dt, h3 { color: var(--color-text-muted); font-size: var(--text-xs); font-weight: 500; }
  dd, h3 { margin: 0; }
  section { display: grid; gap: var(--space-2); }
  @include mobile { dl { grid-template-columns: 1fr; } }
</style>
