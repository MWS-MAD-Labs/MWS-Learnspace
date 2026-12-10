<script lang="ts">
  import { ArrowRight } from "@lucide/svelte";
  import AttendanceStatusText from "#lib/components/attendance/AttendanceStatusText.svelte";
  import { Badge, Button, DetailItem, DetailList, Dialog, LongText } from "#lib/components/ui/index.ts";
  import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
  import { AttendanceText, AuditText, ClassText } from "#lib/constants/copy.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { AuditLogState } from "#lib/stores/audit-log.svelte.ts";
  import { AUDIT_KIND_LABEL } from "#lib/utils/audit.ts";
  import { formatSchoolDateTime } from "#lib/utils/school-date.ts";

  let { audit }: { audit: AuditLogState } = $props();
</script>

<Dialog id="audit-details" title={AuditText.DETAILS_TITLE} open={audit.details !== null} onclose={() => audit.closeDetails()} wide>
  {#if audit.details}
    {@const item = audit.details}
    <header class="identity">
      <div class="who">
        <strong>{item.student.full_name}</strong>
        <span>{item.student.nis ?? ClassText.EMPTY_VALUE}</span>
      </div>
      <Badge label={AUDIT_KIND_LABEL[item.kind]} dot={false} />
    </header>
    <DetailList>
      <DetailItem label={AuditText.CLASS_FIELD}>{item.class.name}</DetailItem>
      <DetailItem label={AuditText.DATE_FIELD}>{item.attendance_date}</DetailItem>
      <DetailItem label={AuditText.WHEN_FIELD}>{formatSchoolDateTime(item.changed_at, SCHOOL_TIME_ZONE)}</DetailItem>
      <DetailItem label={AuditText.BY_FIELD}>{item.changed_by}</DetailItem>
      <DetailItem label={AuditText.CHANGE_FIELD}><span class="change">
          {#if item.previous}
            <AttendanceStatusText status={item.previous.status} />
            <ArrowRight size={14} aria-label={AttendanceText.CHANGED_TO} role="img" />
          {/if}
          <AttendanceStatusText status={item.current.status} />
        </span></DetailItem>
      <DetailItem label={AuditText.MINUTES_FIELD}>{item.current.minutes_late ?? ClassText.EMPTY_VALUE}</DetailItem>
      <DetailItem label={AuditText.NOTES_FIELD}>{#if item.current.notes}<LongText text={item.current.notes} />{:else}<span class="muted">{ClassText.EMPTY_VALUE}</span>{/if}</DetailItem>
      <DetailItem label={AuditText.REASON_FIELD}>{#if item.reason}<LongText text={item.reason} />{:else}<span class="muted">{ClassText.EMPTY_VALUE}</span>{/if}</DetailItem>
    </DetailList>
  {/if}
  {#snippet footer()}
    <Button label={AttendanceText.CLOSE} variant={ButtonVariant.OUTLINE} onclick={() => audit.closeDetails()} />
  {/snippet}
</Dialog>

<style lang="scss">
  .identity {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .who {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    min-width: 0;
    overflow-wrap: anywhere;

    span {
      color: var(--color-text-muted);
      font-size: var(--text-sm);
    }
  }

  .change {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
  }

  .muted {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
